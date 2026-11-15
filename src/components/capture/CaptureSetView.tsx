import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { captureStatus, cardsToSave, readChecklist, type CapturedChecklist } from "@/capture/reader";
import { detailsFromSetName, type SetDetails } from "@/capture/set-details";
import type { PageCapture } from "@/capture/types";
import {
  countCardsInSet,
  findSetByDetails,
  findSetsBySourceRefs,
  importCapturedSet,
  listBrands,
  type LibraryRef,
} from "@/data/library-capture";
import { useMySets } from "@/contexts/MySetsContext";
import { setFormSchema, type SetFormValues } from "@/lib/schemas";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Form } from "@/components/ui/form";
import { Label } from "@/components/ui/label";
import { SetDetailsFields } from "@/components/sets/SetDetailsFields";
import { CaptureCountLine } from "./CaptureCountLine";
import { CapturedCardsTable } from "./CapturedCardsTable";

const ADD_TO_MINE_KEY = "bindered.captureAddToMine";

// Storage can be blocked or throw; the choice is only a convenience, so a failure means "off".
function readAddToMine(): boolean {
  try {
    return localStorage.getItem(ADD_TO_MINE_KEY) === "true";
  } catch {
    return false;
  }
}

function rememberAddToMine(value: boolean) {
  try {
    localStorage.setItem(ADD_TO_MINE_KEY, String(value));
  } catch {
    // Not remembering the choice is harmless.
  }
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong");

interface Lookup {
  details: SetDetails;
  existing: LibraryRef | null;
  count: number | null;
}

function formValuesOf(details: SetDetails): SetFormValues {
  return {
    ...details,
    insert_set_name: details.insert_set_name ?? "",
    cover_image_url: "",
    notes: "",
  };
}

function detailsOf(values: SetFormValues): SetDetails {
  const insert = values.insert_set_name?.trim() ?? "";
  return {
    name: values.name.trim(),
    year: values.year,
    sport: values.sport,
    brand: values.brand.trim(),
    product_line: values.product_line.trim(),
    // The form offers more types than a captured set can be; the database decides what it accepts.
    set_type: values.set_type as SetDetails["set_type"],
    insert_set_name: values.set_type === "base" || insert === "" ? null : insert,
  };
}

function DetailsForm({
  defaults,
  canSave,
  saving,
  onSave,
}: {
  defaults: SetDetails;
  canSave: boolean;
  saving: boolean;
  onSave: (details: SetDetails) => void;
}) {
  const form = useForm<SetFormValues>({
    resolver: zodResolver(setFormSchema),
    defaultValues: formValuesOf(defaults),
    mode: "onChange",
  });

  // Shows what is wrong (an unknown brand, say) up front, because the button stays disabled until it is fixed.
  useEffect(() => {
    void form.trigger();
  }, [form]);

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit((values) => onSave(detailsOf(values)))} className="space-y-4">
        {/* The cover image and notes are the last two fields; a captured set has neither. */}
        <div className="space-y-4 [&>*:nth-last-child(-n+2)]:hidden">
          <SetDetailsFields form={form} />
        </div>
        <Button type="submit" disabled={!canSave || !form.formState.isValid || saving}>
          Add to library
        </Button>
      </form>
    </Form>
  );
}

function SetView({ checklist, page }: { checklist: CapturedChecklist; page: PageCapture }) {
  const { reload } = useMySets();
  const status = useMemo(() => captureStatus(checklist), [checklist]);
  const [includeVariations, setIncludeVariations] = useState(false);
  const [addToMine, setAddToMine] = useState(readAddToMine);
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(null);
  const { cards, leftOut } = useMemo(() => cardsToSave(checklist, includeVariations), [checklist, includeVariations]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const brands = await listBrands();
      const details = detailsFromSetName(checklist.setName, checklist.sport, brands);
      let existing: LibraryRef | null = null;
      try {
        if (checklist.sourceRef) {
          existing = (await findSetsBySourceRefs([checklist.sourceRef])).get(checklist.sourceRef) ?? null;
        }
        // Without a brand the details cannot match a stored set.
        if (!existing && details.brand) existing = await findSetByDetails(details);
      } catch (error) {
        // The save looks the set up again, so a failed check does not block adding it.
        if (!cancelled) toast.error(messageOf(error));
      }
      const count = existing ? await countCardsInSet(existing.id) : null;
      if (!cancelled) setLookup({ details, existing, count });
    })();
    return () => {
      cancelled = true;
    };
  }, [checklist]);

  async function save(details: SetDetails) {
    setSaving(true);
    try {
      const { data, error } = await importCapturedSet({
        details,
        sourceRef: checklist.sourceRef,
        sourceUrl: page.url,
        cards,
        addToMySets: addToMine,
      });
      if (error || !data) {
        toast.error(error?.message ?? "The set was not saved");
        return;
      }
      toast.success(`Added ${details.name} · ${data.added} ${data.added === 1 ? "card" : "cards"}`);
      if (addToMine) await reload();
      setSavedId(data.setId);
    } catch (error) {
      toast.error(messageOf(error));
    } finally {
      setSaving(false);
    }
  }

  const existing = lookup?.existing ?? null;
  const openId = savedId ?? existing?.id ?? null;

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">{checklist.setName}</h2>
      <CaptureCountLine status={status} pages={checklist.pages} />

      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <Checkbox id="capture-variations" checked={includeVariations} onCheckedChange={(v) => setIncludeVariations(v === true)} />
          <Label htmlFor="capture-variations">Include variations</Label>
        </div>
        {includeVariations && leftOut > 0 && (
          <p className="text-sm text-muted-foreground">
            {leftOut === 1
              ? "1 variation shares a number with its base card and was left out"
              : `${leftOut} variations share a number with their base card and were left out`}
          </p>
        )}
        <div className="flex items-center gap-2">
          <Checkbox
            id="capture-add-to-mine"
            checked={addToMine}
            onCheckedChange={(v) => {
              setAddToMine(v === true);
              rememberAddToMine(v === true);
            }}
          />
          <Label htmlFor="capture-add-to-mine">Also add to my sets</Label>
        </div>
      </div>

      {!lookup && <p className="text-sm text-muted-foreground">Checking the library…</p>}

      {lookup && existing && (
        <div className="space-y-3">
          <p>
            Already in the library
            {lookup.count !== null && ` · ${lookup.count} cards there`} · this capture would add up to {cards.length}
          </p>
          <div className="flex gap-2">
            <Button onClick={() => void save(lookup.details)} disabled={!status.canSave || saving}>
              Add missing cards
            </Button>
          </div>
        </div>
      )}

      {lookup && !existing && !savedId && (
        <DetailsForm defaults={lookup.details} canSave={status.canSave} saving={saving} onSave={(d) => void save(d)} />
      )}

      {openId && (
        <Button asChild variant="outline">
          <Link to={`/library/${openId}`}>Open in library</Link>
        </Button>
      )}

      <CapturedCardsTable cards={cards} />
    </div>
  );
}

export function CaptureSetView({ page }: { page: PageCapture }) {
  // The page came from another site, so a shape this reader cannot follow must not blank the screen.
  const checklist = useMemo(() => {
    try {
      return readChecklist(page);
    } catch {
      return null;
    }
  }, [page]);

  if (!checklist) return <p>Couldn't read this page.</p>;
  return <SetView checklist={checklist} page={page} />;
}
