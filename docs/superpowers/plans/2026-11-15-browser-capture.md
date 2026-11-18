# Browser Capture Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the admin add sets to the library by clicking a bookmark button on a set's page, or on a product's list of sets, at the source site in their own browser.

**Architecture:** A self-contained bookmark button reads the page it is clicked on (following a checklist's page links), opens the app's admin-only capture screen in a new tab, and passes the page across with `postMessage`. The capture screen classifies the page, reads it into cards or a product's entries with pure functions, and saves through one database function that writes a set and its cards in a single transaction. For a product, the capture screen keeps a queue and asks the button's tab to read one set at a time.

**Tech Stack:** Vite 5, React 18, TypeScript, Supabase JS v2 (Postgres function via `rpc`), react-hook-form + Zod, shadcn/ui, vitest + @testing-library/react (jsdom).

**Spec:** `docs/superpowers/specs/2026-11-15-set-library-sourcing-design.md`

**Branch:** create `feature/browser-capture` from `main`. The proof on `spike/browser-capture` (commit `86b3c90`: `src/lib/capture.ts`, `src/lib/capture.test.ts`, `src/pages/CaptureTest.tsx`) is reference to port from with `git show spike/browser-capture:<path>`. Do not merge or cherry-pick it.

**Out of scope (later plans):** library at scale, requesting a set, finding what's new.

## Global Constraints

- The source is never named. No site name, domain or real address in code, tests, fixtures, comments, docs or commit messages. Tests use `https://source.example` and invented players and sets. Page rules may name path words (`/ViewCard.`, `/Person.`, `/Team.`, `/Checklist.`, `/Inserts.`) because they describe a page's shape.
- Raw captures live only in git-ignored `supabase/.temp/captures/`. Implementers may read them to shape fixtures; nothing copied from them is committed except structure.
- Point-and-click only. No keyboard-shortcut paths.
- The capture screen is admin-only (`ProtectedRoute adminOnly`). All Supabase writes go through `src/data/*`.
- Nothing received from the button is inserted as HTML. Messages are accepted only from `window.opener` (screen) or from the app's origin (button).
- A capture whose non-variation card count is below the page's stated total, or with a failed page, cannot be saved.
- Status labels stay Need / Pending / Have (`lib/status`). Destructive actions use `AlertDialog`.
- Tests are colocated `*.test.ts(x)`; run with `npm test`. Lint gate: zero ESLint errors in files a task creates or modifies (five pre-existing errors in `src/components/admin/UsersTab.tsx` are out of scope).
- Claude cannot run `supabase db push`. Task 1 writes the migration; Ben pushes it in Task 10.
- Commit after every task with a conventional-commit message.

## Review Focus

1. **A page that is neither a checklist nor a product list** (wrong page, or the source changed its layout). The capture screen says "This doesn't look like a checklist or a product's list of sets." and offers nothing to save. Tests in Tasks 3 and 6.
2. **A short capture.** Fewer non-variation cards than the page states, or a failed page: shown in red, **Add to library** disabled; in a queue the set is marked failed and not saved. Tests in Tasks 3, 7 and 8.
3. **The source tab closing mid-queue.** The queue pauses with a message, saved sets stay saved, the rest stay waiting. Test in Task 8.
4. **An out-of-date button.** A capture with an older version shows the "out of date" banner with a fresh button and is not read. Test in Task 6.
5. **Untrusted input.** A message from a window that is not the opener is ignored; card text containing markup renders as text. Tests in Tasks 6 and 7.

---

### Task 1: Schema, types and golf

**Files:**
- Create: `supabase/migrations/20261116000000_library_capture.sql`
- Modify: `src/integrations/supabase/types.ts`, `src/lib/sports.ts`, `src/lib/sports.test.ts` (create if absent)

**Interfaces:**
- Produces: columns `library_sets.source_ref` / `source_url` / `imported_at`, `library_checklist_items.notes`; sport `golf`; database function `import_library_set(p_set jsonb, p_cards jsonb, p_add_to_my_sets boolean) returns jsonb` → `{ set_id, created, added, skipped }`.

- [ ] **Step 1: Write the failing test** — `sports.test.ts`: `SPORTS` contains `"golf"`; `SPORT_LABELS.golf === "Golf"`.
- [ ] **Step 2: Run it** — `npx vitest run src/lib/sports.test.ts` → FAIL.
- [ ] **Step 3: Add golf to `SPORTS` and `SPORT_LABELS`** (before `"other"`).
- [ ] **Step 4: Write the migration**

```sql
ALTER TABLE public.library_sets
  ADD COLUMN IF NOT EXISTS source_ref text,
  ADD COLUMN IF NOT EXISTS source_url text,
  ADD COLUMN IF NOT EXISTS imported_at timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS library_sets_source_ref_unique
  ON public.library_sets (source_ref) WHERE source_ref IS NOT NULL;

ALTER TABLE public.library_checklist_items ADD COLUMN IF NOT EXISTS notes text;

ALTER TABLE public.library_sets DROP CONSTRAINT IF EXISTS library_sets_sport_check;
ALTER TABLE public.library_sets ADD CONSTRAINT library_sets_sport_check
  CHECK (sport IN ('baseball', 'basketball', 'football', 'hockey', 'soccer', 'golf', 'other'));

-- Saves a captured set and its cards together. Runs with the caller's rights, so the
-- existing admin-only RLS on the library tables decides who may use it.
CREATE OR REPLACE FUNCTION public.import_library_set(
  p_set jsonb, p_cards jsonb, p_add_to_my_sets boolean DEFAULT false
) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  v_id uuid;
  v_created boolean := false;
  v_added integer := 0;
BEGIN
  IF NULLIF(p_set->>'source_ref', '') IS NOT NULL THEN
    SELECT id INTO v_id FROM library_sets WHERE source_ref = p_set->>'source_ref';
  END IF;

  IF v_id IS NULL THEN
    SELECT id INTO v_id FROM library_sets
    WHERE name = p_set->>'name'
      AND year = (p_set->>'year')::integer
      AND brand = p_set->>'brand'
      AND product_line = p_set->>'product_line'
      AND set_type = (p_set->>'set_type')::set_type
      AND COALESCE(insert_set_name, '') = COALESCE(p_set->>'insert_set_name', '');

    IF v_id IS NULL THEN
      INSERT INTO library_sets (name, year, sport, brand, product_line, set_type, insert_set_name,
                                source_ref, source_url, imported_at)
      VALUES (p_set->>'name', (p_set->>'year')::integer, p_set->>'sport', p_set->>'brand',
              p_set->>'product_line', (p_set->>'set_type')::set_type,
              NULLIF(p_set->>'insert_set_name', ''), NULLIF(p_set->>'source_ref', ''),
              NULLIF(p_set->>'source_url', ''), now())
      RETURNING id INTO v_id;
      v_created := true;
    ELSE
      -- A hand-entered set meeting its captured twin: remember where it came from.
      UPDATE library_sets
      SET source_ref = NULLIF(p_set->>'source_ref', ''),
          source_url = NULLIF(p_set->>'source_url', ''),
          imported_at = now()
      WHERE id = v_id AND source_ref IS NULL AND NULLIF(p_set->>'source_ref', '') IS NOT NULL;
    END IF;
  END IF;

  -- The existing unique index on (set, number, player, year, parallel) decides what is "already there".
  WITH ins AS (
    INSERT INTO library_checklist_items (library_set_id, card_number, player_name, team, notes)
    SELECT v_id, c->>'card_number', c->>'player_name', NULLIF(c->>'team', ''), NULLIF(c->>'notes', '')
    FROM jsonb_array_elements(p_cards) AS c
    ON CONFLICT DO NOTHING
    RETURNING 1
  )
  SELECT count(*) INTO v_added FROM ins;

  IF p_add_to_my_sets THEN
    INSERT INTO user_sets (user_id, library_set_id) VALUES (auth.uid(), v_id) ON CONFLICT DO NOTHING;
  END IF;

  RETURN jsonb_build_object('set_id', v_id, 'created', v_created, 'added', v_added,
                            'skipped', jsonb_array_length(p_cards) - v_added);
END $$;

GRANT EXECUTE ON FUNCTION public.import_library_set(jsonb, jsonb, boolean) TO authenticated;
```

- [ ] **Step 5: Hand-edit `types.ts` to match** what `supabase gen types` will produce after the push: add `source_ref: string | null`, `source_url: string | null`, `imported_at: string | null` to `library_sets` Row/Insert/Update (optional in Insert/Update); `notes: string | null` to `library_checklist_items` Row/Insert/Update; and under `Functions`: `import_library_set: { Args: { p_set: Json; p_cards: Json; p_add_to_my_sets?: boolean }; Returns: Json }`.
- [ ] **Step 6: Verify** — `npm test && npm run build` pass.
- [ ] **Step 7: Commit** — `feat(db): capture columns, golf, and an all-or-nothing set import function`

---

### Task 2: The button

**Files:**
- Create: `src/capture/types.ts`, `src/capture/button.ts`, `src/capture/button.test.ts`

**Interfaces:**
- Produces:
  ```ts
  // types.ts
  export interface CaptureLink { t: string; h: string }
  export interface CaptureCell { t: string; l: CaptureLink[]; i: number }
  export interface CaptureTable { leafRows: number; rows: CaptureCell[][] }
  export interface CapturePages { param: string | null; total: number; read: number; failed: number[] }
  export interface PageCapture { url: string; title: string; headings: string[]; bodyText: string; tables: CaptureTable[]; pages: CapturePages }
  export const BUTTON_VERSION = 2;
  export const MSG = { ready: "bindered:ready", page: "bindered:page", read: "bindered:read", set: "bindered:set", error: "bindered:error" } as const;
  export interface PageMessage { type: typeof MSG.page; version: number; page: PageCapture }
  export interface ReadRequest { type: typeof MSG.read; id: string; url: string }
  export interface SetMessage { type: typeof MSG.set; id: string; page: PageCapture }
  export interface ErrorMessage { type: typeof MSG.error; id: string; message: string }
  // button.ts
  export const CAPTURE_PATH = "/admin/capture";
  export function buttonCode(appOrigin: string): string;   // plain ES5-style JavaScript, no imports
  export function buttonHref(appOrigin: string): string;   // "javascript:" + encodeURIComponent(buttonCode)
  ```
- Behaviour of the code `buttonCode` returns (port the spike's `BOOKMARKLET_SOURCE`, then change it):
  - On click: `window.open(appOrigin + CAPTURE_PATH, "bindered_capture")` first (inside the click), alert if blocked.
  - `capture(doc, url)`: up to **6** tables with the most leaf rows (a leaf row has ≥2 cells and contains no table), each cell as `{t, l, i}` using the spike's node-walking `text()`; `title`; first 6 `h1–h4`; `bodyText` capped at **20,000** characters; page links outside the largest table; the page parameter and total read from those links; no `html` field.
  - Follows the largest table's page links (pause **350 ms**, cap **60** pages), joining rows in page order into `tables[0]`, recording `pages`.
  - On `MSG.ready` from `appOrigin`: sends `{type: MSG.page, version: BUTTON_VERSION, page}` to the opened window, once the current page is fully read.
  - Keeps listening. On `MSG.read` from `appOrigin`: if `new URL(url, location.href).origin !== location.origin` reply `MSG.error` "That address isn't on this site."; else fetch it with credentials, parse with `DOMParser`, run the same `capture` and page-following against that address, reply `MSG.set` with the request's `id`; on failure reply `MSG.error` with the message.
  - Shows a fixed corner note ("Bindered: reading page 3 of 4…") while reading; removes it when idle.

- [ ] **Step 1: Write failing tests** (jsdom; stub `window.open` to return `{ postMessage }`, stub `fetch`; evaluate with `window.eval(buttonCode(APP))`; `const APP = "http://localhost:8080"`):
  - opens `APP + "/admin/capture"` and, after a ready message from `APP`, posts one `MSG.page` with `version === BUTTON_VERSION`;
  - follows `?PageIndex=2` and joins rows in order; `pages` equals `{param:"PageIndex", total:2, read:2, failed:[]}`;
  - a failed page fetch yields `failed: [2]` and `read: 1`;
  - ignores `MSG.ready` and `MSG.read` whose `origin` is not `APP`;
  - a `MSG.read` for `https://elsewhere.example/x` gets `MSG.error`; a same-origin `MSG.read` gets `MSG.set` carrying the same `id` and the fetched page's rows;
  - the posted page has no `html` property and `bodyText.length <= 20000`;
  - `decodeURIComponent(buttonHref(APP).slice("javascript:".length)) === buttonCode(APP)`.
- [ ] **Step 2: Run** — FAIL (module missing).
- [ ] **Step 3: Implement `types.ts` and `button.ts`.**
- [ ] **Step 4: Run** — `npx vitest run src/capture/button.test.ts` → PASS, no stderr noise.
- [ ] **Step 5: Commit** — `feat(capture): bookmark button that reads a page and answers read requests`

---

### Task 3: Reading a page

**Files:**
- Create: `src/capture/reader.ts`, `src/capture/reader.test.ts`, `src/capture/fixtures.ts`

**Interfaces:**
- Consumes: `PageCapture` and friends from Task 2; `Sport` from `@/lib/sports`.
- Produces:
  ```ts
  export type PageKind = "checklist" | "product" | "unknown";
  export function classifyPage(page: PageCapture): PageKind;
  export interface CapturedCard { card_number: string; player_name: string; team: string | null; notes: string | null; variation: boolean }
  export interface CapturedChecklist { setName: string; sport: Sport | null; sourceRef: string | null; expectedTotal: number | null; cards: CapturedCard[]; pages: CapturePages }
  export function readChecklist(page: PageCapture): CapturedChecklist;
  export interface CaptureStatus { listed: number; variations: number; expected: number | null; short: number; failedPages: number[]; complete: boolean; canSave: boolean }
  export function captureStatus(checklist: CapturedChecklist): CaptureStatus;
  export function cardsToSave(checklist: CapturedChecklist, includeVariations: boolean): { cards: CapturedCard[]; leftOut: number };
  export type EntryGroup = "insert" | "insert_parallel" | "base_parallel" | "auto_relic" | "promo";
  export interface ProductEntry { name: string; description: string; url: string; sourceRef: string | null; group: EntryGroup; parent: string | null }
  export interface CapturedProduct { productName: string; sport: Sport | null; base: { name: string; url: string; sourceRef: string | null }; entries: ProductEntry[] }
  export function readProduct(page: PageCapture): CapturedProduct;
  export const AUTO_RELIC_WORDS: readonly string[];
  ```
- Rules (port `readRow`, `readNotes`, the title and total patterns from the spike's `readChecklist`; drop `guessCards`):
  - `classifyPage`: `checklist` when `tables[0]` has a row with a link whose address contains `/ViewCard.`; `product` when any table's rows link to `/Checklist.`; else `unknown`.
  - `readChecklist`: rows by link kind (`/ViewCard.` number, `/Person.` names joined " / ", `/Team.` teams joined " / "); no person link → the subject cell's text is the name; notes and `variation` as the spike's `readNotes`; `setName` and `sport` from title `^(.*?)\s+(Baseball|Basketball|Football|Hockey|Soccer|Golf)\b`; `sourceRef` from `/sid/(\d+)` in `url`; `expectedTotal` from `Total Cards:\s*([\d,]+)` in `bodyText`.
  - `captureStatus`: `listed` = non-variation cards; `short` = `max(0, expected - listed)` (0 when `expected` is null); `complete` = `expected !== null && listed === expected && failedPages.length === 0`; `canSave` = `listed > 0 && short === 0 && failedPages.length === 0`.
  - `cardsToSave`: without variations → non-variation cards, `leftOut: 0`. With → all cards except a variation whose `card_number` + `player_name` (trimmed, case-insensitive) equals an earlier card's; `leftOut` counts those.
  - `readProduct`: `productName` and `sport` from title (same pattern); `base` = `{ name: productName, url: page.url with "/Inserts." replaced by "/Checklist.", sourceRef from url }`. Each table whose rows link to `/Checklist.` is a section; its label comes from `bodyText` markers `(\w+) Sets \((\d+)\)` matched to the table by row count (`Insert`, `Parallel`, `Promo`; unmatched → `Insert`). Entry: `name` = link text, `description` = cell text after the name, `url` absolute against `page.url`, `sourceRef` from the link.
  - Groups: Parallel section → `base_parallel`; Promo section → `promo`; in the Insert section, name matching `AUTO_RELIC_WORDS` (whole word, case-insensitive: autograph, autographs, auto, autos, signature, signatures, signed, relic, relics, patch, patches, memorabilia, material, stitches, jersey, bat, booklet, cut, medallion, coin, redemption, redemptions) → `auto_relic`; otherwise if another Insert-section entry's name + " " prefixes it → `insert_parallel` with `parent` = the longest such name; otherwise `insert`.

- [ ] **Step 1: Build `fixtures.ts`** — exported helpers that build `PageCapture`s shaped like the real pages (spacer cells, image cells, link kinds, page links, `Total Cards:` text, the three section markers) with invented content and `https://source.example` addresses. Look at `supabase/.temp/captures/*.json` for shape only.
- [ ] **Step 2: Write failing tests**
  - `classifyPage`: checklist, product, and a page with no usable table → `unknown` (Review Focus 1).
  - `readChecklist`: a rookie flag, two flags ("SP, VAR"), a variation with description on a new line ("VAR: Traded variation"), an older capture with the flag glued on ("VARVAR: Traded variation"), a team card with no person, two people on one card; set name, sport, source number and expected total.
  - `captureStatus`: 350 listed + 2 variations vs expected 350 → `complete`, `canSave`; 348 listed → `short: 2`, `canSave: false`; a failed page → `canSave: false`; expected null → `complete: false`, `canSave: true` (Review Focus 2).
  - `cardsToSave`: variations dropped by default; with variations, one sharing number and player is left out and counted, one with its own number is kept.
  - `readProduct`: sections labelled by count; an insert with two colour parallels (`insert_parallel`, `parent` set); "… Autographs" and "… Relics" and "Major League Material" → `auto_relic`; base parallels and promos grouped; `base.url` ends `/Checklist.x/sid/…`; an entry's `sourceRef` read from its address.
- [ ] **Step 3: Run** — FAIL.
- [ ] **Step 4: Implement `reader.ts`.**
- [ ] **Step 5: Run** — PASS.
- [ ] **Step 6: Commit** — `feat(capture): read checklists and product lists from captured pages`

---

### Task 4: Working out a set's details

**Files:**
- Create: `src/capture/set-details.ts`, `src/capture/set-details.test.ts`

**Interfaces:**
- Consumes: `Sport`; `ProductEntry` from Task 3.
- Produces:
  ```ts
  export interface SetDetails { name: string; year: number; sport: Sport; brand: string; product_line: string; set_type: "base" | "insert"; insert_set_name: string | null }
  export function detailsFromSetName(setName: string, sport: Sport | null, brands: string[]): SetDetails;
  export function detailsForBase(productName: string, sport: Sport | null, brands: string[]): SetDetails;
  export function detailsForEntry(productName: string, sport: Sport | null, entry: ProductEntry, brands: string[]): SetDetails;
  ```
- Rules: year = leading four digits (a "2025-26" season → 2025; none → current year); the rest of the product name after the year: brand = the longest entry of `brands` it starts with at a word boundary (case-insensitive, returned in the list's casing), product line = what follows; no brand match → `brand: ""` and the whole rest as product line; sport null → `"baseball"`. `detailsFromSetName`: text before the first `" - "` is the product, text after is the insert (type `insert`, `insert_set_name` = it); no `" - "` → base. `detailsForEntry`: name `"<productName> - <entry.name>"`, type `insert`, `insert_set_name` = `entry.parent ?? entry.name`.

- [ ] **Step 1: Write failing tests** — `"2026 Topps Update"` with brands `["Topps", "Topps Chrome", "Bowman"]` → year 2026, brand `Topps`, product line `Update`; `"2025 Topps Chrome Update"` → brand `Topps Chrome`, product line `Update`; `"2025-26 Upper Deck Series 1"` with `["Upper Deck"]` → year 2025; unknown brand → `brand: ""`; `"2026 Topps Update - Stars of MLB"` → insert named exactly that with insert name `Stars of MLB`; an `insert_parallel` entry "Stars of MLB Gold" with parent "Stars of MLB" → name `"2026 Topps Update - Stars of MLB Gold"`, insert name `Stars of MLB`; sport null → baseball; golf passes through.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** — `feat(capture): derive set details from captured names`

---

### Task 5: Saving and looking up

**Files:**
- Create: `src/data/library-capture.ts`, `src/data/library-capture.test.ts`
- Modify: `src/test/supabase-mock.ts` (add an `rpc(name, args)` that records `{ table: name, op: "rpc", args: [args] }` and resolves like a table query)

**Interfaces:**
- Consumes: `SetDetails` (Task 4), `CapturedCard` (Task 3).
- Produces:
  ```ts
  export interface LibraryRef { id: string; name: string; source_ref: string | null }
  export function listBrands(): Promise<string[]>;                                            // names from `brands`, [] on error
  export function findSetsBySourceRefs(refs: string[]): Promise<Map<string, LibraryRef>>;      // keyed by source_ref; empty input → no query
  export function findSetByDetails(details: SetDetails): Promise<LibraryRef | null>;           // the uniqueness rule; insert_set_name null matches null or ""
  export function countCardsInSet(setId: string): Promise<number | null>;                      // head count, null on error
  export interface ImportResult { setId: string; created: boolean; added: number; skipped: number }
  export function importCapturedSet(input: { details: SetDetails; sourceRef: string | null; sourceUrl: string; cards: CapturedCard[]; addToMySets: boolean }): Promise<{ data: ImportResult | null; error: { message: string } | null }>;
  ```
  `importCapturedSet` calls `supabase.rpc("import_library_set", { p_set: {...details, source_ref, source_url}, p_cards: cards.map(({card_number, player_name, team, notes}) => …), p_add_to_my_sets })` and maps the JSON result.

- [ ] **Step 1: Write failing tests** — `importCapturedSet` issues one `rpc` to `import_library_set` whose `p_cards` carry only the four card fields and whose `p_set` carries `source_ref`/`source_url`; maps `{set_id, created, added, skipped}`; returns the error message on failure; `findSetsBySourceRefs([])` issues no query; `findSetsBySourceRefs(["1","2"])` uses `.in("source_ref", ["1","2"])` and keys the map by `source_ref`.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** — `feat(capture): data layer for looking up and importing captured sets`

---

### Task 6: The capture screen's frame and the button panel

**Files:**
- Create: `src/capture/useCaptureChannel.ts`, `src/capture/useCaptureChannel.test.tsx`, `src/pages/AdminCapture.tsx`, `src/pages/AdminCapture.test.tsx`, `src/components/admin/CaptureButtonPanel.tsx`
- Modify: `src/App.tsx` (route `/admin/capture`, `ProtectedRoute adminOnly`, inside `AppShell`), `src/components/admin/SetLibraryTab.tsx` (render the panel above the table)

**Interfaces:**
- Consumes: Task 2 messages, Task 3 `classifyPage`.
- Produces:
  ```ts
  export type ChannelStatus = "no-opener" | "waiting" | "received" | "outdated";
  export function useCaptureChannel(): {
    status: ChannelStatus; page: PageCapture | null; sourceOpen: boolean;
    requestSet(url: string): Promise<PageCapture>;   // rejects with Error(message) on MSG.error, when the opener is closed, or after 120 s
  };
  export function CaptureButtonPanel(): JSX.Element;   // draggable "Capture set" link (href set by ref to buttonHref(window.location.origin)) + three lines of instruction
  ```
  `useCaptureChannel`: posts `{type: MSG.ready}` to `window.opener` every 400 ms until a page arrives (stop after 5 minutes); accepts messages only when `event.source === window.opener`; a `MSG.page` with `version < BUTTON_VERSION` → `outdated` and the page is not kept; `sourceOpen` tracks `!window.opener.closed`, polled each second.
  `AdminCapture` renders by state: `no-opener` → how to use the button plus `CaptureButtonPanel`; `waiting` → "Reading the page you clicked on…"; `outdated` → "Your Capture set button is out of date." with `CaptureButtonPanel`; `received` → by `classifyPage`: `unknown` → "This doesn't look like a checklist or a product's list of sets."; `checklist` → `<CaptureSetView>` (Task 7; until then a placeholder with the set name and count line text); `product` → `<CaptureProductView>` (Task 8; placeholder with the product name and entry count).

- [ ] **Step 1: Write failing tests**
  - hook: with a fake `window.opener` (object with `postMessage`, `closed: false`), a `MSG.page` whose `source` is the opener is received; one whose `source` is another object is ignored (Review Focus 5); `version: 1` → `outdated`, `page` null (Review Focus 4); `requestSet` posts `MSG.read` with an id and resolves on the matching `MSG.set`, rejects on `MSG.error`, rejects when `opener.closed` becomes true.
  - page: `unknown` capture shows the "doesn't look like" message and no save button (Review Focus 1); `outdated` shows the banner and a "Capture set" link; `no-opener` shows the panel.
  - panel: the link's `href` starts with `javascript:`.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement hook, page, panel; add the route and the panel in `SetLibraryTab`.**
- [ ] **Step 4: Run** — `npm test` PASS; `npm run build` passes.
- [ ] **Step 5: Commit** — `feat(capture): admin capture screen frame and the button to install`

---

### Task 7: Adding one set

**Files:**
- Create: `src/components/capture/CaptureSetView.tsx`, `src/components/capture/CaptureSetView.test.tsx`, `src/components/capture/CaptureCountLine.tsx`, `src/components/capture/CapturedCardsTable.tsx`
- Modify: `src/pages/AdminCapture.tsx` (use it)

**Interfaces:**
- Consumes: `readChecklist`, `captureStatus`, `cardsToSave` (Task 3); `detailsFromSetName` (Task 4); `listBrands`, `findSetsBySourceRefs`, `findSetByDetails`, `countCardsInSet`, `importCapturedSet` (Task 5); `SetDetailsFields` and `setFormSchema` (existing); `useMySets().reload`.
- Produces:
  ```ts
  export function CaptureSetView({ page }: { page: PageCapture }): JSX.Element;
  export function CaptureCountLine({ status, pages }: { status: CaptureStatus; pages: CapturePages }): JSX.Element;
  export function CapturedCardsTable({ cards }: { cards: CapturedCard[] }): JSX.Element;   // #, Player, Team, Notes; first 500 rows
  ```
  Behaviour: details form (react-hook-form with `setFormSchema`, defaults from `detailsFromSetName` once brands load; `cover_image_url` and `notes` hidden or left empty); count line text `"350 of 350 cards plus 2 variations · read 4 of 4 pages · complete"` (omit the "of N" when expected is null and add "couldn't check the total"); a shortfall reads `"The page says this set has 350 cards, so 2 are missing from this capture."` and failed pages `"Couldn't read page 3."`, both `role="alert"`; **Include variations** switch (default off; when on and `leftOut > 0`: "N variations share a number with their base card and were left out"); **Also add to my sets** switch (default from `localStorage["bindered.captureAddToMine"]`, saved on change, try/catch); **Add to library** disabled unless `status.canSave` and the form is valid; on success toast "Added <name> · N cards", `reload()` when added to my sets, then show **Open in library** (`/library/:id`). Existing set (by source number, else by details): "Already in the library · N cards there · this capture would add up to M" with **Add missing cards** (same save call) and **Open in library**; no details form.

- [ ] **Step 1: Write failing tests** (mock the data module, `useMySets`, sonner; render with a fixture page):
  - complete capture: count line text; **Add to library** enabled; clicking it calls `importCapturedSet` with non-variation cards, `sourceRef`, derived details and `addToMySets: false`;
  - **Include variations** on → cards include the variation with its own number; the shared-number one is reported as left out;
  - short capture: alert text, button disabled (Review Focus 2);
  - unknown brand: brand field empty and saving blocked with "Brand is required";
  - existing set: shows "Already in the library" and **Add missing cards**, no brand field;
  - a card whose player text is `<img src=x onerror=alert(1)>` renders as visible text and adds no `img` element (Review Focus 5).
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS; `npm run build`.
- [ ] **Step 5: Commit** — `feat(capture): add one captured set to the library`

---

### Task 8: Adding a product's sets

**Files:**
- Create: `src/capture/queue.ts`, `src/capture/queue.test.ts`, `src/components/capture/CaptureProductView.tsx`, `src/components/capture/CaptureProductView.test.tsx`
- Modify: `src/pages/AdminCapture.tsx` (use it, passing `requestSet` and `sourceOpen`)

**Interfaces:**
- Consumes: `readProduct`, `readChecklist`, `captureStatus`, `cardsToSave`, `EntryGroup` (Task 3); `detailsForBase`, `detailsForEntry` (Task 4); data functions (Task 5); `useCaptureChannel` values (Task 6).
- Produces:
  ```ts
  // queue.ts — no React
  export type QueueState = "waiting" | "reading" | "saved" | "failed" | "skipped";
  export interface QueueItem { key: string; label: string; url: string; details: SetDetails; sourceRef: string | null; state: QueueState; message: string | null }
  export interface QueueDeps {
    requestSet(url: string): Promise<PageCapture>;
    save(input: Parameters<typeof importCapturedSet>[0]): ReturnType<typeof importCapturedSet>;
    isSourceOpen(): boolean;
    pause(ms: number): Promise<void>;
  }
  export async function runQueue(items: QueueItem[], opts: { includeVariations: boolean; addToMySets: boolean }, deps: QueueDeps, onChange: (items: QueueItem[]) => void): Promise<"finished" | "paused">;
  // CaptureProductView
  export function CaptureProductView(props: { page: PageCapture; requestSet(url: string): Promise<PageCapture>; sourceOpen: boolean }): JSX.Element;
  ```
  `runQueue`: for each `waiting` item in order: if `!isSourceOpen()` return `"paused"` leaving it `waiting`; mark `reading`; `requestSet`; read with `readChecklist`; if `!captureStatus(...).canSave` → `failed` with the shortfall or failed-page text; else `save` with `cardsToSave(...)`; `created === false && added === 0` → `skipped` "Already in the library"; otherwise `saved` "N cards"; a thrown or returned error → `failed` with its message; then `pause(1000)`. Never throws.
  View: product name; base set row first (ticked by default unless already in the library); **Inserts** group ticked by default; **Insert parallels**, **Base parallels**, **Autographs and relics**, **Promos** each behind a labelled switch showing the count, hidden and unticked by default; rows show name and description; rows whose `sourceRef` is in `findSetsBySourceRefs` are marked "In library" and cannot be ticked; **Include variations** and **Also add to my sets** switches; **Add N sets** → `AlertDialog` "Add N sets to the library? Leave the other tab open while they're read." → queue list with each row's state and message; **Retry failed** resets failed rows to waiting and runs again; when paused: "The source tab was closed. Open the product's page there and click Capture set again." A brand that can't be derived for the product → a single brand picker above the list (existing `ComboboxWithCreate` or a plain `Select` of `listBrands()`), required before **Add N sets**.

- [ ] **Step 1: Write failing tests**
  - `queue.test.ts`: saves in order with a pause between; a short set is `failed` and `save` is not called for it; a rejected `requestSet` marks `failed` and the run continues; `created: false, added: 0` → `skipped`; `isSourceOpen()` false before the second item → returns `"paused"`, first `saved`, rest `waiting` (Review Focus 3).
  - view: inserts ticked, parallels and autograph rows absent until their switch is turned on; an "In library" row has a disabled checkbox; confirming calls `requestSet` once per ticked set with the entry's address; paused message appears when `sourceOpen` is false mid-run.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement `queue.ts`, then the view.**
- [ ] **Step 4: Run** — PASS; `npm run build`.
- [ ] **Step 5: Commit** — `feat(capture): add a product's sets through a queue`

---

### Task 9: Notes in the checklist

**Files:**
- Modify: `src/components/checklist/ChecklistRow.tsx`, `src/components/checklist/ChecklistRow.test.tsx`

**Interfaces:**
- Consumes: `item.notes` (now on `library_checklist_items`, so already on `ChecklistItem`).

- [ ] **Step 1: Write failing test** — a card row whose item has `notes: "RC"` shows "RC" in the player cell; `notes: null` adds nothing; the parallel variant is unchanged.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement** — after the player name (and before the team) render `<span className="ml-1.5 text-xs text-muted-foreground">{item.notes}</span>` when present; keep it out of the inline-edit field. Update the test fixtures' item factory to include `notes: null`.
- [ ] **Step 4: Run** — `npm test` PASS.
- [ ] **Step 5: Commit** — `feat: show a card's notes in the checklist`

---

### Task 10: Verification and hand-off

**Files:**
- Modify: `CLAUDE.md` (structure: `src/capture/`, `components/capture/`, `pages/AdminCapture`, `data/library-capture`; key pattern: sets are added by the browser button, never fetched server-side)
- Create: `supabase/CAPTURE_PUSH.md`

- [ ] **Step 1: Forbidden-content check** — grep `src`, `supabase/migrations` and `CLAUDE.md` (case-insensitive) for the source's name and domain; the controller supplies the terms, which are deliberately not written in this plan. Expect no results. Then `grep -rn "dangerouslySetInnerHTML\|innerHTML" src/capture src/components/capture src/pages/AdminCapture.tsx` → only inside the button's string and tests.
- [ ] **Step 2: Full verification** — `npm test && npm run lint && npm run build`; lint shows only the five accepted `UsersTab.tsx` errors.
- [ ] **Step 3: Write `supabase/CAPTURE_PUSH.md`** — run `supabase migration list` (expect only `20261116000000` pending), then `supabase db push`; verify with `SELECT proname FROM pg_proc WHERE proname = 'import_library_set';` (one row) and `SELECT column_name FROM information_schema.columns WHERE table_name = 'library_sets' AND column_name IN ('source_ref','source_url','imported_at');` (three rows); then regenerate types with `supabase gen types typescript --linked > src/integrations/supabase/types.ts` and confirm `git diff --stat` shows no change beyond formatting.
- [ ] **Step 4: Write the manual test for Ben in the final report** — after the push: Admin → Set library → drag **Capture set**; on a set's checklist page click it, check the count line reads complete, **Add to library**, open it in the Library and see notes on rookie cards; on that product's list of sets click it, turn on nothing, add the ticked inserts, watch the queue; close the source tab mid-queue once and confirm it pauses and resumes.
- [ ] **Step 5: Update `CLAUDE.md`; commit** — `chore: document browser capture and its push runbook`
