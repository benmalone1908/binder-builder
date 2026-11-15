import { useEffect, useState } from "react";
import { useCaptureChannel } from "@/capture/useCaptureChannel";
import { captureStatus, classifyPage, readChecklist, readProduct } from "@/capture/reader";
import type { PageCapture } from "@/capture/types";
import { CaptureButtonPanel } from "@/components/admin/CaptureButtonPanel";

// Tasks 7 and 8 replace these two with the real views.
function CaptureSetView({ page }: { page: PageCapture }) {
  const checklist = readChecklist(page);
  const status = captureStatus(checklist);
  return (
    <div>
      <h2 className="text-lg font-semibold">{checklist.setName}</h2>
      <p className="text-sm text-muted-foreground">
        {status.listed} of {status.expected ?? "an unknown number of"} cards
      </p>
    </div>
  );
}

function CaptureProductView({ page }: { page: PageCapture }) {
  const product = readProduct(page);
  return (
    <div>
      <h2 className="text-lg font-semibold">{product.productName}</h2>
      <p className="text-sm text-muted-foreground">{product.entries.length} sets</p>
    </div>
  );
}

function Received({ page }: { page: PageCapture }) {
  const kind = classifyPage(page);
  if (kind === "checklist") return <CaptureSetView page={page} />;
  if (kind === "product") return <CaptureProductView page={page} />;
  return <p>This doesn't look like a checklist or a product's list of sets.</p>;
}

const STILL_WAITING_MS = 20_000;

export default function AdminCapture() {
  const { status, page } = useCaptureChannel();
  const [slow, setSlow] = useState(false);

  // The hook can stay in "waiting" for good when the read fails on the other tab, so the
  // screen offers a way on rather than saying it is reading forever.
  useEffect(() => {
    setSlow(false);
    if (status !== "waiting") return;
    const timer = setTimeout(() => setSlow(true), STILL_WAITING_MS);
    return () => clearTimeout(timer);
  }, [status]);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Capture a set</h1>
      {status === "no-opener" && (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            This screen is filled by the Capture set button. Install it, then click it while you are on a
            set's page on the source site.
          </p>
          <CaptureButtonPanel />
        </div>
      )}
      {status === "waiting" && (
        <div className="space-y-2">
          <p>Reading the page you clicked on…</p>
          {slow && (
            <p className="text-sm text-muted-foreground">
              Still waiting. Long sets take a while to read. If the other tab shows an error, go back to it and
              click Capture set again.
            </p>
          )}
        </div>
      )}
      {status === "outdated" && (
        <div className="space-y-3">
          <p>Your Capture set button is out of date.</p>
          <p className="text-sm text-muted-foreground">
            Replace it with this one: delete the old bookmark, then drag the new button to your bookmarks bar.
          </p>
          <CaptureButtonPanel />
        </div>
      )}
      {status === "received" && page && <Received page={page} />}
    </div>
  );
}
