import { useCallback, useState } from "react";
import { buttonHref } from "@/capture/button";

export function CaptureButtonPanel() {
  const [clicked, setClicked] = useState(false);

  // React refuses to render javascript: URLs in href, so the attribute is set directly. The
  // origin must be exactly window.location.origin: the button compares it literally.
  const attach = useCallback((el: HTMLAnchorElement | null) => {
    el?.setAttribute("href", buttonHref(window.location.origin));
  }, []);

  return (
    <div className="space-y-3 rounded-lg border bg-muted/20 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <a
          ref={attach}
          draggable
          onClick={(e) => {
            e.preventDefault();
            setClicked(true);
          }}
          className="inline-flex cursor-grab items-center rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground"
        >
          Capture set
        </a>
        {clicked && (
          <p role="status" className="text-sm text-muted-foreground">
            Don't click it here. Drag it up to your bookmarks bar instead.
          </p>
        )}
      </div>
      <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
        <li>Drag the Capture set button to your browser's bookmarks bar.</li>
        <li>Open a set's checklist or a product's list of sets on the source site.</li>
        <li>Click Capture set in your bookmarks bar. This tab fills with what the page holds.</li>
      </ol>
    </div>
  );
}
