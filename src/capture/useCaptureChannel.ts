import { useCallback, useEffect, useRef, useState } from "react";
import { BUTTON_VERSION, MSG, type PageCapture } from "./types";

export type ChannelStatus = "no-opener" | "waiting" | "received" | "outdated";

const READY_EVERY_MS = 400;
const READY_GIVE_UP_MS = 5 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 120_000;
const WATCH_EVERY_MS = 1000;

// Says the source tab itself is gone or silent (not that one page failed), so a caller can stop
// asking it for more instead of failing every remaining request in turn.
export class SourceGoneError extends Error {
  readonly reason: "closed" | "silent";

  constructor(message: string, reason: "closed" | "silent" = "closed") {
    super(message);
    this.reason = reason;
    this.name = "SourceGoneError";
  }
}

interface Pending {
  resolve: (page: PageCapture) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

// The sender is another site, so only the shape the screen relies on is checked here; the
// readers downstream cope with odd contents.
function isPageCapture(v: unknown): v is PageCapture {
  return (
    isObject(v) &&
    typeof v.url === "string" &&
    typeof v.title === "string" &&
    typeof v.bodyText === "string" &&
    Array.isArray(v.headings) &&
    Array.isArray(v.tables) &&
    isObject(v.pages) &&
    Array.isArray(v.pages.failed)
  );
}

const openerWindow = (): Window | null => (typeof window === "undefined" ? null : window.opener);

export function useCaptureChannel(): {
  status: ChannelStatus;
  page: PageCapture | null;
  sourceOpen: boolean;
  requestSet(url: string): Promise<PageCapture>;
} {
  const [opener] = useState(openerWindow);
  const [status, setStatus] = useState<ChannelStatus>(opener ? "waiting" : "no-opener");
  const [page, setPage] = useState<PageCapture | null>(null);
  const [sourceOpen, setSourceOpen] = useState(!!opener && !opener.closed);
  // The opener is another site, so its origin cannot be read; it is learned from the first
  // page message and used as the target for everything after.
  const originRef = useRef<string | null>(null);
  const pending = useRef(new Map<string, Pending>());
  const gotPage = useRef(false);

  useEffect(() => {
    if (!opener) return;
    const requests = pending.current;

    const settle = (id: string, finish: (p: Pending) => void) => {
      const entry = requests.get(id);
      if (!entry) return;
      clearTimeout(entry.timer);
      requests.delete(id);
      finish(entry);
    };

    const onMessage = (event: MessageEvent) => {
      if (event.source !== opener || !isObject(event.data)) return;
      const data = event.data;
      if (data.type === MSG.page) {
        if (typeof data.version !== "number" || !isPageCapture(data.page)) return;
        originRef.current = event.origin;
        gotPage.current = true;
        if (data.version < BUTTON_VERSION) {
          setPage(null);
          setStatus("outdated");
        } else {
          setPage(data.page);
          setStatus("received");
        }
      } else if (data.type === MSG.set && typeof data.id === "string") {
        if (event.origin !== originRef.current || !isPageCapture(data.page)) return;
        const answer = data.page;
        settle(data.id, (p) => p.resolve(answer));
      } else if (data.type === MSG.error && typeof data.id === "string") {
        if (event.origin !== originRef.current) return;
        const message = typeof data.message === "string" ? data.message : "Could not read that page.";
        settle(data.id, (p) => p.reject(new Error(message)));
      }
    };
    window.addEventListener("message", onMessage);

    const sayReady = () => {
      if (!gotPage.current && !opener.closed) opener.postMessage({ type: MSG.ready }, "*");
    };
    sayReady();
    const readyTimer = setInterval(sayReady, READY_EVERY_MS);
    const giveUp = setTimeout(() => clearInterval(readyTimer), READY_GIVE_UP_MS);

    const watchTimer = setInterval(() => {
      const open = !opener.closed;
      setSourceOpen(open);
      if (open) return;
      for (const id of [...requests.keys()]) {
        settle(id, (p) => p.reject(new SourceGoneError("The page you captured from was closed.")));
      }
    }, WATCH_EVERY_MS);

    return () => {
      window.removeEventListener("message", onMessage);
      clearInterval(readyTimer);
      clearTimeout(giveUp);
      clearInterval(watchTimer);
      for (const entry of requests.values()) {
        clearTimeout(entry.timer);
        entry.reject(new Error("The capture screen was closed."));
      }
      requests.clear();
    };
  }, [opener]);

  const requestSet = useCallback(
    (url: string) =>
      new Promise<PageCapture>((resolve, reject) => {
        const target = originRef.current;
        if (!opener || opener.closed) {
          reject(new SourceGoneError("The page you captured from was closed."));
          return;
        }
        if (!target) {
          reject(new Error("No page has been received from the source tab yet."));
          return;
        }
        const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
        const timer = setTimeout(() => {
          pending.current.delete(id);
          reject(new SourceGoneError("The source tab stopped answering.", "silent"));
        }, REQUEST_TIMEOUT_MS);
        pending.current.set(id, { resolve, reject, timer });
        opener.postMessage({ type: MSG.read, id, url }, target);
      }),
    [opener],
  );

  return { status, page, sourceOpen, requestSet };
}
