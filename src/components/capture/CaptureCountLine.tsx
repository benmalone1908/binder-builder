import type { CaptureStatus } from "@/capture/reader";
import type { CapturePages } from "@/capture/types";

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

export function CaptureCountLine({ status, pages }: { status: CaptureStatus; pages: CapturePages }) {
  const { listed, duplicates, variations, expected, short, failedPages, complete } = status;

  let line = `${listed}${expected === null ? "" : ` of ${expected}`} ${plural(listed, "card", "cards")}`;
  if (variations > 0) line += ` plus ${variations} ${plural(variations, "variation", "variations")}`;
  line += ` · read ${pages.read} of ${pages.total} pages`;
  if (complete) line += " · complete";
  else if (expected === null) line += " · couldn't check the total";
  if (duplicates > 0) line += ` · ${duplicates} repeated ${plural(duplicates, "row", "rows")} ignored`;

  // A page the button never reported on is as unreadable as one it reported failing.
  const unreported = failedPages.length === 0 && pages.read < pages.total;

  return (
    <div className="space-y-1">
      <p className="text-sm text-muted-foreground">{line}</p>
      {short > 0 && expected !== null && (
        <p role="alert" className="text-sm text-destructive">
          The page says this set has {expected} cards, so {short} {plural(short, "is", "are")} missing from this
          capture.
        </p>
      )}
      {failedPages.map((n) => (
        <p key={n} role="alert" className="text-sm text-destructive">
          Couldn't read page {n}.
        </p>
      ))}
      {unreported && (
        <p role="alert" className="text-sm text-destructive">
          Only {pages.read} of {pages.total} pages were read.
        </p>
      )}
    </div>
  );
}
