# App Redesign (v1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the app's frame around a sets-left / checklist-right workspace with one checklist component for all set types, a dashboard overview, a single Find-a-card search, and a hard UI line between the shared library and the user's collection.

**Architecture:** Pure logic (sorting, filtering, grouping, search, dashboard math) moves into `src/lib/*` modules with unit tests. All Supabase writes go through small functions in `src/data/*` so every write target is auditable. A `MySetsProvider` context loads the user's sets, lightweight card rows, and status map once; the left pane, overview, Find-a-card, and dashboard all read from it. One `Checklist` component renders base, insert, multi-year, and rainbow sets, plus a read-only mode for the Library.

**Tech Stack:** Vite 5 / React 18 / TypeScript, shadcn/ui + Radix + Tailwind, Supabase JS v2, react-router-dom v6, dnd-kit, sonner. New dev deps: vitest, jsdom, @testing-library/react, @testing-library/jest-dom, @testing-library/user-event.

**Spec:** `docs/superpowers/specs/2026-11-07-app-redesign-design.md`

**Branch:** create `feature/app-redesign` from `main` before Task 1. The spec and this plan are the first commit.

## Global Constraints

- Status labels everywhere: `Need` / `Pending` / `Have`. DB enum values stay `need` / `pending` / `owned`.
- Set-type labels: `Base`, `Insert`, `Multi-year`, `Rainbow`, defined once in `src/lib/set-types.ts`.
- No keyboard-shortcut fast paths. No `KeyboardSensor` for drag. Keyboard behavior that comes free with native controls is fine.
- Every control that writes `library_sets`, `library_checklist_items`, `brands`, `product_lines`, `insert_sets`, or `set-covers` storage renders only when `useAuth().isAdmin` is true.
- Non-admin writes go only to `user_sets`, `user_card_status`, `user_collections`, `user_collection_sets`, via `src/data/*`.
- All destructive actions use `AlertDialog`. No `window.confirm`.
- Desktop layout only; nothing may break at 1024px wide.
- Existing patterns: direct Supabase calls, `useEffect` loading, `toast` from sonner, `cn()` from `@/lib/utils`, `@/` path alias.
- Tests colocated as `*.test.ts(x)` next to source. Run with `npm test`.
- Commit after every task with a conventional-commit message.

## Review Focus

1. **A set with zero cards.** Checklist shows an empty state (admins: "Import cards" button; users: "No cards yet"); overview counts it as open and excludes it from "closest to completion". Test in Task 11 and Task 10.
2. **Marking the last visible card under the Need filter.** The list must show "Nothing left to find in this view" rather than an empty table. Test in Task 10.
3. **Find-a-card landing on a row hidden by the current filter.** Filter switches to `All`, row scrolls into view and is highlighted. Test in Task 12.
4. **A non-admin never sees a library-write control.** Render the checklist, set list row menu, set header, and library detail with `isAdmin: false` and assert the admin controls are absent. Tests in Tasks 9, 10, 13.
5. **Deep link `/sets/:id` for a set that is not in the user's sets.** Right pane shows "This set isn't in your collection" with an "Add to my sets" button if the library set exists, otherwise redirects to `/`. Test in Task 8.

---

### Task 1: Test harness and repo hygiene

**Files:**
- Modify: `package.json`, `vite.config.ts`, `.gitignore`
- Create: `src/test/setup.ts`, `src/test/supabase-mock.ts`, `src/lib/utils.test.ts`

**Interfaces:**
- Produces: `npm test` (vitest run), `npm run test:watch`; `mockSupabase()` helper in `src/test/supabase-mock.ts` returning `{ from: vi.fn() }` chainable builder with `.select/.eq/.in/.insert/.upsert/.update/.delete/.order/.range/.single` each returning the builder and resolving to `{ data, error }` set via `mockSupabase.resolveWith(data)`.

- [ ] **Step 1: Install dev dependencies**

```bash
npm i -D vitest jsdom @testing-library/react @testing-library/jest-dom @testing-library/user-event
```

- [ ] **Step 2: Add scripts and vitest config**

In `package.json` scripts add `"test": "vitest run"` and `"test:watch": "vitest"`. In `vite.config.ts` add a `/// <reference types="vitest" />` directive and `test: { environment: "jsdom", globals: true, setupFiles: "./src/test/setup.ts" }`. `src/test/setup.ts` imports `@testing-library/jest-dom/vitest`.

- [ ] **Step 3: Write the Supabase mock helper**

`src/test/supabase-mock.ts` exports `createSupabaseMock()` returning `{ client, resolveWith(result: { data?: unknown; error?: unknown }), calls: Array<{ table: string; op: string; args: unknown[] }> }`. Every builder method records `{table, op, args}` and returns the builder; the builder is thenable and resolves to the last `resolveWith` value (default `{ data: null, error: null }`). Tests use `vi.mock("@/integrations/supabase/client", () => ({ supabase: mock.client }))`.

- [ ] **Step 4: Write a smoke test**

`src/lib/utils.test.ts`: `test("cn merges tailwind classes", () => expect(cn("p-2", "p-4")).toBe("p-4"))`.

- [ ] **Step 5: Run tests**

Run: `npm test`
Expected: 1 passed.

- [ ] **Step 6: Ignore local tooling folders**

Append `.superpowers/` and `supabase/.temp/` to `.gitignore`.

- [ ] **Step 7: Commit**

```bash
git add package.json package-lock.json vite.config.ts .gitignore src/test docs/superpowers/specs/2026-11-07-app-redesign-design.md docs/superpowers/plans/2026-11-07-app-redesign.md
git commit -m "chore: add vitest harness and redesign spec/plan"
```

---

### Task 2: Shared vocabulary modules

**Files:**
- Create: `src/lib/status.ts`, `src/lib/status.test.ts`, `src/lib/set-types.ts`, `src/lib/set-types.test.ts`
- Modify: `src/components/sets/SetDetailContent.tsx`, `src/pages/SetsIndex.tsx`, `src/components/sets/SetCard.tsx`, `src/pages/BrowseLibrary.tsx`, `src/components/checklist/ChecklistToolbar.tsx` (replace local label maps and the `StatusFilter` type with imports)

**Interfaces:**
- Produces:
  ```ts
  // src/lib/status.ts
  export type CardStatus = "need" | "pending" | "owned";
  export type StatusFilter = CardStatus | "all";
  export const CARD_STATUSES: readonly CardStatus[]; // need, pending, owned
  export const STATUS_FILTERS: readonly StatusFilter[]; // need, pending, owned, all
  export const STATUS_LABELS: Record<CardStatus, string>; // Need, Pending, Have
  export const STATUS_FILTER_LABELS: Record<StatusFilter, string>; // ...+ All
  export const STATUS_CLASSES: Record<CardStatus, { active: string; idle: string }>; // tailwind
  export function statusLabel(s: CardStatus): string;
  // src/lib/set-types.ts
  export type SetType = Database["public"]["Enums"]["set_type"];
  export const SET_TYPE_LABELS: Record<SetType, string>;
  export function isMultiYear(t: SetType): boolean;
  export function isRainbow(t: SetType): boolean;
  export function isStandaloneType(t: SetType): boolean; // multi_year_insert || rainbow
  ```

- [ ] **Step 1: Write failing tests**

`status.test.ts`: `STATUS_LABELS.owned === "Have"`, `STATUS_FILTER_LABELS.all === "All"`, `STATUS_FILTERS` order is `["need","pending","owned","all"]`.
`set-types.test.ts`: `SET_TYPE_LABELS.multi_year_insert === "Multi-year"`, `isStandaloneType("rainbow") === true`, `isStandaloneType("insert") === false`.

- [ ] **Step 2: Run to verify failure** — `npm test` → FAIL (module not found).

- [ ] **Step 3: Implement both modules.** `STATUS_CLASSES.owned.active` uses the existing accent (`bg-accent text-accent-foreground border-accent`); pending active `bg-amber-100 text-amber-900 border-amber-300`; need active `bg-muted text-foreground border-border`; idle for all `bg-background text-muted-foreground border-border hover:bg-muted`.

- [ ] **Step 4: Replace the four `SET_TYPE_LABELS` copies and the local `StatusFilter` type with imports.** Grep: `grep -rn "SET_TYPE_LABELS\|StatusFilter" src`. Every user-facing "Owned" string in toasts/tooltips becomes `statusLabel(status)`.

- [ ] **Step 5: Run tests, lint, build** — `npm test && npm run lint && npm run build` → all pass.

- [ ] **Step 6: Commit** — `git commit -am "refactor: single source for status and set-type vocabulary"`

---

### Task 3: Pure checklist logic

**Files:**
- Create: `src/lib/checklist.ts`, `src/lib/checklist.test.ts`
- Modify: `src/components/sets/SetDetailContent.tsx` (use the new functions; behavior unchanged)

**Interfaces:**
- Produces:
  ```ts
  export type ChecklistItem = Tables<"library_checklist_items"> & { status: CardStatus };
  export interface ChecklistStats { total: number; owned: number; pending: number; need: number; percentage: number }
  export interface ParallelGroup { parallel: string | null; items: ChecklistItem[] }
  export interface YearGroup { year: number | null; stats: ChecklistStats; groups: ParallelGroup[] }
  export function compareCardNumbers(a: string, b: string): number;
  export function mergeUserStatus(items: Tables<"library_checklist_items">[], statuses: Array<{ library_checklist_item_id: string; status: CardStatus; serial_owned: string | null }>): ChecklistItem[];
  export function sortChecklistItems(items: ChecklistItem[], setType: SetType): ChecklistItem[];
  export function filterChecklistItems(items: ChecklistItem[], opts: { search: string; status: StatusFilter }): ChecklistItem[];
  export function computeStats(items: ChecklistItem[]): ChecklistStats;
  export function groupByYear(filtered: ChecklistItem[], all: ChecklistItem[]): YearGroup[];
  ```
  `mergeUserStatus` ignores the library row's legacy `status`/`serial_owned`; items without a user row get `status: "need"`, `serial_owned: null`. `filterChecklistItems`: non-empty search matches card_number, player_name, team, parallel (case-insensitive) and ignores status; empty search applies status unless `all`. `groupByYear`: years ascending, `null` year last; within a year, items with `parallel === null` first as one group, then one group per distinct parallel in order of first appearance; `stats` computed from `all` items of that year. Rainbow sort: existing `display_order` then print-run rules from `SetDetailContent`.

- [ ] **Step 1: Write failing tests** covering: `compareCardNumbers("BCP-9","BCP-10") < 0`, `("1a","1b") < 0`, `("US-170","7") > 0` (prefix compare); `mergeUserStatus` default need and ignores legacy owned; `filterChecklistItems` search overrides status; `computeStats` percentage rounds (`{owned:1,total:3}` → 33); `groupByYear` orders years, null last, base before parallels, stats from `all`; rainbow sort places display_order items first then larger print runs first.

- [ ] **Step 2: Run to verify failure.**

- [ ] **Step 3: Implement `src/lib/checklist.ts`** by moving `compareCardNumbers`, the rainbow comparator, the status-merge block, and the filter/sort/group memos out of `SetDetailContent.tsx`.

- [ ] **Step 4: Wire `SetDetailContent` to the new functions**; delete the unused `queries` array and both `console.log` lines while there.

- [ ] **Step 5: Run `npm test && npm run build`** → pass. Open the app, open a multi-year set and a rainbow, confirm ordering and grouping are unchanged.

- [ ] **Step 6: Commit** — `git commit -am "refactor: extract checklist sort/filter/group logic into lib"`

---

### Task 4: Database migrations and data moves

**Files:**
- Create: `supabase/migrations/20261107000000_storage_admin_write_policies.sql`, `supabase/migrations/20261107000001_redesign_data_moves.sql`
- Modify: `src/integrations/supabase/types.ts` (regenerated)

**Interfaces:**
- Produces: `set-covers` writes restricted to admins; `user_card_status (user_id, updated_at desc)` index; data moved per spec.

- [ ] **Step 1: Snapshot the live database before anything else**

```bash
supabase db dump --data-only -f supabase/.temp/pre-redesign-data.sql
supabase db dump -f supabase/.temp/pre-redesign-schema.sql
```
Expected: both files written. Inspect `pre-redesign-schema.sql` for the actual `card_status` enum values and whether `library_sets.parent_set_id` exists; note both for Step 3.

- [ ] **Step 2: Write the storage policy migration**

Drop the three permissive `set-covers` policies ("Allow uploads to set covers", "Allow updates to set covers", "Allow deletes from set covers") and recreate INSERT/UPDATE/DELETE policies on `storage.objects` for `bucket_id = 'set-covers'` with the same admin predicate used elsewhere: `EXISTS (SELECT 1 FROM public.user_profiles WHERE id = auth.uid() AND is_admin = true)`. Public SELECT policy stays.

- [ ] **Step 3: Write the data-moves migration**

In one file, in this order:
1. `CREATE INDEX IF NOT EXISTS idx_user_card_status_user_updated ON public.user_card_status(user_id, updated_at DESC);`
2. Notes: for each admin user (`user_profiles.is_admin`), `UPDATE user_sets us SET notes = ls.notes FROM library_sets ls WHERE us.library_set_id = ls.id AND us.user_id = <admin> AND ls.notes IS NOT NULL AND us.notes IS NULL;` then `UPDATE library_sets SET notes = NULL WHERE notes IS NOT NULL;`. Write it as a `DO $$ ... $$` block iterating admins.
3. Collections: `UPDATE user_collections SET user_id = (SELECT id FROM user_profiles WHERE is_admin ORDER BY created_at LIMIT 1) WHERE user_id IS NULL;`
4. Legacy status backfill, admin user only: insert into `user_card_status (user_id, library_checklist_item_id, status, serial_owned)` from `library_checklist_items` where `status <> 'need'` (or `'missing'` if the enum still has it; use what Step 1 showed) or `serial_owned IS NOT NULL`, `ON CONFLICT (user_id, library_checklist_item_id) DO NOTHING`. Map `missing` → `need` if present.

- [ ] **Step 4: Apply and verify**

```bash
supabase db push
```
Then in the SQL editor or `supabase db query`: `SELECT count(*) FROM library_sets WHERE notes IS NOT NULL` → 0; `SELECT count(*) FROM user_collections WHERE user_id IS NULL` → 0; `SELECT policyname FROM pg_policies WHERE tablename='objects' AND policyname ILIKE '%set covers%'` → four rows, three of them admin-gated.

- [ ] **Step 5: Regenerate types**

```bash
supabase gen types typescript --linked > src/integrations/supabase/types.ts
```
Run `npm run build`. Fix any compile errors from removed columns (expect `parent_set_id` references to vanish).

- [ ] **Step 6: Commit** — `git add supabase/migrations src/integrations/supabase/types.ts && git commit -m "feat(db): admin-only cover uploads, activity index, redesign data moves"`

---

### Task 5: Data layer for user writes

**Files:**
- Create: `src/data/card-status.ts`, `src/data/card-status.test.ts`, `src/data/user-sets.ts`, `src/data/user-sets.test.ts`
- Modify: `src/components/checklist/ChecklistItemRow.tsx`, `src/components/checklist/SerialNumberDialog.tsx`, `src/components/checklist/BulkStatusDialog.tsx`, `src/components/sets/SetDetailContent.tsx`, `src/components/checklist/AddCardDialog.tsx`, `src/components/checklist/EditChecklistItemDialog.tsx`, `src/components/checklist/AddParallelDialog.tsx`, `src/components/sets/NotesDialog.tsx`, `src/components/sets/SetFormDialog.tsx`, `src/pages/BrowseLibrary.tsx`

**Interfaces:**
- Produces:
  ```ts
  // src/data/card-status.ts
  export type WriteResult = { error: Error | null };
  export function setCardStatus(userId: string, itemId: string, status: CardStatus, serialOwned?: string | null): Promise<WriteResult>;
  export function setCardStatuses(userId: string, itemIds: string[], status: CardStatus): Promise<WriteResult>;
  export function setSerialOwned(userId: string, itemId: string, serial: string | null): Promise<WriteResult>;
  // src/data/user-sets.ts
  export function addSetToMySets(userId: string, librarySetId: string): Promise<WriteResult & { alreadyAdded: boolean }>;
  export function removeSetFromMySets(userId: string, librarySetId: string): Promise<WriteResult>;
  export function updateMySetNotes(userId: string, librarySetId: string, notes: string | null): Promise<WriteResult>;
  ```
  All status writes are `upsert` on `user_card_status` with `onConflict: "user_id,library_checklist_item_id"`. `removeSetFromMySets` deletes the user's `user_card_status` rows for items in that set (select item ids, then `.delete().in(...)`) and then the `user_sets` row. `addSetToMySets` maps Postgres error code `23505` to `alreadyAdded: true, error: null`.

- [ ] **Step 1: Write failing tests** with the mock: `setCardStatus` upserts to `user_card_status` with the conflict target; `setCardStatuses` sends one upsert with N rows; `addSetToMySets` returns `alreadyAdded` on `23505`; `removeSetFromMySets` deletes statuses before the set row (assert call order in `mock.calls`).

- [ ] **Step 2: Run to verify failure.**

- [ ] **Step 3: Implement both modules.**

- [ ] **Step 4: Reroute existing writers**
  - `ChecklistItemRow.setStatus`, `SetDetailContent.handleBulkStatusChange`, `BulkStatusDialog`, `SerialNumberDialog` → `setCardStatus` / `setCardStatuses` / `setSerialOwned`.
  - `AddCardDialog`, `EditChecklistItemDialog`, `AddParallelDialog`: remove the Status and Serial fields entirely (they are library-item editors now); stop writing `status` / `serial_owned` to `library_checklist_items`.
  - `NotesDialog`: take `userId` and `librarySetId`; read initial value from `user_sets.notes`; save via `updateMySetNotes`. `SetDetailContent` loads the `user_sets` row alongside the set.
  - `SetFormDialog`: on create, after inserting the library set, call `addSetToMySets(user.id, newId)`. On edit, scope the collection re-sync to the current user: delete `user_collection_sets` rows whose `user_collection_id` is in the user's collection ids only.
  - `BrowseLibrary.handleAddToCollection` → `addSetToMySets`.

- [ ] **Step 5: Run `npm test && npm run lint && npm run build`** → pass. In the app: mark a card Have, reload, still Have; add notes, reload, still there; create a set as admin, it appears in My Sets.

- [ ] **Step 6: Commit** — `git commit -am "feat: route all user writes through data layer; notes and new sets land in user tables"`

---

### Task 6: Lightweight collection context (`MySetsProvider`)

**Files:**
- Create: `src/lib/types.ts`, `src/contexts/MySetsContext.tsx`, `src/contexts/MySetsContext.test.tsx`

**Interfaces:**
- Produces:
  ```ts
  // src/lib/types.ts
  export interface SetStats { total: number; owned: number; pending: number; percentage: number }
  export interface MySet extends Tables<"library_sets"> { added_at: string; user_notes: string | null }
  export interface LiteItem { id: string; library_set_id: string; card_number: string; player_name: string; team: string | null; parallel: string | null; parallel_print_run: string | null; year: number | null }
  export interface UserStatus { status: CardStatus; serial_owned: string | null; updated_at: string }
  // src/contexts/MySetsContext.tsx
  export function MySetsProvider({ children }): JSX.Element;
  export function useMySets(): {
    sets: MySet[]; setsById: Map<string, MySet>;
    items: LiteItem[]; statusMap: Map<string, UserStatus>; statsMap: Map<string, SetStats>;
    collections: Tables<"user_collections">[]; joins: Array<{ library_set_id: string; user_collection_id: string }>;
    loading: boolean; reload(): Promise<void>;
    applyStatus(itemIds: string[], status: CardStatus, serialOwned?: string | null): void; // optimistic local update of statusMap + statsMap
  };
  ```
  Loading: `user_sets` joined to `library_sets` (as `SetsIndex.loadData` does today), all `LiteItem` columns for those sets in pages of 1000, all `user_card_status` rows for the user, `user_collections`, `user_collection_sets` for the user's collections. `statsMap` is derived in a `useMemo` from `items` + `statusMap`. `percentage = total ? Math.round(owned/total*100) : 0`.

- [ ] **Step 1: Write failing tests** (mock supabase; render a probe component inside the provider): `statsMap` for a set with 3 items, one `owned`, one `pending` → `{total:3, owned:1, pending:1, percentage:33}`; `applyStatus(["i1"],"owned")` updates `statusMap.get("i1").status` and bumps `statsMap` without a network call.

- [ ] **Step 2: Run to verify failure.**

- [ ] **Step 3: Implement the provider.** Mount it inside `AuthProvider` in `App.tsx` around the `Routes` (it no-ops when there is no user).

- [ ] **Step 4: Run `npm test`** → pass.

- [ ] **Step 5: Commit** — `git commit -am "feat: MySetsProvider loads sets, lite items, and status map once"`

---

### Task 7: App shell (header navigation)

**Files:**
- Create: `src/components/layout/AppShell.tsx`, `src/components/layout/AppShell.test.tsx`
- Modify: `src/App.tsx`
- Delete: `src/components/layout/DashboardLayout.tsx`

**Interfaces:**
- Consumes: `useAuth()`.
- Produces: `AppShell({ children })` with a `headerSlot?: ReactNode` prop reserved for Find-a-card (Task 12). Header: logo image (existing asset, 32px tall), nav `NavLink`s **My Sets** (`/`, also active for `/sets/*`), **Library** (`/library`), **Admin** (`/admin`, admins only); right side: `profile.email`, Sign out button. Trial banner logic moves over verbatim from `DashboardLayout`. Body is `<main className="flex-1 min-h-0 overflow-hidden">` so pages manage their own scroll. The old 106px image header and mascot are removed from the shell.

- [ ] **Step 1: Write failing tests**: renders "My Sets" and "Library" links; renders "Admin" only when `isAdmin` (mock `useAuth`); shows trial banner text when `subscription_status === "trial"` and 3 days remain.

- [ ] **Step 2: Run to verify failure.**

- [ ] **Step 3: Implement `AppShell`; swap every `DashboardLayout` in `App.tsx` for it; delete `DashboardLayout.tsx`.**

- [ ] **Step 4: Run `npm test && npm run build`**; open the app and click through all nav links.

- [ ] **Step 5: Commit** — `git commit -am "feat: header-based app shell replaces sidebar layout"`

---

### Task 8: My Sets page with left set list

**Files:**
- Create: `src/lib/set-grouping.ts`, `src/lib/set-grouping.test.ts`, `src/pages/MySets.tsx`, `src/components/layout/TwoPane.tsx`, `src/components/sets/SetListPane.tsx`, `src/components/sets/SetListPane.test.tsx`, `src/components/sets/SetListRow.tsx`, `src/components/sets/RemoveSetDialog.tsx`, `src/components/sets/DeleteLibrarySetDialog.tsx`
- Modify: `src/App.tsx` (routes `/` and `/sets/:id` → `MySets`)
- Delete: `src/pages/SetsIndex.tsx`, `src/pages/SetDetail.tsx`, `src/components/sets/SetDetailSheet.tsx`, `src/components/sets/DeleteSetDialog.tsx`

**Interfaces:**
- Consumes: `useMySets()`, `removeSetFromMySets`, `SetDetailContent` (interim right pane until Task 10).
- Produces:
  ```ts
  // src/lib/set-grouping.ts
  export interface SetGroup { key: string; label: string; sets: MySet[] }
  export type GroupBy = "year" | "collection";
  export type CompletionFilter = "all" | "open" | "completed";
  export function groupSetsByYear(sets: MySet[]): SetGroup[];       // years desc; trailing { key:"standalone", label:"Multi-year & rainbows" } when any
  export function groupSetsByCollection(sets, collections, joins): SetGroup[]; // by collection name asc; trailing { key:"uncollected", label:"Uncollected" }
  export function filterSets(sets: MySet[], statsMap: Map<string, SetStats>, opts: { search: string; sport: Sport | "all"; completion: CompletionFilter }): MySet[];
  // TwoPane
  export function TwoPane({ left, right, collapsed, onToggleCollapsed }: { left: ReactNode; right: ReactNode; collapsed: boolean; onToggleCollapsed(): void }): JSX.Element; // left 288px, collapsed 40px with a chevron button
  // SetListPane
  export function SetListPane({ selectedId, onSelect, groupBy, onGroupByChange }: { selectedId: string | null; onSelect(id: string): void; groupBy: GroupBy; onGroupByChange(g: GroupBy): void }): JSX.Element;
  ```
  `filterSets` search matches name, brand, product_line, insert_set_name, and `String(year)`; `open` = `owned < total || total === 0`; `completed` = `total > 0 && owned === total`. Within a group sets sort by name. `SetListRow` shows name (and insert set name muted), a 3px progress bar, and on hover a ⋮ menu: **Remove from my sets** (opens `RemoveSetDialog` → `removeSetFromMySets`, then `reload()`), **Add to collection ▸** (placeholder disabled until Task 14), and for admins **Edit set**, **Change cover**, **Delete from library** (`DeleteLibrarySetDialog`, copy: "This removes the set and its checklist for every user."). `MySets` reads `:id` from the route; selecting navigates to `/sets/:id`; the pane collapsed flag persists in `localStorage["bindered.setPaneCollapsed"]`. Right pane: `SetDetailContent` with `isCompact={false}` and no back button when a set is selected; a placeholder `<p>Select a set</p>` otherwise (replaced in Task 11). If `:id` is not in `sets`: fetch `library_sets` by id; if found render "This set isn't in your collection" with **Add to my sets** (`addSetToMySets` then `reload()`), else `navigate("/")`.

- [ ] **Step 1: Write failing tests**
  - `set-grouping.test.ts`: year groups newest first; multi-year and rainbow sets land in the trailing group; `filterSets` completion rules including `total === 0` counts as open; search matches year string.
  - `SetListPane.test.tsx`: renders group labels and rows from a mocked `useMySets`; non-admin menu lacks "Delete from library"; clicking a row calls `onSelect(id)`.

- [ ] **Step 2: Run to verify failure.**

- [ ] **Step 3: Implement lib, components, page, and routes.** Remove the `?flyout=` handling entirely. Port the set-card ⋮ actions (`SetFormDialog`, `CoverImageDialog`) to the row menu.

- [ ] **Step 4: Write the deep-link test** (Review Focus 5): render `MySets` at `/sets/unknown-id` with a mocked `useMySets` lacking that id and a mocked `library_sets` fetch returning a row → shows "Add to my sets".

- [ ] **Step 5: Run `npm test && npm run lint && npm run build`**; in the app, click between sets and confirm the right pane follows and the URL updates.

- [ ] **Step 6: Commit** — `git commit -am "feat: two-pane My Sets with grouped set list; flyout removed"`

---

### Task 9: Status controls and checklist row

**Files:**
- Create: `src/components/checklist/StatusButtons.tsx`, `src/components/checklist/StatusButtons.test.tsx`, `src/components/checklist/StatusFilterControl.tsx`, `src/components/checklist/ChecklistRow.tsx`, `src/components/checklist/ChecklistRow.test.tsx`

**Interfaces:**
- Produces:
  ```ts
  export function StatusButtons({ value, onChange, size = "md", disabled }: { value: CardStatus; onChange(next: CardStatus): void; size?: "sm" | "md"; disabled?: boolean }): JSX.Element; // three buttons labeled with STATUS_LABELS, aria-pressed on the active one
  export function StatusFilterControl({ value, onChange, counts }: { value: StatusFilter; onChange(v: StatusFilter): void; counts: ChecklistStats }): JSX.Element; // segmented control Need · Pending · Have · All with counts
  export type RowVariant = "card" | "parallel";
  export interface ChecklistRowProps {
    item: ChecklistItem; variant: RowVariant; isAdmin: boolean; readOnly?: boolean;
    selected: boolean; onSelectChange(id: string, selected: boolean, shiftKey: boolean): void;
    onStatusChange(id: string, next: CardStatus): void;        // parent handles serial prompt and persistence
    onFieldChange?(id: string, field: "card_number" | "player_name" | "team", value: string): void; // admin inline edit
    onEdit?(item: ChecklistItem): void; onSerialClick?(item: ChecklistItem): void;
    showYear?: boolean; leaving?: boolean; highlighted?: boolean; dragHandle?: ReactNode;
  }
  export function ChecklistRow(props: ChecklistRowProps): JSX.Element;
  ```
  `variant: "card"` columns: checkbox · card_number · player_name + team · serial (if `parallel_print_run`) · StatusButtons · hover actions (Google Images link; admin pencil). `variant: "parallel"`: drag handle slot · parallel name · print run / serial · StatusButtons · hover actions. `readOnly` hides checkbox, StatusButtons, and hover actions. `leaving` applies `opacity-0 transition-opacity duration-500`. `highlighted` applies `bg-accent/10 ring-1 ring-accent`. Inline editing only when `isAdmin && !readOnly`. Google Images URL as today.

- [ ] **Step 1: Write failing tests**
  - `StatusButtons`: renders "Need", "Pending", "Have"; clicking "Have" calls `onChange("owned")`; active button has `aria-pressed="true"`.
  - `ChecklistRow`: non-admin row has no pencil button and does not enter edit mode on double-click; `readOnly` renders no buttons; `variant: "parallel"` shows the parallel name instead of card number.

- [ ] **Step 2: Run to verify failure.**

- [ ] **Step 3: Implement the three components.** Port inline editing from `ChecklistItemRow` (the editor writes `library_checklist_items` via the existing update call, guarded by `isAdmin`).

- [ ] **Step 4: Run `npm test`** → pass.

- [ ] **Step 5: Commit** — `git commit -am "feat: status buttons, status filter control, unified checklist row"`

---

### Task 10: Unified Checklist component

**Files:**
- Create: `src/hooks/useChecklist.ts`, `src/components/checklist/Checklist.tsx`, `src/components/checklist/Checklist.test.tsx`, `src/components/checklist/ChecklistHeader.tsx`, `src/components/checklist/YearGroupSection.tsx`, `src/components/checklist/ParallelList.tsx`
- Modify: `src/components/checklist/ChecklistToolbar.tsx` (new props below), `src/pages/MySets.tsx` (use `Checklist`), `src/components/checklist/ImportChecklistDialog.tsx` (admin-only entry, unchanged internals), `src/lib/csv-export.ts` (accept `ChecklistItem[]` from lib)
- Delete: `src/components/sets/SetDetailContent.tsx`, `src/components/checklist/ChecklistItemRow.tsx`

**Interfaces:**
- Consumes: `useMySets().applyStatus`, `setCardStatus(es)`, `setSerialOwned`, lib `checklist.ts`, Task 9 components.
- Produces:
  ```ts
  // useChecklist
  export function useChecklist(setId: string | null): {
    set: Tables<"library_sets"> | null; userSet: Tables<"user_sets"> | null; items: ChecklistItem[];
    loading: boolean; notFound: boolean; reload(): Promise<void>;
    updateStatus(itemIds: string[], status: CardStatus, serialOwned?: string | null): Promise<boolean>; // persists, patches items, calls applyStatus
    patchItems(patch: (items: ChecklistItem[]) => ChecklistItem[]): void;
  };
  // Checklist
  export interface ChecklistProps { setId: string; readOnly?: boolean; highlightItemId?: string | null; headerActions?: ReactNode }
  export function Checklist(props: ChecklistProps): JSX.Element;
  // ChecklistToolbar (replaces old props)
  interface ChecklistToolbarProps {
    search: string; onSearchChange(v: string): void;
    statusFilter: StatusFilter; onStatusFilterChange(v: StatusFilter): void; stats: ChecklistStats;
    selectedCount: number; onClearSelection(): void; onMarkSelected(s: CardStatus): void;
    isAdmin: boolean; isMultiYear: boolean; isRainbow: boolean; readOnly: boolean;
    onExport(): void; onBulkPaste(): void; onMarkAllShown(s: CardStatus): void;
    onAddCard?(): void; onImport?(): void; onAddParallel?(): void; onChangeYear?(): void; onDeleteSelected?(): void;
    onExpandAll?(): void; onCollapseAll?(): void;
  }
  ```
  Behavior pinned by the spec:
  - Default filter `need`. Search non-empty → ignore status filter.
  - **Leaving rows:** when `updateStatus` moves a row out of the active filter, add its id to a `leavingIds` set, render it with `leaving`, remove from `leavingIds` after 500ms. Show `toast(\`Marked ${STATUS_LABELS[next]}\`, { action: { label: "Undo", onClick } })` where undo calls `updateStatus([id], previousStatus)`.
  - Empty filtered list with items present: "Nothing left to find in this view." Empty set: users see "No cards in this set yet."; admins also get an **Import cards** button.
  - **Mark Have with `parallel_print_run`** → open `SerialNumberDialog`; its Save calls `updateStatus([id], "owned", serial)`, Skip calls `updateStatus([id], "owned", null)`.
  - **Selection:** checkbox column, shift-click range over visible rows (ported), "N selected" + **Selected ▾** (Mark Need/Pending/Have; admins: Change year [multi-year], Delete selected via `AlertDialog`).
  - **Actions ▾:** Export CSV; Bulk status by pasted numbers (`BulkStatusDialog`); Mark all shown as ▸ Need/Pending/Have; admins: Add card, Import cards, Add parallel (rainbow). Hidden entirely when `readOnly`.
  - **Multi-year:** `groupByYear` → `YearGroupSection` per year with header `▾ 2024 · 12 / 30 · 18 need`; expanded state is a `Set<number|null>`; initial and on-filter-change rule: a year is expanded iff it has at least one row matching the current filter. Expand all / Collapse all in toolbar. Inside a year, `ParallelGroup`s render as sub-headers (parallel name) as today.
  - **Rainbow:** rows `variant: "parallel"`; `DndContext` with `PointerSensor` only, enabled only when `isAdmin && !readOnly`; drag end writes `display_order` as today then `reload()`.
  - **Header:** cover (click → zoom dialog), name, year or `minYear–maxYear` for multi-year, brand, product line, badges (type label, sport label, insert set name), stats text `44% · 88 / 200 · 6 pending`, **Notes** button (user notes via `updateMySetNotes`), admin **Edit set** (`SetFormDialog`), `headerActions` slot. When `set.notes` (library description, admin-edited) is non-null it renders as a muted paragraph under the badges in every mode.
  - `highlightItemId`: on mount or change, if the item is hidden by the filter set filter to `all`; then `scrollIntoView({ block: "center" })` on the row and pass `highlighted` for 3 seconds.

- [ ] **Step 1: Write failing tests** (mock `useChecklist` + `useMySets` + `useAuth`):
  - default filter is Need and rows with `owned` are not rendered;
  - clicking Have on the only Need row shows "Nothing left to find in this view." after the leave timeout (use fake timers) and a toast with an Undo action;
  - non-admin: no "Actions ▾ → Import cards", no "Delete selected";
  - `readOnly`: no checkboxes, no status buttons, no Actions menu;
  - multi-year: a year whose rows are all `owned` is collapsed under the Need filter and expanded under All;
  - zero-item set: shows "No cards in this set yet." (Review Focus 1);
  - `highlightItemId` pointing at an `owned` item switches the filter control to All (Review Focus 3).

- [ ] **Step 2: Run to verify failure.**

- [ ] **Step 3: Implement `useChecklist`** (set + `user_sets` row + items via `mergeUserStatus`; `updateStatus` calls the data layer, patches, and `applyStatus`).

- [ ] **Step 4: Implement `Checklist`, `ChecklistHeader`, `YearGroupSection`, `ParallelList`, and the new `ChecklistToolbar`.** Move dialogs over from `SetDetailContent`. Then delete `SetDetailContent.tsx` and `ChecklistItemRow.tsx`, and point `MySets` at `Checklist`.

- [ ] **Step 5: Run `npm test && npm run lint && npm run build`**. In the app: base set, multi-year set, rainbow; mark cards; undo; serial prompt; export CSV.

- [ ] **Step 6: Commit** — `git commit -am "feat: one Checklist component for all set types with leave-on-mark and undo"`

---

### Task 11: Overview and dashboard

**Files:**
- Create: `src/lib/dashboard.ts`, `src/lib/dashboard.test.ts`, `src/components/sets/SetOverview.tsx`, `src/components/sets/SetOverview.test.tsx`, `src/components/sets/DashboardStrip.tsx`
- Modify: `src/components/sets/SetCard.tsx` (props below), `src/pages/MySets.tsx` (render `SetOverview` when no set selected)

**Interfaces:**
- Consumes: `useMySets()`, `set-grouping.ts`.
- Produces:
  ```ts
  // dashboard.ts
  export function totals(sets: MySet[], statsMap): { sets: number; completed: number; owned: number; pending: number };
  export function closestToCompletion(sets, statsMap, n = 5): MySet[];         // percentage desc; exclude percentage === 100 and total === 0
  export function recentlyUpdatedCards(items: LiteItem[], statusMap, setsById, n = 8): Array<{ item: LiteItem; set: MySet; status: CardStatus; updatedAt: string }>; // status !== "need", updated_at desc
  export function recentlyAddedSets(sets, n = 5): MySet[];                       // added_at desc
  // SetCard
  export function SetCard({ set, stats, showSport, onOpen }: { set: MySet; stats: SetStats; showSport: boolean; onOpen(id: string): void }): JSX.Element; // no ⋮ menu (lives in the list row)
  // SetOverview
  export function SetOverview({ onOpenSet, onOpenCard }: { onOpenSet(id: string): void; onOpenCard(setId: string, itemId: string): void }): JSX.Element;
  ```
  `SetOverview` layout: `DashboardStrip` (four panels in a 4-column grid: Totals; Recently updated cards; Recently added sets; Closest to completion), then controls row (**All / Open / Completed** pill; Sport popover only when more than one sport is present), then `SetCard` grid grouped with `groupSetsByYear` (or by collection when the left pane's grouping is collection; `MySets` passes `groupBy`). Empty state when `sets.length === 0`: "No sets yet" + **Browse Library** link. Recent card rows show `#number player · set year` and a status badge, click → `onOpenCard`.

- [ ] **Step 1: Write failing tests**
  - `dashboard.test.ts`: `closestToCompletion` excludes 100% and zero-total sets and sorts desc; `recentlyUpdatedCards` excludes `need` and orders by `updated_at`; `totals.completed` counts only `total > 0 && owned === total`.
  - `SetOverview.test.tsx`: renders four dashboard panels; a zero-card set appears under Open and not under Completed (Review Focus 1); Sport popover absent with one sport.

- [ ] **Step 2: Run to verify failure.**

- [ ] **Step 3: Implement lib and components; wire `MySets` so no selection renders `SetOverview`, and `onOpenCard` navigates to `/sets/:setId?card=:itemId` (consumed by `Checklist.highlightItemId` via `useSearchParams`).**

- [ ] **Step 4: Run `npm test && npm run build`**; verify the overview in the app.

- [ ] **Step 5: Commit** — `git commit -am "feat: collection overview with dashboard strip"`

---

### Task 12: Find a card

**Files:**
- Create: `src/lib/search.ts`, `src/lib/search.test.ts`, `src/components/search/FindCard.tsx`, `src/components/search/FindCard.test.tsx`
- Modify: `src/components/layout/AppShell.tsx` (render `FindCard` in `headerSlot`), `src/App.tsx` (remove `/search`)
- Delete: `src/pages/CardSearch.tsx`, `src/components/sets/GlobalSearchModal.tsx`

**Interfaces:**
- Consumes: `useMySets()`.
- Produces:
  ```ts
  export interface CardHit { item: LiteItem; set: MySet; status: CardStatus }
  export function searchCards(items: LiteItem[], setsById: Map<string, MySet>, statusMap: Map<string, UserStatus>, query: string, limit = 8): CardHit[];
  export function searchSets(sets: MySet[], query: string, limit = 5): MySet[];
  export function FindCard(): JSX.Element;
  ```
  Query tokens (split on whitespace, lowercase) must all match somewhere in `card_number`, `player_name`, `team`, `parallel`, or the set's `name`/`brand`/`product_line`/`String(year)`. Ranking: exact `card_number` match first, then `player_name` starts-with, then the rest, each stable by set year desc then card number. Dropdown (Popover anchored to the input, opens when query length ≥ 2): **Cards** group rows `#num Player · Set Year [status badge]`, **Sets** group rows `Set Year · 44%`. Click card → `navigate(\`/sets/${set.id}?card=${item.id}\`)`, close, clear. Click set → `/sets/:id`. "No matches" row when both empty.

- [ ] **Step 1: Write failing tests**
  - `search.test.ts`: multi-token query `"holliday bowman"` matches a card whose set name is "Bowman Chrome"; exact card number ranks above player match; limit respected.
  - `FindCard.test.tsx`: typing `"hol"` shows a Cards group; clicking a card result calls `navigate` with `/sets/<setId>?card=<itemId>`.

- [ ] **Step 2: Run to verify failure.**

- [ ] **Step 3: Implement; mount in `AppShell`; delete `CardSearch`, `GlobalSearchModal`, and the `/search` route.**

- [ ] **Step 4: Run `npm test && npm run lint && npm run build`**; in the app search for a card you own and land on it highlighted.

- [ ] **Step 5: Commit** — `git commit -am "feat: Find a card header search replaces Card Search and collection search"`

---

### Task 13: Library page

**Files:**
- Create: `src/pages/Library.tsx`, `src/components/library/LibraryListPane.tsx`, `src/components/library/LibraryBrowse.tsx`, `src/components/library/LibrarySetDetail.tsx`, `src/components/library/LibrarySetDetail.test.tsx`, `src/hooks/useLibrarySets.ts`
- Modify: `src/App.tsx` (`/library` and `/library/:id` → `Library`)
- Delete: `src/pages/BrowseLibrary.tsx`

**Interfaces:**
- Consumes: `TwoPane`, `Checklist` (`readOnly`), `addSetToMySets`, `useMySets()` (for "In my sets").
- Produces:
  ```ts
  export function useLibrarySets(): { sets: Tables<"library_sets">[]; cardCounts: Map<string, number>; loading: boolean; reload(): Promise<void> }; // excludes rainbow and multi_year_insert
  export function LibraryListPane({ selectedId, onSelect, filters, onFiltersChange }): JSX.Element; // filters: { sport: Sport; search: string; year: number | "all"; brand: string | "all"; type: "all" | "base" | "insert" }
  export function LibraryBrowse({ sets, onOpen, onAdd, inMySets: Set<string> }): JSX.Element; // card grid with Add / "In my sets"
  export function LibrarySetDetail({ setId }): JSX.Element; // Checklist readOnly with headerActions = Add to my sets | In my sets · Open
  ```
  Default sport filter `baseball`. Filter row sits above the list in the left pane: sport segmented control, search box, Year / Brand / Type selects. Admins see **New set** in the right pane's top-right (opens `SetFormDialog` until Task 15 replaces it with the wizard).

- [ ] **Step 1: Write failing test** — `LibrarySetDetail` renders no status buttons and shows "Add to my sets" when the set is not in `useMySets().sets`; shows "In my sets" otherwise; non-admin sees no "Edit set" (Review Focus 4).

- [ ] **Step 2: Run to verify failure.**

- [ ] **Step 3: Implement hook, components, page, routes; delete `BrowseLibrary.tsx`.** Reuse `SetCard` for the browse grid with a `footer` slot for the Add button (add an optional `footer?: ReactNode` prop to `SetCard`).

- [ ] **Step 4: Run `npm test && npm run lint && npm run build`**; browse the library, add a set, see it in My Sets.

- [ ] **Step 5: Commit** — `git commit -am "feat: Library as list-and-detail with read-only checklist"`

---

### Task 14: User-owned collections

**Files:**
- Create: `src/data/collections.ts`, `src/data/collections.test.ts`, `src/components/collections/ManageCollectionsDialog.tsx`, `src/components/collections/AddToCollectionMenu.tsx`
- Modify: `src/components/sets/SetListPane.tsx` (group-by control + "Manage collections…" entry; enable the **Add to collection ▸** submenu in `SetListRow`), `src/components/sets/SetOverview.tsx` (collection summary headers), `src/components/sets/SetFormDialog.tsx` (remove the Collections field), `src/pages/Admin.tsx`
- Delete: `src/components/admin/CollectionsTab.tsx`, `src/components/admin/CollectionSetsDialog.tsx`, `src/components/shared/CollectionMultiSelect.tsx`

**Interfaces:**
- Produces:
  ```ts
  export function createCollection(userId: string, name: string): Promise<WriteResult & { id: string | null }>;
  export function renameCollection(id: string, name: string): Promise<WriteResult>;
  export function deleteCollection(id: string): Promise<WriteResult>;
  export function setSetCollections(userId: string, librarySetId: string, collectionIds: string[]): Promise<WriteResult>; // deletes only joins whose collection belongs to userId, then inserts
  export function ManageCollectionsDialog({ open, onOpenChange }): JSX.Element; // list + inline rename + delete (AlertDialog) + "New collection" input
  export function AddToCollectionMenu({ setId }): JSX.Element; // DropdownMenuSub with checkbox items per collection + "New collection…"
  ```
  Collection view in the left pane and overview: group header shows `name · 61% · 88 / 144 · 6 pending` computed from member sets' `statsMap`. Sets in no collection fall under **Uncollected**. Group-by control is a small segmented control (**Year / Collection**) at the top of the left pane, shown only when the user has at least one collection; otherwise a **New collection…** link.

- [ ] **Step 1: Write failing tests** — `setSetCollections` deletes only joins in the user's collections (assert the `.in("user_collection_id", ...)` call carries the user's ids) before inserting; `createCollection` inserts with `user_id`.

- [ ] **Step 2: Run to verify failure.**

- [ ] **Step 3: Implement; remove the admin Collections tab and the collection field from `SetFormDialog`; delete the three files.**

- [ ] **Step 4: Run `npm test && npm run lint && npm run build`**; create a collection, add two sets, switch grouping.

- [ ] **Step 5: Commit** — `git commit -am "feat: user-owned collections with grouping in list and overview"`

---

### Task 15: Admin set library flow

**Files:**
- Create: `src/components/admin/SetLibraryTab.tsx`, `src/components/admin/SetWizard.tsx`, `src/components/admin/SetWizard.test.tsx`, `src/components/checklist/ImportChecklistPanel.tsx`, `src/components/sets/SetDetailsFields.tsx`
- Modify: `src/components/sets/SetFormDialog.tsx` (compose `SetDetailsFields`), `src/components/checklist/ImportChecklistDialog.tsx` (compose `ImportChecklistPanel`), `src/pages/Admin.tsx`, `src/pages/Library.tsx` (New set → `SetWizard`)

**Interfaces:**
- Produces:
  ```ts
  export function SetDetailsFields({ form }: { form: UseFormReturn<SetFormValues> }): JSX.Element; // the fields from SetFormDialog, no dialog chrome
  export function ImportChecklistPanel({ setId, setType, onImported }: { setId: string; setType: SetType; onImported(count: number): void }): JSX.Element; // paste → preview → import, no dialog chrome; internals moved verbatim from ImportChecklistDialog
  export function SetWizard({ open, onOpenChange, set, onDone }: { open: boolean; onOpenChange(o: boolean): void; set?: Tables<"library_sets"> | null; onDone(setId: string): void }): JSX.Element;
  ```
  Wizard steps: **1 Details** (`SetDetailsFields`; Continue creates the library set and calls `addSetToMySets(admin, id)`; when editing, Save closes), **2 Checklist** (`ImportChecklistPanel`; "Skip for now" and "Done" both call `onDone`). `SetLibraryTab`: **New set** button plus a searchable table of library sets (name, year, type, cards) with Edit (wizard step 1) and Delete (`DeleteLibrarySetDialog`). Admin page tabs: Users · Reference data (sub-tabs Brands / Product Lines / Insert Sets) · Set library. Subtitle: "Manage users, reference data, and the set library".

- [ ] **Step 1: Write failing test** — `SetWizard` in create mode shows step 1, and after a mocked successful insert advances to step 2 with the paste textarea; `addSetToMySets` was called.

- [ ] **Step 2: Run to verify failure.**

- [ ] **Step 3: Extract `SetDetailsFields` and `ImportChecklistPanel`; implement the wizard and tab; update `Admin.tsx` and the Library **New set** button.**

- [ ] **Step 4: Run `npm test && npm run lint && npm run build`**; create a set end to end as admin and confirm it appears in My Sets with its cards.

- [ ] **Step 5: Commit** — `git commit -am "feat: admin set library tab with guided new-set wizard"`

---

### Task 16: Cleanup and final verification

**Files:**
- Delete: `src/pages/ShareView.tsx.bak`, `src/hooks/useAccessControl.ts`, any component no longer imported (verify with `npx tsc --noEmit` and `grep -rn "from \"@/components/sets/SetDetailContent\|SetDetailSheet\|GlobalSearchModal\|CardSearch\|BrowseLibrary\|SetsIndex\|DashboardLayout\|CollectionsTab\|CollectionSetsDialog\|CollectionMultiSelect\|ChecklistItemRow" src`)
- Modify: `CLAUDE.md` project structure section to match the new tree

- [ ] **Step 1: Delete dead files and confirm no references remain** (grep above returns nothing).

- [ ] **Step 2: Grep for forbidden patterns** — `grep -rn "window.confirm\|\"Owned\"\|'Owned'\|Multi-Year Insert\|KeyboardSensor" src` → no results.

- [ ] **Step 3: Grep for library writes outside admin gating** — `grep -rn "from(\"library_\|from(\"brands\|from(\"product_lines\|from(\"insert_sets\|storage.from" src` and confirm each call site is inside an admin-only component or `isAdmin` branch.

- [ ] **Step 4: Full verification**

```bash
npm test && npm run lint && npm run build
```
Expected: all green. Then start the dev server and walk the spec's flows as a non-admin test user: My Sets overview, open a set, mark cards, Find a card, Library add, collections; confirm no admin controls appear.

- [ ] **Step 5: Update `CLAUDE.md` project structure and key patterns** to the new layout (pages: MySets, Library, Admin; `src/data`, `src/contexts/MySetsContext`, `Checklist`).

- [ ] **Step 6: Commit** — `git commit -am "chore: remove dead code and update project docs for redesign"`
