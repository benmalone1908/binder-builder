import { describe, it, expect, vi, afterEach } from "vitest";
import { buttonCode, buttonHref } from "./button";
import { BUTTON_VERSION, MSG, type PageCapture } from "./types";
import { readProduct } from "./reader";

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
type Reply = { ok: boolean; status: number; text: () => Promise<string> };

const ok = (html: string): Reply => ({ ok: true, status: 200, text: async () => html });

// Every message listener the button adds is tracked so each test can remove them itself,
// without going through the button's own removal hook (which a test may be checking).
const listeners: EventListener[] = [];

function start(opts: { html?: string; fetchImpl?: (url: string) => Reply; blocked?: boolean } = {}) {
  document.title = "2025 Sample Series Checklist";
  document.body.innerHTML = opts.html ?? PAGE_1;
  const posted: Posted = [];
  const open = vi
    .spyOn(window, "open")
    .mockReturnValue(
      opts.blocked ? null : ({ postMessage: (msg: unknown) => posted.push(msg as never) } as unknown as Window),
    );
  const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
  const add = window.addEventListener.bind(window);
  vi.spyOn(window, "addEventListener").mockImplementation(((type: string, fn: EventListener, o?: unknown) => {
    if (type === "message") listeners.push(fn);
    add(type, fn, o as never);
  }) as never);
  const fetchMock = vi.fn(async (url: string) => (opts.fetchImpl ? opts.fetchImpl(url) : ok(PAGE_2)));
  vi.stubGlobal("fetch", fetchMock);
  click();
  return { posted, open, alertSpy, fetchMock };
}

function click() {
  window.eval(buttonCode(APP));
}

function send(origin: string, data: unknown) {
  window.dispatchEvent(new MessageEvent("message", { origin, data }));
}

const cards = (p: PageCapture) => p.tables[0].rows.map((r) => r[0].t);

describe("capture button", () => {
  afterEach(() => {
    for (const fn of listeners.splice(0)) window.removeEventListener("message", fn);
    (window as unknown as { __binderedOff?: null }).__binderedOff = null;
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    history.replaceState(null, "", "/");
    document.body.innerHTML = "";
  });

  it("opens the capture screen at once and sends one page when the screen is ready", async () => {
    const { posted, open } = start();
    // A compact window beside the page, not a full tab: the page stays in view while sets are read.
    const [url, name, features] = open.mock.calls[0];
    expect(url).toBe(`${APP}/admin/capture`);
    // Not the name the full-tab button used: a tab left open from that one would be reused as it is.
    expect(name).toBe("bindered_capture_window");
    expect(features).toMatch(/\bpopup\b/);
    expect(features).toMatch(/\bwidth=600\b/);
    expect(features).toMatch(/\bheight=760\b/);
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

  it("joins in page order when started from a middle page", async () => {
    history.replaceState(null, "", "/list?PageIndex=2");
    const pager = [1, 2, 3].map((n) => `<a href="?PageIndex=${n}">${n}</a>`).join(" ");
    const byPage = (n: number) => page(row(`${n}a`, "P") + row(`${n}b`, "Q"), pager);
    const { posted } = start({
      html: byPage(2),
      fetchImpl: (url) => ok(byPage(Number(new URL(url).searchParams.get("PageIndex")))),
    });
    send(APP, { type: MSG.ready });
    await vi.waitFor(() => expect(posted).toHaveLength(1));
    const sent = posted[0].page as PageCapture;
    expect(cards(sent)).toEqual(["1a", "1b", "2a", "2b", "3a", "3b"]);
    expect(sent.pages).toEqual({ param: "PageIndex", total: 3, read: 3, failed: [] });
  });

  it("never reads more than 60 pages however far the pager points", async () => {
    vi.useFakeTimers();
    const pager = `<a href="?PageIndex=1">1</a> <a href="?PageIndex=500">500</a>`;
    const { posted, fetchMock } = start({
      html: page(row("1", "P") + row("2", "Q"), pager),
      fetchImpl: () => ok(page(row("9", "P") + row("8", "Q"), "")),
    });
    send(APP, { type: MSG.ready });
    await vi.advanceTimersByTimeAsync(60 * 350);
    expect(posted).toHaveLength(1);
    const sent = posted[0].page as PageCapture;
    expect(sent.pages).toMatchObject({ total: 60, read: 60 });
    expect(fetchMock).toHaveBeenCalledTimes(59);
  });

  it("waits 350 ms between page fetches", async () => {
    vi.useFakeTimers();
    const pager = [1, 2, 3].map((n) => `<a href="?PageIndex=${n}">${n}</a>`).join(" ");
    const { fetchMock } = start({
      html: page(row("1", "P") + row("2", "Q"), pager),
      fetchImpl: () => ok(page(row("9", "P") + row("8", "Q"), "")),
    });
    await vi.advanceTimersByTimeAsync(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(300);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(100);
    expect(fetchMock).toHaveBeenCalledTimes(2);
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
    const { posted, fetchMock } = start({ fetchImpl: (url) => ok(url.includes("/other") ? other : PAGE_2) });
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

  it("sends no html and caps the body text at exactly 100,000 characters", async () => {
    const { posted } = start({
      html: page(row("1", "Ana Rivera") + row("2", "Ben Okafor"), "") + `<p>${"word ".repeat(30000)}</p>`,
    });
    send(APP, { type: MSG.ready });
    await vi.waitFor(() => expect(posted).toHaveLength(1));
    const sent = posted[0].page as PageCapture;
    expect(sent).not.toHaveProperty("html");
    expect(sent.bodyText).toHaveLength(100000);
  });

  it("keeps a long product page's last section marker so its tables are grouped end to end", async () => {
    const setRows = (names: string[]) =>
      names
        .map((n, i) => `<tr><td></td><td><a href="/Checklist.cfm/sid/${9000 + i}/${n.replace(/ /g, "-")}">${n}</a></td></tr>`)
        .join("");
    const filler = `<p>${"filler ".repeat(3500)}</p>`;
    const html =
      `<h1>2031 Sample Series One</h1><p>Insert Sets (2)</p><table>${setRows(["Night Games", "Stadium Lights"])}</table>` +
      `${filler}<p>Promo Sets (1)</p><table>${setRows(["Promo Pack Card"])}</table>`;
    document.title = "2031 Sample Series One Baseball - Inserts and Related Sets";
    const { posted } = start({ html });
    send(APP, { type: MSG.ready });
    await vi.waitFor(() => expect(posted).toHaveLength(1));
    const sent = posted[0].page as PageCapture;
    expect(sent.bodyText.indexOf("Promo Sets (1)")).toBeGreaterThan(20000);
    const groups = readProduct(sent).entries.map((e) => [e.name, e.group]);
    expect(groups).toEqual([
      ["Night Games", "insert"],
      ["Stadium Lights", "insert"],
      ["Promo Pack Card", "promo"],
    ]);
  });

  it("sends at most 6 tables, the ones with the most rows", async () => {
    const tables = Array.from({ length: 8 }, (_, i) => {
      const rows = Array.from({ length: i + 1 }, (_, r) => `<tr><td>a${r}</td><td>b${r}</td></tr>`).join("");
      return `<table>${rows}</table>`;
    }).join("");
    const { posted } = start({ html: tables });
    send(APP, { type: MSG.ready });
    await vi.waitFor(() => expect(posted).toHaveLength(1));
    const sent = posted[0].page as PageCapture;
    expect(sent.tables.map((t) => t.leafRows)).toEqual([8, 7, 6, 5, 4, 3]);
  });

  it("sends only the first 6 headings", async () => {
    const headings = Array.from({ length: 9 }, (_, i) => `<h${(i % 4) + 1}>Heading ${i + 1}</h${(i % 4) + 1}>`).join("");
    const { posted } = start({ html: headings + page(row("1", "P") + row("2", "Q"), "") });
    send(APP, { type: MSG.ready });
    await vi.waitFor(() => expect(posted).toHaveLength(1));
    const sent = posted[0].page as PageCapture;
    expect(sent.headings).toEqual(["Heading 1", "Heading 2", "Heading 3", "Heading 4", "Heading 5", "Heading 6"]);
  });

  it("keeps its own corner note out of the captured page text", async () => {
    const { posted } = start();
    send(APP, { type: MSG.ready });
    await vi.waitFor(() => expect(posted).toHaveLength(1));
    expect((posted[0].page as PageCapture).bodyText).not.toContain("Bindered");
  });

  it("alerts and posts nothing when the pop-up is blocked", async () => {
    const { posted, alertSpy, fetchMock } = start({ blocked: true });
    expect(alertSpy).toHaveBeenCalledTimes(1);
    expect(alertSpy.mock.calls[0][0]).toContain("blocked");
    send(APP, { type: MSG.ready });
    send(APP, { type: MSG.read, id: "r", url: "https://elsewhere.example/x" });
    await new Promise((r) => setTimeout(r, 50));
    expect(posted).toHaveLength(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answers each request once after a second click", () => {
    const { posted } = start();
    click();
    send(APP, { type: MSG.read, id: "r1", url: "https://elsewhere.example/x" });
    expect(posted.filter((m) => m.type === MSG.error)).toHaveLength(1);
  });

  it("keeps the first button working when a second click is blocked", () => {
    const { posted, open, alertSpy } = start();
    open.mockReturnValue(null);
    click();
    expect(alertSpy).toHaveBeenCalledTimes(1);
    send(APP, { type: MSG.read, id: "r1", url: "https://elsewhere.example/x" });
    expect(posted.filter((m) => m.type === MSG.error)).toHaveLength(1);
  });

  it("shows a failed first read in the corner note as plain text", async () => {
    vi.spyOn(document, "querySelectorAll").mockImplementation(() => {
      throw new Error("<b>boom</b>");
    });
    start();
    await vi.waitFor(() => expect(document.body.textContent).toContain("Bindered: <b>boom</b>"));
    expect(document.body.querySelector("b")).toBeNull();
  });

  it("builds a bookmark address that carries the code unchanged", () => {
    const href = buttonHref(APP);
    expect(href.startsWith("javascript:")).toBe(true);
    expect(decodeURIComponent(href.slice("javascript:".length))).toBe(buttonCode(APP));
  });
});
