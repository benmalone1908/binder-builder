import { captureStatus, cardsToSave, readChecklist, type CaptureStatus } from "@/capture/reader";
import type { SetDetails } from "@/capture/set-details";
import type { PageCapture } from "@/capture/types";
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
const GAP_MS = 1000;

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
  opts: { includeVariations: boolean; addToMySets: boolean },
  deps: QueueDeps,
): Promise<Pick<QueueItem, "state" | "message">> {
  const page = await deps.requestSet(item.url);
  const checklist = readChecklist(page);
  const status = captureStatus(checklist);
  if (!status.canSave) return { state: "failed", message: whyNotSaved(status, checklist.pages) };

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

// One set at a time, in order: the next read starts only after the last set is saved. A closed
// source tab stops the run and leaves the rest waiting so it can be picked up again.
export async function runQueue(
  items: QueueItem[],
  opts: { includeVariations: boolean; addToMySets: boolean },
  deps: QueueDeps,
  onChange: (items: QueueItem[]) => void,
): Promise<"finished" | "paused"> {
  let current = items;
  const update = (index: number, patch: Partial<QueueItem>) => {
    current = current.map((it, i) => (i === index ? { ...it, ...patch } : it));
    onChange(current);
  };

  for (let index = 0; index < current.length; index++) {
    if (current[index].state !== "waiting") continue;
    if (!deps.isSourceOpen()) return "paused";

    update(index, { state: "reading", message: null });
    try {
      update(index, await processItem(current[index], opts, deps));
    } catch (error) {
      // A read that fails because the tab went away is not the set's fault; it goes back to waiting.
      if (!deps.isSourceOpen()) {
        update(index, { state: "waiting", message: null });
        return "paused";
      }
      update(index, { state: "failed", message: messageOf(error) });
    }

    try {
      await deps.pause(GAP_MS);
    } catch {
      // The gap is only politeness; failing to wait must not stop the run.
    }
  }
  return "finished";
}
