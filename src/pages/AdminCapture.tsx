import { useEffect, useState } from "react";
import { useCaptureChannel } from "@/capture/useCaptureChannel";
import { classifyPage, sourceHost } from "@/capture/reader";
import type { PageCapture } from "@/capture/types";
import { CaptureButtonPanel } from "@/components/admin/CaptureButtonPanel";
import { CaptureProductView } from "@/components/capture/CaptureProductView";
import { CaptureSetView } from "@/components/capture/CaptureSetView";

function Received({
  page,
  requestSet,
  sourceOpen,
}: {
  page: PageCapture;
  requestSet: (url: string) => Promise<PageCapture>;
  sourceOpen: boolean;
}) {
  const kind = classifyPage(page);
  if (kind === "checklist") return <CaptureSetView page={page} />;
  if (kind === "product") return <CaptureProductView page={page} requestSet={requestSet} sourceOpen={sourceOpen} />;
  return <p>This doesn't look like a checklist or a product's list of sets.</p>;
}

const STILL_WAITING_MS = 20_000;

export default function AdminCapture() {
  const { status, page, sourceOpen, requestSet } = useCaptureChannel();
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
    // The button opens this screen as a compact window with no app header, so it lays itself out.
    <main className="mx-auto max-w-2xl space-y-6 p-4">
      <h1 className="text-xl font-bold">Capture a set</h1>
      {status === "no-opener" && (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            This screen is filled by the Capture set button. Install it, then click it while you are on a
            set's page on the source site.
          </p>
          <CaptureButtonPanel />
          {/* Opened directly there is nothing to lose, and without the header this is the only way on. */}
          <a href="/admin" className="inline-block text-sm underline underline-offset-4">
            Back to Admin
          </a>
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
      {status === "received" && page && (
        <>
          <p className="text-sm text-muted-foreground">{`Captured from ${sourceHost(page.url)}`}</p>
          <Received page={page} requestSet={requestSet} sourceOpen={sourceOpen} />
        </>
      )}
    </main>
  );
}
