import { describe, it, expect, vi, afterEach } from "vitest";
import { buttonCode, buttonHref } from "./button";
import { BUTTON_VERSION, MSG, type PageCapture } from "./types";

const APP = "http://localhost:8080";

function row(number: string, name: string) {
  return `<tr><td><a href="/ViewCard.x/${number}">${number}</a></td><td></td><td><a href="/Person.x/${name}">${name}</a></td></tr>`;
}

// A layout table wrapping a navigation table and the checklist, like the real pages.
function page(rows: string, pager: string) {
  return `<h1>2025 Sample Series</h1><p>Total Cards: 4</p>
    <table><tr><td><table id="nav"><tr><td><a href="/home">Home</a></td><td><a href="/sets">Sets</a></td></tr></table></td></tr>
    <tr><td><table id="checklist">${rows}</table></td></tr></table>${pager}`;
}

const PAGE_1 = page(
  row("1", "Ana Rivera") + row("2", "Ben Okafor"),
  `<a href="#">1</a> <a href="?PageIndex=2">2</a> <a href="?PageIndex=2">»</a>`,
);
const PAGE_2 = page(row("3", "Cara Lindqvist") + row("4", "Dev Patel"), `<a href="?PageIndex=1">1</a> <a href="#">2</a>`);

type Posted = Array<{ type: string; [key: string]: unknown }>;

function start(opts: { fetchImpl?: (url: string) => unknown } = {}) {
  document.title = "2025 Sample Series Checklist";
  document.body.innerHTML = PAGE_1;
  const posted: Posted = [];
  const open = vi
    .spyOn(window, "open")
    .mockReturnValue({ postMessage: (msg: unknown) => posted.push(msg as never) } as unknown as Window);
  const fetchMock = vi.fn(
    async (url: string) =>
      (opts.fetchImpl?.(url) as object) ?? { ok: true, status: 200, text: async () => PAGE_2 },
  );
  vi.stubGlobal("fetch", fetchMock);
  window.eval(buttonCode(APP));
  return { posted, open, fetchMock };
}

function send(origin: string, data: unknown) {
  window.dispatchEvent(new MessageEvent("message", { origin, data }));
}

const cards = (p: PageCapture) => p.tables[0].rows.map((r) => r[0].t);

describe("capture button", () => {
  afterEach(() => {
    (window as unknown as { __binderedOff?: () => void }).__binderedOff?.();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  it("opens the capture screen at once and sends one page when the screen is ready", async () => {
    const { posted, open } = start();
    expect(open).toHaveBeenCalledWith(`${APP}/admin/capture`, "bindered_capture");
    send(APP, { type: MSG.ready });
    await vi.waitFor(() => expect(posted).toHaveLength(1));
    expect(posted[0]).toMatchObject({ type: MSG.page, version: BUTTON_VERSION });
  });

  it("holds the page until the screen says it is ready", async () => {
    const { posted, fetchMock } = start();
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 50));
    expect(posted).toHaveLength(0);
    send(APP, { type: MSG.ready });
    await vi.waitFor(() => expect(posted).toHaveLength(1));
  });

  it("follows the page links and joins the rows in order", async () => {
    const { posted, fetchMock } = start();
    send(APP, { type: MSG.ready });
    await vi.waitFor(() => expect(posted).toHaveLength(1));
    const sent = posted[0].page as PageCapture;
    expect(String(fetchMock.mock.calls[0][0])).toContain("PageIndex=2");
    expect(sent.pages).toEqual({ param: "PageIndex", total: 2, read: 2, failed: [] });
    expect(cards(sent)).toEqual(["1", "2", "3", "4"]);
    expect(sent.tables[0].leafRows).toBe(4);
    expect(sent.headings).toEqual(["2025 Sample Series"]);
  });

  it("reports a page it could not read", async () => {
    const { posted } = start({ fetchImpl: () => ({ ok: false, status: 503, text: async () => "" }) });
    send(APP, { type: MSG.ready });
    await vi.waitFor(() => expect(posted).toHaveLength(1));
    const sent = posted[0].page as PageCapture;
    expect(sent.pages).toEqual({ param: "PageIndex", total: 2, read: 1, failed: [2] });
    expect(cards(sent)).toEqual(["1", "2"]);
  });

  it("ignores ready and read messages from any other origin", async () => {
    const { posted, fetchMock } = start();
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 50));
    send("https://evil.example", { type: MSG.ready });
    send("https://evil.example", { type: MSG.read, id: "a", url: "/other?PageIndex=1" });
    await new Promise((r) => setTimeout(r, 500));
    expect(posted).toHaveLength(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("refuses to read an address on another site", async () => {
    const { posted, fetchMock } = start();
    send(APP, { type: MSG.read, id: "r1", url: "https://elsewhere.example/x" });
    await vi.waitFor(() => expect(posted).toHaveLength(1));
    expect(posted[0]).toEqual({ type: MSG.error, id: "r1", message: "That address isn't on this site." });
    expect(fetchMock).not.toHaveBeenCalledWith("https://elsewhere.example/x", expect.anything());
  });

  it("reads a same-site address and answers with the same id", async () => {
    const other = page(row("9", "Eli Haddad") + row("10", "Fay Moreau"), "");
    const { posted, fetchMock } = start({
      fetchImpl: (url) => ({ ok: true, status: 200, text: async () => (url.includes("/other") ? other : PAGE_2) }),
    });
    send(APP, { type: MSG.read, id: "r2", url: "/other" });
    await vi.waitFor(() => expect(posted.some((m) => m.type === MSG.set)).toBe(true));
    const reply = posted.find((m) => m.type === MSG.set)!;
    expect(reply.id).toBe("r2");
    expect(cards(reply.page as PageCapture)).toEqual(["9", "10"]);
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining("/other"), { credentials: "include" });
  });

  it("answers a failed read with an error carrying the id", async () => {
    const { posted } = start({ fetchImpl: () => ({ ok: false, status: 404, text: async () => "" }) });
    send(APP, { type: MSG.read, id: "r3", url: "/missing" });
    await vi.waitFor(() => expect(posted.some((m) => m.type === MSG.error)).toBe(true));
    expect(posted.find((m) => m.type === MSG.error)).toMatchObject({ id: "r3" });
  });

  it("sends no html and caps the body text", async () => {
    document.title = "x";
    const { posted } = start();
    document.body.innerHTML = page(row("1", "Ana Rivera") + row("2", "Ben Okafor"), "") + `<p>${"word ".repeat(10000)}</p>`;
    window.eval(buttonCode(APP));
    send(APP, { type: MSG.ready });
    await vi.waitFor(() => expect(posted.length).toBeGreaterThan(0));
    const sent = posted[posted.length - 1].page as PageCapture;
    expect(sent).not.toHaveProperty("html");
    expect(sent.bodyText.length).toBeLessThanOrEqual(20000);
    expect(sent.bodyText.length).toBeGreaterThan(19000);
  });

  it("builds a bookmark address that carries the code unchanged", () => {
    const href = buttonHref(APP);
    expect(href.startsWith("javascript:")).toBe(true);
    expect(decodeURIComponent(href.slice("javascript:".length))).toBe(buttonCode(APP));
  });
});
