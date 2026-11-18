import { useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { useCaptureChannel } from "@/capture/useCaptureChannel";
import { classifyPage, sourceHost } from "@/capture/reader";
import type { PageCapture } from "@/capture/types";
import { CaptureButtonPanel } from "@/components/admin/CaptureButtonPanel";
import { CaptureProductView } from "@/components/capture/CaptureProductView";
import { CaptureSetView } from "@/components/capture/CaptureSetView";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import Admin from "./Admin";

function Received({
  page,
  requestSet,
  sourceOpen,
  onBusyChange,
}: {
  page: PageCapture;
  requestSet: (url: string) => Promise<PageCapture>;
  sourceOpen: boolean;
  onBusyChange: (busy: boolean) => void;
}) {
  const kind = classifyPage(page);
  if (kind === "checklist") return <CaptureSetView page={page} />;
  if (kind === "product") {
    return <CaptureProductView page={page} requestSet={requestSet} sourceOpen={sourceOpen} onBusyChange={onBusyChange} />;
  }
  return <p>This doesn't look like a checklist or a product's list of sets.</p>;
}

const STILL_WAITING_MS = 20_000;
const SET_LIBRARY = "/admin?tab=library";

export default function AdminCapture() {
  const { status, page, sourceOpen, requestSet } = useCaptureChannel();
  const navigate = useNavigate();
  const [slow, setSlow] = useState(false);
  const [busy, setBusy] = useState(false);

  // The hook can stay in "waiting" for good when the read fails on the other tab, so the
  // screen offers a way on rather than saying it is reading forever.
  useEffect(() => {
    setSlow(false);
    if (status !== "waiting") return;
    const timer = setTimeout(() => setSlow(true), STILL_WAITING_MS);
    return () => clearTimeout(timer);
  }, [status]);

  // Opened directly there is no capture to show; the Set library is where the button is offered.
  if (status === "no-opener") return <Navigate to={SET_LIBRARY} replace />;

  function close() {
    // Closing unmounts the queue, which would abandon the sets still waiting to be read.
    if (busy) {
      toast.error("Sets are still being added. Wait for them to finish before closing.");
      return;
    }
    // A fresh visit to the Set library, so sets added just now are in its list.
    navigate(SET_LIBRARY, { replace: true });
  }

  const summary =
    status === "received" && page
      ? `Captured from ${sourceHost(page.url)}`
      : status === "outdated"
        ? "Your Capture set button is out of date."
        : "Reading the page you clicked on…";

  return (
    <>
      <Admin defaultTab="library" />
      <Dialog open onOpenChange={(open) => !open && close()}>
        {/* A stray click beside the dialog must not throw a capture away; it closes from its own button. */}
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto" onInteractOutside={(event) => event.preventDefault()}>
          <DialogHeader>
            <DialogTitle>Capture a set</DialogTitle>
            <DialogDescription>{summary}</DialogDescription>
          </DialogHeader>
          {status === "waiting" && slow && (
            <p className="text-sm text-muted-foreground">
              Still waiting. Long sets take a while to read. If the other tab shows an error, go back to it and
              click Capture set again.
            </p>
          )}
          {status === "outdated" && (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">
                Replace it with this one: delete the old bookmark, then drag the new button to your bookmarks bar.
              </p>
              <CaptureButtonPanel />
            </div>
          )}
          {status === "received" && page && (
            <Received page={page} requestSet={requestSet} sourceOpen={sourceOpen} onBusyChange={setBusy} />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
