import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { BUTTON_VERSION, MSG } from "./types";
import { checklistPage, cardRow } from "./fixtures";
import { SourceGoneError, useCaptureChannel } from "./useCaptureChannel";

const page = checklistPage({ rows: [cardRow({ number: "1", people: ["Ann Archer"] })] });
const ORIGIN = "https://source.example";

interface FakeOpener {
  postMessage: ReturnType<typeof vi.fn>;
  closed: boolean;
}

let opener: FakeOpener;

function setOpener(value: FakeOpener | null) {
  Object.defineProperty(window, "opener", { value, configurable: true, writable: true });
}

// jsdom refuses a plain object as MessageEvent.source, so the source is attached afterwards.
function send(source: unknown, data: unknown, origin = ORIGIN) {
  const event = new MessageEvent("message", { data, origin });
  Object.defineProperty(event, "source", { value: source });
  act(() => {
    window.dispatchEvent(event);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  opener = { postMessage: vi.fn(), closed: false };
  setOpener(opener);
});

afterEach(() => {
  vi.useRealTimers();
  setOpener(null);
});

const pageMessage = (version = BUTTON_VERSION) => ({ type: MSG.page, version, page });

const readCall = () => opener.postMessage.mock.calls.find(([m]) => m.type === MSG.read)!;

describe("useCaptureChannel", () => {
  it("is no-opener when the tab was not opened by the button", () => {
    setOpener(null);
    const { result } = renderHook(() => useCaptureChannel());
    expect(result.current.status).toBe("no-opener");
    expect(result.current.sourceOpen).toBe(false);
  });

  it("says ready every 400 ms until a page arrives", () => {
    const { result } = renderHook(() => useCaptureChannel());
    expect(result.current.status).toBe("waiting");
    act(() => {
      vi.advanceTimersByTime(1200);
    });
    expect(opener.postMessage).toHaveBeenCalledWith({ type: MSG.ready }, "*");
    expect(opener.postMessage.mock.calls.length).toBeGreaterThanOrEqual(3);

    send(opener, pageMessage());
    const calls = opener.postMessage.mock.calls.length;
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(opener.postMessage.mock.calls.length).toBe(calls);
  });

  it("stops saying ready after five minutes", () => {
    renderHook(() => useCaptureChannel());
    act(() => {
      vi.advanceTimersByTime(5 * 60 * 1000 + 1000);
    });
    const calls = opener.postMessage.mock.calls.length;
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(opener.postMessage.mock.calls.length).toBe(calls);
  });

  it("receives a page from the opener", () => {
    const { result } = renderHook(() => useCaptureChannel());
    send(opener, pageMessage());
    expect(result.current.status).toBe("received");
    expect(result.current.page).toEqual(page);
  });

  it("ignores a page from any other source", () => {
    const { result } = renderHook(() => useCaptureChannel());
    send({ postMessage: vi.fn() }, pageMessage());
    send(null, pageMessage());
    expect(result.current.status).toBe("waiting");
    expect(result.current.page).toBeNull();
  });

  it("ignores malformed messages", () => {
    const { result } = renderHook(() => useCaptureChannel());
    send(opener, null);
    send(opener, "text");
    send(opener, { type: MSG.page });
    send(opener, { type: MSG.page, version: "2", page });
    send(opener, { type: MSG.page, version: BUTTON_VERSION, page: { url: 1 } });
    expect(result.current.status).toBe("waiting");
  });

  it("marks an older button as outdated and keeps nothing", () => {
    const { result } = renderHook(() => useCaptureChannel());
    send(opener, pageMessage(1));
    expect(result.current.status).toBe("outdated");
    expect(result.current.page).toBeNull();
  });

  it("follows whether the source tab is still open", () => {
    const { result } = renderHook(() => useCaptureChannel());
    expect(result.current.sourceOpen).toBe(true);
    opener.closed = true;
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current.sourceOpen).toBe(false);
  });

  describe("requestSet", () => {
    it("posts a read to the page's origin and resolves on the matching set", async () => {
      const { result } = renderHook(() => useCaptureChannel());
      send(opener, pageMessage());
      let promise!: Promise<unknown>;
      act(() => {
        promise = result.current.requestSet(`${ORIGIN}/Checklist.cfm/sid/2`);
      });
      const call = readCall();
      expect(call[0].url).toBe(`${ORIGIN}/Checklist.cfm/sid/2`);
      expect(call[1]).toBe(ORIGIN);

      send(opener, { type: MSG.set, id: "other", page: checklistPage({ rows: [] }) });
      send(opener, { type: MSG.set, id: call[0].id, page });
      await expect(promise).resolves.toEqual(page);
    });

    it("rejects with the message on an error", async () => {
      const { result } = renderHook(() => useCaptureChannel());
      send(opener, pageMessage());
      let promise!: Promise<unknown>;
      act(() => {
        promise = result.current.requestSet(`${ORIGIN}/x`);
      });
      const assertion = expect(promise).rejects.toThrow("The site answered 500.");
      send(opener, { type: MSG.error, id: readCall()[0].id, message: "The site answered 500." });
      await assertion;
    });

    it("rejects when the source tab closes", async () => {
      const { result } = renderHook(() => useCaptureChannel());
      send(opener, pageMessage());
      let promise!: Promise<unknown>;
      act(() => {
        promise = result.current.requestSet(`${ORIGIN}/x`);
      });
      const assertion = expect(promise).rejects.toSatisfy(
        (e: unknown) => e instanceof SourceGoneError && e.reason === "closed" && /closed/i.test(e.message),
      );
      opener.closed = true;
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      await assertion;
    });

    it("rejects after 120 seconds", async () => {
      const { result } = renderHook(() => useCaptureChannel());
      send(opener, pageMessage());
      let promise!: Promise<unknown>;
      act(() => {
        promise = result.current.requestSet(`${ORIGIN}/x`);
      });
      const assertion = expect(promise).rejects.toSatisfy(
        (e: unknown) => e instanceof SourceGoneError && e.reason === "silent" && e.message === "The source tab stopped answering.",
      );
      act(() => {
        vi.advanceTimersByTime(120_000);
      });
      await assertion;
    });

    it("ignores a set answer from another source", async () => {
      const { result } = renderHook(() => useCaptureChannel());
      send(opener, pageMessage());
      let promise!: Promise<unknown>;
      act(() => {
        promise = result.current.requestSet(`${ORIGIN}/x`);
      });
      send({ postMessage: vi.fn() }, { type: MSG.set, id: readCall()[0].id, page });
      const assertion = expect(promise).rejects.toThrow(/stopped answering/i);
      act(() => {
        vi.advanceTimersByTime(120_000);
      });
      await assertion;
    });

    it("rejects at once when there is no opener", async () => {
      setOpener(null);
      const { result } = renderHook(() => useCaptureChannel());
      await expect(result.current.requestSet(`${ORIGIN}/x`)).rejects.toBeInstanceOf(SourceGoneError);
      await expect(result.current.requestSet(`${ORIGIN}/x`)).rejects.toThrow(/closed/i);
    });

    it("says no page has arrived yet when asked before one did", async () => {
      const { result } = renderHook(() => useCaptureChannel());
      await expect(result.current.requestSet(`${ORIGIN}/x`)).rejects.toThrow(
        "No page has been received from the source tab yet.",
      );
    });

    it("rejects pending requests when the screen unmounts", async () => {
      const { result, unmount } = renderHook(() => useCaptureChannel());
      send(opener, pageMessage());
      let promise!: Promise<unknown>;
      act(() => {
        promise = result.current.requestSet(`${ORIGIN}/x`);
      });
      const assertion = expect(promise).rejects.toThrow("The capture screen was closed.");
      unmount();
      await assertion;
    });

    it("ignores a set or error from the opener with a different origin", async () => {
      const { result } = renderHook(() => useCaptureChannel());
      send(opener, pageMessage());
      let promise!: Promise<unknown>;
      act(() => {
        promise = result.current.requestSet(`${ORIGIN}/x`);
      });
      const id = readCall()[0].id;
      send(opener, { type: MSG.set, id, page }, "https://elsewhere.example");
      send(opener, { type: MSG.error, id, message: "nope" }, "https://elsewhere.example");
      const assertion = expect(promise).rejects.toThrow(/stopped answering/i);
      act(() => {
        vi.advanceTimersByTime(120_000);
      });
      await assertion;
    });

    it("ignores an error from a window that is not the opener", async () => {
      const { result } = renderHook(() => useCaptureChannel());
      send(opener, pageMessage());
      let promise!: Promise<unknown>;
      act(() => {
        promise = result.current.requestSet(`${ORIGIN}/x`);
      });
      send({ postMessage: vi.fn() }, { type: MSG.error, id: readCall()[0].id, message: "nope" });
      const assertion = expect(promise).rejects.toThrow(/stopped answering/i);
      act(() => {
        vi.advanceTimersByTime(120_000);
      });
      await assertion;
    });

    it("keeps concurrent requests apart", async () => {
      const { result } = renderHook(() => useCaptureChannel());
      send(opener, pageMessage());
      const pageB = checklistPage({ rows: [cardRow({ number: "2", people: ["Bob Baker"] })] });
      let a!: Promise<unknown>;
      let b!: Promise<unknown>;
      let c!: Promise<unknown>;
      act(() => {
        a = result.current.requestSet(`${ORIGIN}/a`);
        b = result.current.requestSet(`${ORIGIN}/b`);
        c = result.current.requestSet(`${ORIGIN}/c`);
      });
      const reads = opener.postMessage.mock.calls.filter(([m]) => m.type === MSG.read).map(([m]) => m);
      const failC = expect(c).rejects.toThrow("bad");
      send(opener, { type: MSG.set, id: reads[1].id, page: pageB });
      send(opener, { type: MSG.error, id: reads[2].id, message: "bad" });
      send(opener, { type: MSG.set, id: reads[0].id, page });
      await expect(b).resolves.toEqual(pageB);
      await failC;
      await expect(a).resolves.toEqual(page);
    });
  });

  it("treats a newer button as received", () => {
    const { result } = renderHook(() => useCaptureChannel());
    send(opener, pageMessage(BUTTON_VERSION + 1));
    expect(result.current.status).toBe("received");
    expect(result.current.page).toEqual(page);
  });

  it("stops everything on unmount", () => {
    const { result, unmount } = renderHook(() => useCaptureChannel());
    unmount();
    const calls = opener.postMessage.mock.calls.length;
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    send(opener, pageMessage());
    opener.closed = true;
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(opener.postMessage.mock.calls.length).toBe(calls);
    expect(result.current.status).toBe("waiting");
    expect(result.current.sourceOpen).toBe(true);
  });
});
