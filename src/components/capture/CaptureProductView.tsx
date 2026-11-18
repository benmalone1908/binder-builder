import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { readProduct, sourceHost, type CapturedProduct, type EntryGroup, type ProductEntry } from "@/capture/reader";
import { readAddToMine, rememberAddToMine } from "@/capture/add-to-mine";
import { GAP_MS, runQueue, type QueueDeps, type QueueItem, type QueueResult, type QueueState } from "@/capture/queue";
import { detailsForBase, detailsForEntry, type SetDetails } from "@/capture/set-details";
import type { PageCapture } from "@/capture/types";
import { findSetsBySourceRefs, importCapturedSet, listBrands, type LibraryRef } from "@/data/library-capture";
import { useMySets } from "@/contexts/MySetsContext";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { ComboboxWithCreate } from "@/components/shared/ComboboxWithCreate";

const BASE_KEY = "base";

const OPTIONAL_GROUPS: Array<{ group: EntryGroup; label: string }> = [
  { group: "insert_parallel", label: "Insert parallels" },
  { group: "base_parallel", label: "Base parallels" },
  { group: "auto_relic", label: "Autographs and relics" },
  { group: "promo", label: "Promos" },
  { group: "other", label: "Other sets" },
];

const STATE_TEXT: Record<QueueState, string> = {
  waiting: "Waiting",
  reading: "Reading…",
  saved: "Saved",
  failed: "Failed",
  skipped: "Skipped",
};

const ADVICE = "Open the product's page there and click Capture set again. Sets already added will show as In library.";
const PAUSED_TEXT = { closed: `The source tab was closed. ${ADVICE}`, silent: `The source tab stopped answering. ${ADVICE}` };

const plural = (n: number) => `${n} ${n === 1 ? "set" : "sets"}`;
const messageOf = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong");
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

interface Row {
  key: string;
  label: string;
  description: string;
  url: string;
  sourceRef: string | null;
  group: "base" | EntryGroup;
  entry: ProductEntry | null;
}

function rowsOf(product: CapturedProduct): Row[] {
  const base: Row = {
    key: BASE_KEY,
    label: "Base set",
    description: "",
    url: product.base.url,
    sourceRef: product.base.sourceRef,
    group: "base",
    entry: null,
  };
  // The address is part of the key because two sets can share a name on one page.
  return [
    base,
    ...product.entries.map((entry, i): Row => ({
      key: `${i}:${entry.url}`,
      label: entry.name,
      description: entry.description,
      url: entry.url,
      sourceRef: entry.sourceRef,
      group: entry.group,
      entry,
    })),
  ];
}

function detailsFor(product: CapturedProduct, row: Row, brands: string[]): SetDetails {
  return row.entry
    ? detailsForEntry(product.productName, product.sport, row.entry, brands)
    : detailsForBase(product.productName, product.sport, brands);
}

function RowLine({
  row,
  checked,
  inLibrary,
  onChange,
}: {
  row: Row;
  checked: boolean;
  inLibrary: boolean;
  onChange: (checked: boolean) => void;
}) {
  const id = `product-row-${row.key}`;
  return (
    <li className="flex items-start gap-2">
      <Checkbox
        id={id}
        aria-label={row.label}
        className="mt-0.5"
        checked={checked}
        disabled={inLibrary}
        onCheckedChange={(v) => onChange(v === true)}
      />
      <label htmlFor={id} className="flex flex-col text-sm">
        <span>{row.label}</span>
        {row.description && <span className="text-muted-foreground">{row.description}</span>}
      </label>
      {inLibrary && <span className="ml-auto text-xs text-muted-foreground">In library</span>}
    </li>
  );
}

function ProductView({
  product,
  requestSet,
  sourceOpen,
  gapMs,
  onBusyChange,
}: {
  product: CapturedProduct;
  requestSet: (url: string) => Promise<PageCapture>;
  sourceOpen: boolean;
  gapMs: number;
  onBusyChange?: (busy: boolean) => void;
}) {
  const { reload } = useMySets();
  const rows = useMemo(() => rowsOf(product), [product]);
  const [brands, setBrands] = useState<string[] | null>(null);
  const [inLibrary, setInLibrary] = useState<Map<string, LibraryRef> | null>(null);
  const [pickedBrand, setPickedBrand] = useState("");
  const [toggles, setToggles] = useState<Record<string, boolean>>({});
  const [shown, setShown] = useState<Partial<Record<EntryGroup, boolean>>>({});
  const [includeVariations, setIncludeVariations] = useState(false);
  const [addToMine, setAddToMine] = useState(readAddToMine);
  const [confirming, setConfirming] = useState(false);
  const [items, setItems] = useState<QueueItem[] | null>(null);
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState<"closed" | "silent" | null>(null);

  // The queue is one run at a time; the ref closes the gap before the state update lands.
  const runningRef = useRef(false);
  const sourceOpenRef = useRef(sourceOpen);
  const mountedRef = useRef(true);
  sourceOpenRef.current = sourceOpen;
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Whoever holds this view (the capture dialog) must not close it in the middle of a run.
  useEffect(() => {
    onBusyChange?.(running);
    return () => onBusyChange?.(false);
  }, [running, onBusyChange]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const known = await listBrands();
      let found = new Map<string, LibraryRef>();
      try {
        const refs = rows.map((r) => r.sourceRef).filter((r): r is string => r !== null);
        found = await findSetsBySourceRefs(refs);
      } catch (error) {
        // Adding a set that is already there only skips it, so a failed check does not block the screen.
        if (!cancelled) toast.error(messageOf(error));
      }
      if (cancelled) return;
      setBrands(known);
      setInLibrary(found);
    })();
    return () => {
      cancelled = true;
    };
  }, [rows]);

  const isInLibrary = (row: Row) => row.sourceRef !== null && (inLibrary?.has(row.sourceRef) ?? false);
  const defaultChecked = (row: Row) => (row.group === "base" || row.group === "insert") && !isInLibrary(row);
  const isChecked = (row: Row) => !isInLibrary(row) && (toggles[row.key] ?? defaultChecked(row));
  const isVisible = (row: Row) => row.group === "base" || row.group === "insert" || shown[row.group] === true;

  const known = brands ?? [];
  const brandKnown = detailsFor(product, rows[0], known).brand !== "";
  // A brand the admin picked may not be in the library yet, so it is offered to the splitter too;
  // that keeps the product line from swallowing the brand's name.
  const brandList = pickedBrand ? [...known, pickedBrand] : known;
  const detailsOf = (row: Row): SetDetails => {
    const details = detailsFor(product, row, brandList);
    // The product name may not start with the picked brand at all; the pick still decides the brand.
    return details.brand === "" ? { ...details, brand: pickedBrand } : details;
  };

  const chosen = rows.filter((row) => isVisible(row) && isChecked(row));
  // Hidden groups are cleared too, so a tick made earlier cannot come back when its group is shown again.
  const clearAll = () => setToggles(Object.fromEntries(rows.map((row) => [row.key, false])));
  const brandReady = brandKnown || pickedBrand.trim() !== "";
  const loaded = brands !== null && inLibrary !== null;

  const run = useCallback(
    async (list: QueueItem[]) => {
      if (runningRef.current) return;
      runningRef.current = true;
      setRunning(true);
      setPaused(null);
      const deps: QueueDeps = {
        requestSet,
        save: importCapturedSet,
        isSourceOpen: () => mountedRef.current && sourceOpenRef.current,
        pause: wait,
      };
      let result: QueueResult = { outcome: "finished" };
      let latest = list;
      try {
        result = await runQueue(list, { includeVariations, addToMySets: addToMine, gapMs }, deps, (next) => {
          latest = next;
          if (mountedRef.current) setItems(next);
        });
      } catch (error) {
        // runQueue is not meant to throw; if it ever does, the run must still release its lock.
        toast.error(messageOf(error));
      } finally {
        runningRef.current = false;
        if (mountedRef.current) {
          setRunning(false);
          setPaused(result.outcome === "paused" ? result.reason : null);
        }
      }
      if (addToMine && latest.some((i) => i.state === "saved") && mountedRef.current) {
        try {
          await reload();
        } catch (error) {
          toast.error(messageOf(error));
        }
      }
    },
    [requestSet, includeVariations, addToMine, reload, gapMs],
  );

  function start() {
    if (runningRef.current) return;
    const list = chosen.map(
      (row): QueueItem => ({
        key: row.key,
        label: row.label,
        url: row.url,
        details: detailsOf(row),
        sourceRef: row.sourceRef,
        state: "waiting",
        message: null,
      }),
    );
    setItems(list);
    void run(list);
  }

  function retry() {
    if (!items) return;
    const next = items.map((i) => (i.state === "failed" ? { ...i, state: "waiting" as const, message: null } : i));
    setItems(next);
    void run(next);
  }

  const rowLine = (row: Row) => (
    <RowLine
      key={row.key}
      row={row}
      checked={isChecked(row)}
      inLibrary={isInLibrary(row)}
      onChange={(v) => setToggles((t) => ({ ...t, [row.key]: v }))}
    />
  );

  const failed = items?.filter((i) => i.state === "failed").length ?? 0;
  const waiting = items?.filter((i) => i.state === "waiting").length ?? 0;

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">{product.productName}</h2>

      {!items && (
        <>
          {!loaded && <p className="text-sm text-muted-foreground">Checking the library…</p>}

          {loaded && !brandKnown && (
            <div className="max-w-xs space-y-1">
              <Label>Brand</Label>
              <ComboboxWithCreate table="brands" value={pickedBrand} onChange={setPickedBrand} placeholder="Brand" />
              <p className="text-xs text-muted-foreground">The brand couldn't be read from the product's name.</p>
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Checkbox id="product-variations" checked={includeVariations} onCheckedChange={(v) => setIncludeVariations(v === true)} />
              <Label htmlFor="product-variations">Include variations</Label>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="product-add-to-mine"
                checked={addToMine}
                onCheckedChange={(v) => {
                  setAddToMine(v === true);
                  rememberAddToMine(v === true);
                }}
              />
              <Label htmlFor="product-add-to-mine">Also add to my sets</Label>
            </div>
          </div>

          {loaded && (
            <div className="space-y-4">
              <Button variant="outline" size="sm" onClick={clearAll} disabled={!rows.some(isChecked)}>
                Clear all
              </Button>

              {/* Each optional group opens right under its own box. Listed below the inserts, its
                  sets appeared off screen and ticking the box looked like it did nothing. */}
              {OPTIONAL_GROUPS.map(({ group, label }) => {
                const inGroup = rows.filter((r) => r.group === group);
                if (inGroup.length === 0) return null;
                const open = shown[group] === true;
                return (
                  <section key={group} className="space-y-2">
                    <div className="flex items-center gap-2">
                      <Checkbox
                        id={`product-group-${group}`}
                        checked={open}
                        onCheckedChange={(v) => setShown((s) => ({ ...s, [group]: v === true }))}
                      />
                      <Label htmlFor={`product-group-${group}`}>{`${label} (${inGroup.length})`}</Label>
                    </div>
                    {open && <ul className="ml-2 space-y-2 border-l pl-4">{inGroup.map(rowLine)}</ul>}
                  </section>
                );
              })}

              {[
                { title: "Base set", group: "base" },
                { title: "Inserts", group: "insert" },
              ].map(({ title, group }) => {
                const inGroup = rows.filter((r) => r.group === group);
                if (inGroup.length === 0) return null;
                return (
                  <section key={group} className="space-y-2">
                    <h3 className="text-sm font-medium">{title}</h3>
                    <ul className="space-y-2">{inGroup.map(rowLine)}</ul>
                  </section>
                );
              })}
            </div>
          )}

          {/* Pinned to the bottom of whatever scrolls (the capture dialog): at the end of a long
              list the count changed off screen as sets were ticked. The dialog has 1.5rem of
              padding, and a bar pinned at 0 stops short of it and lets the list show beneath; the
              negative offset and margin carry the bar's own padding down to the dialog's edge. */}
          <div className="sticky -bottom-6 z-10 -mb-6 border-t bg-background pb-6 pt-3">
            <Button onClick={() => setConfirming(true)} disabled={!loaded || chosen.length === 0 || !brandReady || running}>
              {`Add ${plural(chosen.length)}`}
            </Button>
          </div>

          <AlertDialog open={confirming} onOpenChange={setConfirming}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{`Add ${plural(chosen.length)} to the library?`}</AlertDialogTitle>
                <AlertDialogDescription>
                  {`Leave the other tab open while they're read. They will be read from ${sourceHost(product.base.url)}.`}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={start}>Add sets</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </>
      )}

      {items && (
        <div className="space-y-3">
          <ul className="space-y-2">
            {items.map((item) => (
              <li key={item.key} className="flex flex-wrap items-baseline gap-x-3 text-sm">
                <span className="font-medium">{item.label}</span>
                <span className={item.state === "failed" ? "text-destructive" : "text-muted-foreground"}>{STATE_TEXT[item.state]}</span>
                {item.message && <span className={item.state === "failed" ? "text-destructive" : "text-muted-foreground"}>{item.message}</span>}
              </li>
            ))}
          </ul>
          {paused && (
            <p role="alert" className="text-sm text-destructive">
              {PAUSED_TEXT[paused]}
            </p>
          )}
          {!running && (failed > 0 || waiting > 0) && (
            <Button onClick={retry} disabled={!sourceOpen}>
              {failed > 0 ? "Retry failed" : "Continue"}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

export function CaptureProductView({
  page,
  requestSet,
  sourceOpen,
  gapMs = GAP_MS,
  onBusyChange,
}: {
  page: PageCapture;
  requestSet: (url: string) => Promise<PageCapture>;
  sourceOpen: boolean;
  // Only tests change this.
  gapMs?: number;
  onBusyChange?: (busy: boolean) => void;
}) {
  // The page came from another site, so a shape this reader cannot follow must not blank the screen.
  const product = useMemo(() => {
    try {
      return readProduct(page);
    } catch {
      return null;
    }
  }, [page]);

  if (!product) return <p>Couldn't read this page.</p>;
  // Keyed by address so capturing the same product again keeps its queue, and another product starts fresh.
  return (
    <ProductView
      key={page.url}
      product={product}
      requestSet={requestSet}
      sourceOpen={sourceOpen}
      gapMs={gapMs}
      onBusyChange={onBusyChange}
    />
  );
}
