import { captureStatus, cardsToSave, classifyPage, readChecklist, type CaptureStatus } from "@/capture/reader";
import type { SetDetails } from "@/capture/set-details";
import type { PageCapture } from "@/capture/types";
import { SourceGoneError } from "@/capture/useCaptureChannel";
import type { importCapturedSet } from "@/data/library-capture";

export type QueueState = "waiting" | "reading" | "saved" | "failed" | "skipped";

export interface QueueItem {
  key: string;
  label: string;
  url: string;
  details: SetDetails;
  sourceRef: string | null;
  state: QueueState;
  message: string | null;
}

export interface QueueDeps {
  requestSet(url: string): Promise<PageCapture>;
  save(input: Parameters<typeof importCapturedSet>[0]): ReturnType<typeof importCapturedSet>;
  isSourceOpen(): boolean;
  pause(ms: number): Promise<void>;
}

// The source tab paces its own page reads; this gap keeps one set from starting right on the
// heels of the last.
export const GAP_MS = 1000;

export interface QueueOptions {
  includeVariations: boolean;
  addToMySets: boolean;
  // Defaults to GAP_MS; tests shorten it.
  gapMs?: number;
}

export type QueueResult =
  | { outcome: "finished" }
  | { outcome: "paused"; reason: "closed" | "silent"; message: string };

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
const messageOf = (error: unknown) => (error instanceof Error && error.message ? error.message : "Something went wrong");

// What is wrong with a capture that cannot be saved, in the words the single-set screen uses.
function whyNotSaved(status: CaptureStatus, pages: { total: number; read: number }): string {
  if (status.failedPages.length > 0) {
    return status.failedPages.map((n) => `Couldn't read page ${n}.`).join(" ");
  }
  if (pages.read < pages.total) return `Only ${pages.read} of ${pages.total} pages were read.`;
  if (status.short > 0 && status.expected !== null) {
    return `The page says this set has ${status.expected} cards, so ${status.short} ${plural(status.short, "is", "are")} missing from this capture.`;
  }
  return "No cards were found on the page.";
}

async function processItem(
  item: QueueItem,
  opts: QueueOptions,
  deps: QueueDeps,
): Promise<Pick<QueueItem, "state" | "message">> {
  const page = await deps.requestSet(item.url);
  // The saved set takes its name and number from the request, so a page for anything else must
  // never be saved under them.
  if (classifyPage(page) !== "checklist") return { state: "failed", message: "That page isn't a set's checklist." };
  const checklist = readChecklist(page);
  if (item.sourceRef !== null && checklist.sourceRef !== item.sourceRef) {
    return { state: "failed", message: "The source tab returned a different set's page." };
  }
  const status = captureStatus(checklist);
  if (!status.canSave) return { state: "failed", message: whyNotSaved(status, checklist.pages) };
  // The stated total is the only guard against a layout change at the source, and nobody is
  // looking at this capture to accept the risk, so it is not saved.
  if (status.unchecked) {
    return {
      state: "failed",
      message: "This set's page didn't state its total, so it couldn't be checked. Capture it from its own page instead.",
    };
  }

  const { cards } = cardsToSave(checklist, opts.includeVariations);
  const { data, error } = await deps.save({
    details: item.details,
    sourceRef: item.sourceRef,
    sourceUrl: page.url,
    cards,
    addToMySets: opts.addToMySets,
  });
  if (error || !data) return { state: "failed", message: error?.message ?? "The set was not saved" };
  if (!data.created && data.added === 0) return { state: "skipped", message: "Already in the library" };
  return { state: "saved", message: `${data.added} ${plural(data.added, "card", "cards")}` };
}

// One set at a time, in order: the next read starts only after the last set is saved. A source
// tab that is closed or silent stops the run and leaves the rest waiting so it can be picked up again.
export async function runQueue(
  items: QueueItem[],
  opts: QueueOptions,
  deps: QueueDeps,
  onChange: (items: QueueItem[]) => void,
): Promise<QueueResult> {
  let current = items;
  const update = (index: number, patch: Partial<QueueItem>) => {
    current = current.map((it, i) => (i === index ? { ...it, ...patch } : it));
    onChange(current);
  };

  for (let index = 0; index < current.length; index++) {
    if (current[index].state !== "waiting") continue;
    if (!deps.isSourceOpen()) {
      return { outcome: "paused", reason: "closed", message: "The page you captured from was closed." };
    }

    update(index, { state: "reading", message: null });
    try {
      update(index, await processItem(current[index], opts, deps));
    } catch (error) {
      if (error instanceof SourceGoneError) {
        // The tab, not the set, is the problem; the set goes back to waiting for another try.
        update(index, { state: "waiting", message: null });
        return { outcome: "paused", reason: error.reason, message: error.message };
      }
      update(index, { state: "failed", message: messageOf(error) });
    }

    try {
      await deps.pause(opts.gapMs ?? GAP_MS);
    } catch {
      // The gap is only politeness; failing to wait must not stop the run.
    }
  }
  return { outcome: "finished" };
}
