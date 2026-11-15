import { describe, it, expect, vi } from "vitest";
import { cardRow, checklistPage, productPage } from "@/capture/fixtures";
import { SourceGoneError } from "@/capture/useCaptureChannel";
import type { PageCapture } from "@/capture/types";
import type { SetDetails } from "@/capture/set-details";
import { runQueue, type QueueDeps, type QueueItem } from "./queue";

const details: SetDetails = {
  name: "2031 Sample Series One - Alpha",
  year: 2031,
  sport: "baseball",
  brand: "Sample",
  product_line: "Series One",
  set_type: "insert",
  insert_set_name: "Alpha",
};

const item = (key: string, over: Partial<QueueItem> = {}): QueueItem => ({
  key,
  label: key,
  url: `https://source.example/Checklist.cfm/sid/${key}`,
  details,
  sourceRef: "501234",
  state: "waiting",
  message: null,
  ...over,
});

const goodPage = (): PageCapture =>
  checklistPage({ rows: [cardRow({ number: "1", people: ["Ann Archer"] }), cardRow({ number: "2", people: ["Bob Baker"] })] });
const shortPage = (): PageCapture =>
  checklistPage({ total: 5, rows: [cardRow({ number: "1", people: ["Ann Archer"] })] });

function makeDeps(over: Partial<QueueDeps> = {}): QueueDeps & { log: string[] } {
  const log: string[] = [];
  return {
    log,
    requestSet: vi.fn(async (url: string) => {
      log.push(`read ${url}`);
      return goodPage();
    }),
    save: vi.fn(async () => {
      log.push("save");
      return { data: { setId: "s", created: true, added: 2, skipped: 0 }, error: null };
    }),
    isSourceOpen: () => true,
    pause: vi.fn(async () => {
      log.push("pause");
    }),
    ...over,
  };
}

const opts = { includeVariations: false, addToMySets: false };

describe("runQueue", () => {
  it("saves in order with a pause after each set", async () => {
    const deps = makeDeps();
    const changes: QueueItem[][] = [];
    const result = await runQueue([item("1"), item("2")], opts, deps, (i) => changes.push(i));
    expect(result.outcome).toBe("finished");
    expect(deps.log).toEqual([
      "read https://source.example/Checklist.cfm/sid/1",
      "save",
      "pause",
      "read https://source.example/Checklist.cfm/sid/2",
      "save",
      "pause",
    ]);
    expect(deps.pause).toHaveBeenCalledWith(1000);
    const last = changes[changes.length - 1];
    expect(last.map((i) => [i.state, i.message])).toEqual([["saved", "2 cards"], ["saved", "2 cards"]]);
    expect(changes.some((c) => c[0].state === "reading")).toBe(true);
  });

  it("passes the details, source address, cards and my-sets choice to save", async () => {
    const deps = makeDeps();
    await runQueue([item("1")], { includeVariations: false, addToMySets: true }, deps, () => {});
    expect(deps.save).toHaveBeenCalledWith(
      expect.objectContaining({
        details,
        sourceRef: "501234",
        // The address the page reports, as the single-set screen saves it.
        sourceUrl: goodPage().url,
        addToMySets: true,
        cards: [expect.objectContaining({ card_number: "1" }), expect.objectContaining({ card_number: "2" })],
      }),
    );
  });

  it("fails a short set without saving it", async () => {
    const deps = makeDeps({ requestSet: vi.fn(async () => shortPage()) });
    const changes: QueueItem[][] = [];
    await runQueue([item("1")], opts, deps, (i) => changes.push(i));
    expect(deps.save).not.toHaveBeenCalled();
    const last = changes[changes.length - 1][0];
    expect(last.state).toBe("failed");
    expect(last.message).toMatch(/5 cards.*4 are missing/);
  });

  it("fails a set whose page states no total, without saving it", async () => {
    const unchecked = checklistPage({ total: null, rows: [cardRow({ number: "1", people: ["Ann Archer"] })] });
    const deps = makeDeps({ requestSet: vi.fn(async () => unchecked) });
    const changes: QueueItem[][] = [];
    await runQueue([item("1")], opts, deps, (i) => changes.push(i));
    expect(deps.save).not.toHaveBeenCalled();
    const last = changes[changes.length - 1][0];
    expect(last.state).toBe("failed");
    expect(last.message).toBe(
      "This set's page didn't state its total, so it couldn't be checked. Capture it from its own page instead.",
    );
  });

  it("fails a set with a failed page and one with unread pages", async () => {
    const failed = { ...goodPage(), pages: { param: "PageIndex", total: 2, read: 1, failed: [2] } };
    const unread = { ...goodPage(), pages: { param: "PageIndex", total: 3, read: 1, failed: [] } };
    const pages = [failed, unread];
    const deps = makeDeps({ requestSet: vi.fn(async () => pages.shift()!) });
    const changes: QueueItem[][] = [];
    await runQueue([item("1"), item("2")], opts, deps, (i) => changes.push(i));
    const last = changes[changes.length - 1];
    expect(deps.save).not.toHaveBeenCalled();
    expect(last[0].message).toMatch(/page 2/);
    expect(last[1].message).toMatch(/1 of 3 pages/);
  });

  it("marks a rejected read failed and carries on", async () => {
    const requestSet = vi
      .fn<QueueDeps["requestSet"]>()
      .mockRejectedValueOnce(new Error("The page took too long to read."))
      .mockResolvedValueOnce(goodPage());
    const deps = makeDeps({ requestSet });
    const changes: QueueItem[][] = [];
    const result = await runQueue([item("1"), item("2")], opts, deps, (i) => changes.push(i));
    expect(result.outcome).toBe("finished");
    const last = changes[changes.length - 1];
    expect(last[0]).toMatchObject({ state: "failed", message: "The page took too long to read." });
    expect(last[1].state).toBe("saved");
  });

  it("marks a set failed when its page cannot be read or save throws", async () => {
    const weird = { ...goodPage(), tables: null } as unknown as PageCapture;
    const pages = [weird, goodPage()];
    const deps = makeDeps({
      requestSet: vi.fn(async () => pages.shift()!),
      save: vi.fn(async () => {
        throw new Error("boom");
      }),
    });
    const changes: QueueItem[][] = [];
    await expect(runQueue([item("1"), item("2")], opts, deps, (i) => changes.push(i))).resolves.toMatchObject({ outcome: "finished" });
    const last = changes[changes.length - 1];
    expect(last[0].state).toBe("failed");
    expect(last[1]).toMatchObject({ state: "failed", message: "boom" });
  });

  it("marks a returned save error failed with its message", async () => {
    const deps = makeDeps({ save: vi.fn(async () => ({ data: null, error: { message: "not allowed" } })) });
    const changes: QueueItem[][] = [];
    await runQueue([item("1")], opts, deps, (i) => changes.push(i));
    expect(changes[changes.length - 1][0]).toMatchObject({ state: "failed", message: "not allowed" });
  });

  it("skips a set that is already complete in the library", async () => {
    const deps = makeDeps({
      save: vi.fn(async () => ({ data: { setId: "s", created: false, added: 0, skipped: 2 }, error: null })),
    });
    const changes: QueueItem[][] = [];
    await runQueue([item("1")], opts, deps, (i) => changes.push(i));
    expect(changes[changes.length - 1][0]).toMatchObject({ state: "skipped", message: "Already in the library" });
  });

  it("says 1 card for a single card", async () => {
    const deps = makeDeps({
      save: vi.fn(async () => ({ data: { setId: "s", created: false, added: 1, skipped: 0 }, error: null })),
    });
    const changes: QueueItem[][] = [];
    await runQueue([item("1")], opts, deps, (i) => changes.push(i));
    expect(changes[changes.length - 1][0]).toMatchObject({ state: "saved", message: "1 card" });
  });

  it("pauses when the source tab is closed, leaving the rest waiting", async () => {
    let open = true;
    const deps = makeDeps({
      isSourceOpen: () => open,
      pause: vi.fn(async () => {
        open = false;
      }),
    });
    const changes: QueueItem[][] = [];
    const result = await runQueue([item("1"), item("2"), item("3")], opts, deps, (i) => changes.push(i));
    expect(result.outcome).toBe("paused");
    expect(deps.requestSet).toHaveBeenCalledTimes(1);
    expect(changes[changes.length - 1].map((i) => i.state)).toEqual(["saved", "waiting", "waiting"]);
  });

  it("puts the set back to waiting and pauses when its read says the tab was closed", async () => {
    const deps = makeDeps({
      requestSet: vi.fn(async () => {
        throw new SourceGoneError("The page you captured from was closed.", "closed");
      }),
    });
    const changes: QueueItem[][] = [];
    const result = await runQueue([item("1"), item("2"), item("3")], opts, deps, (i) => changes.push(i));
    expect(result).toEqual({ outcome: "paused", reason: "closed", message: "The page you captured from was closed." });
    expect(deps.requestSet).toHaveBeenCalledTimes(1);
    expect(deps.save).not.toHaveBeenCalled();
    expect(changes[changes.length - 1].map((i) => [i.state, i.message])).toEqual([
      ["waiting", null],
      ["waiting", null],
      ["waiting", null],
    ]);
  });

  it("pauses the same way when the tab stops answering, instead of waiting out every later set", async () => {
    const deps = makeDeps({
      requestSet: vi.fn(async () => {
        throw new SourceGoneError("The source tab stopped answering.", "silent");
      }),
    });
    const changes: QueueItem[][] = [];
    const result = await runQueue([item("1"), item("2")], opts, deps, (i) => changes.push(i));
    expect(result).toEqual({ outcome: "paused", reason: "silent", message: "The source tab stopped answering." });
    expect(deps.requestSet).toHaveBeenCalledTimes(1);
    expect(deps.save).not.toHaveBeenCalled();
    expect(changes[changes.length - 1].map((i) => i.state)).toEqual(["waiting", "waiting"]);
  });

  it("fails only the one set on a plain error and reads the next", async () => {
    const requestSet = vi
      .fn<QueueDeps["requestSet"]>()
      .mockRejectedValueOnce(new Error("The source page said no."))
      .mockResolvedValueOnce(goodPage());
    const deps = makeDeps({ requestSet });
    const changes: QueueItem[][] = [];
    const result = await runQueue([item("1"), item("2")], opts, deps, (i) => changes.push(i));
    expect(result.outcome).toBe("finished");
    expect(requestSet).toHaveBeenCalledTimes(2);
    expect(changes[changes.length - 1].map((i) => i.state)).toEqual(["failed", "saved"]);
  });

  it("does not save a page that is not a set's checklist", async () => {
    const deps = makeDeps({ requestSet: vi.fn(async () => productPage({ inserts: [{ name: "Alpha" }] })) });
    const changes: QueueItem[][] = [];
    await runQueue([item("1")], opts, deps, (i) => changes.push(i));
    expect(deps.save).not.toHaveBeenCalled();
    expect(changes[changes.length - 1][0]).toMatchObject({ state: "failed", message: "That page isn't a set's checklist." });
  });

  it("does not save a different set's page under the requested set", async () => {
    const other = checklistPage({
      url: "https://source.example/Checklist.cfm/sid/999/Other-Set",
      rows: [cardRow({ number: "1", people: ["Ann Archer"] })],
    });
    const noNumber = checklistPage({
      url: "https://source.example/Checklist.cfm/Other-Set",
      rows: [cardRow({ number: "1", people: ["Ann Archer"] })],
    });
    const pages = [other, noNumber];
    const deps = makeDeps({ requestSet: vi.fn(async () => pages.shift()!) });
    const changes: QueueItem[][] = [];
    await runQueue([item("1"), item("2")], opts, deps, (i) => changes.push(i));
    expect(deps.save).not.toHaveBeenCalled();
    const last = changes[changes.length - 1];
    expect(last[0]).toMatchObject({ state: "failed", message: "The source tab returned a different set's page." });
    expect(last[1]).toMatchObject({ state: "failed", message: "The source tab returned a different set's page." });
  });

  it("saves a page whose source number matches the request", async () => {
    const deps = makeDeps();
    await runQueue([item("1", { sourceRef: "501234" })], opts, deps, () => {});
    expect(deps.save).toHaveBeenCalledTimes(1);
  });

  it("does not compare numbers for a set that has none", async () => {
    const deps = makeDeps();
    await runQueue([item("1", { sourceRef: null })], opts, deps, () => {});
    expect(deps.save).toHaveBeenCalledTimes(1);
  });

  it("leaves finished rows alone and only runs waiting ones", async () => {
    const deps = makeDeps();
    await runQueue([item("1", { state: "saved", message: "2 cards" }), item("2", { state: "skipped" }), item("3")], opts, deps, () => {});
    expect(deps.requestSet).toHaveBeenCalledTimes(1);
  });
});
