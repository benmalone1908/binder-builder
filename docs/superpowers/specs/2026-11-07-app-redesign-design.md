# App Redesign (v1) — Design

**Date:** 2026-11-07
**Status:** Draft, awaiting Ben's approval

## Why

The app grew feature by feature. Each addition solved a real need, but the
whole never got designed: three set-type tabs with three hand-built list
tables, a flyout as the only way into a set, two unrelated card searches,
multi-year sets that behave like a different product, and a set-creation
flow split across dialogs. Ben uses it daily and has learned to tolerate a
long tail of small inconveniences.

Two things sharpen the brief:

1. **Ben intends this to become a SaaS product.** Several seams found in
   the code are acceptable in a personal tool and unacceptable in a
   product: ordinary users are shown controls that edit the shared
   library, "Delete" deletes a library set rather than removing it from
   the user's collection, and some status writes still land in a shared
   column instead of the user's own record.
2. **Two usage modes, one UI.** Today Ben buys singles online and tracks
   them Need → Pending → Have. When he can buy retail again, he will log
   dozens or hundreds of cards from one set in a sitting and add new sets
   far more often. Both modes must be fast, and neither may depend on
   keyboard shortcuts: Ben is point-and-click.

The checklist data source (manual paste from external sites) is a known
gap. It is acknowledged and **out of scope** for this redesign; the
library stays admin-curated.

## Goals

- One consistent checklist UI for all four set types (base, insert,
  multi-year insert, rainbow).
- Getting from "I know the card" to "status changed" in two or three
  clicks from anywhere.
- Logging a stack of cards from one set with one click per card and no
  dialogs.
- A clear, enforced line between the shared library (admin-edited) and
  the user's collection (user-edited).
- A home view that shows the state of the collection and recent activity.
- Remove dead code and duplicated UI patterns left by incremental growth.

## Non-goals (v1)

- Any new checklist data source, scraping, or import automation.
- Users creating, submitting, or requesting their own sets. Set creation
  stays admin-only. (v2.)
- Phone layout. The design targets desktop widths; nothing should break
  at tablet width, but no phone-specific layout is built. (v2.)
- Payments or subscription changes. Trial, access-blocked page, and the
  admin Users tab stay as they are.
- Changing the parser or the paste-to-import format.

## Anti-goals

- A redesign that makes Ben relearn the checklist. The row-with-three-
  status-buttons interaction stays; it gets more prominent, not replaced.
- Any flow whose fast path is a hotkey, Enter-to-advance, or command
  palette. Keyboard support may exist as a bonus only.
- Hiding the library/collection distinction behind permissions alone.
  Users must not see controls that will fail or edit shared data.

## Constraints

- Existing stack: Vite 5 / React 18 / TypeScript, shadcn/ui + Radix +
  Tailwind, Supabase (Postgres + Auth + Storage), react-hook-form + Zod,
  react-router-dom, sonner, dnd-kit. Direct Supabase queries via
  `useEffect`; no React Query. Builder may introduce a light data-fetching
  hook pattern but not a new state library.
- Existing schema is kept. `user_sets`, `user_card_status`,
  `user_collections`, `user_collection_sets`, `library_sets`,
  `library_checklist_items`, `user_profiles` stay. Additive migrations
  are fine; see "Data changes".
- Status vocabulary is standardized to **Need / Pending / Have**
  everywhere (labels, tooltips, toasts, filters). Database enum values
  are unchanged.
- Accent color and existing brand assets (logo, mascot) are kept.

## The design

### 1. Frame

A header plus a two-pane body replaces the sidebar-and-page layout.

**Header**, left to right: logo; primary navigation as text tabs
(**My Sets · Library · Admin**, Admin only for admins); a **Find a card**
search box; user email and sign out. The trial banner, when shown, sits
directly under the header. The 106px image header is retired; the mascot
can live on the overview or the login page.

**Body** on My Sets: a left pane listing the user's sets, a right pane
showing the overview or the selected set's checklist. The flyout sheet
(`SetDetailSheet`) and the unlinked `/sets/:id` full page are removed.
`/sets/:id` remains as the URL for "My Sets with this set selected" so
deep links and the Find-a-card result work; `?flyout=` goes away.

### 2. Left pane: my sets

- Filter box at the top (matches set name, brand, product line, insert
  set, year).
- Sets grouped by **year**, newest first. Multi-year insert sets and
  rainbows go in one trailing group labeled **Multi-year & rainbows**.
- Each row: set name (plus insert set name when present), a thin progress
  bar, and on hover a compact ⋮ menu: **Remove from my sets**, and for
  admins **Edit set**, **Change cover**, **Delete from library**.
- Grouping switch: **By year** (default) or **By collection** when the
  user has collections. In collection view, each collection is a group
  and a set in several collections appears under each; sets in no
  collection fall under **Uncollected**.
- Selected set is highlighted; selection is reflected in the URL.
- Pane is collapsible to a narrow strip so the checklist can take the
  width when logging a box.

### 3. Right pane, nothing selected: the overview

Opens by default. Contents, top to bottom:

**Dashboard strip** (four panels):
- **Totals**: sets, completed sets, cards owned, cards pending.
- **Recently updated cards**: the last 8 or so cards whose status
  changed, showing card, set, the status it moved to, and when. Clicking
  one opens that set scrolled to that row. Source: `user_card_status.
  updated_at`.
- **Recently added sets**: last few `user_sets.added_at`.
- **Closest to completion**: open sets with the highest percentage,
  excluding 100% and 0-card sets.

**Set cards**: every set as a card with cover image, name, badges (year,
type, sport when more than one sport is present, insert set), progress bar
with owned/total and pending count, grouped by year with the same trailing
multi-year & rainbows group. The existing controls carry over:
**All / Open / Completed** pill and the **Sport** popover (shown only when
more than one sport is present). Grid/list toggle is dropped: the left
pane *is* the list view. Clicking a set card selects it, same as the left
pane.

Empty state (no sets): a short message with **Browse Library**. No
"Add a new set" for non-admins.

### 4. Right pane, set selected: the checklist

One component for all set types.

**Set header**: cover thumbnail (click to zoom), name, year or year range,
brand, product line, badges (type, sport, insert set), owned/total,
percentage, pending count, and a **Notes** button. Notes are the user's
own (`user_sets.notes`), not the library's. Admins additionally see
**Edit set**.

**Toolbar**:
- Status filter as a segmented control: **Need** (default) · Pending ·
  Have · All.
- Search within the set (card number, player, team, parallel). When
  search has text, it searches all statuses regardless of the filter, as
  today.
- **Actions ▾**: Export CSV; Bulk status by pasted numbers; Mark all shown
  as…; for admins, Add card, Import cards, and (rainbows) Add parallel.
- Selection: checkbox column with shift-click range select, "N selected",
  and a **Selected ▾** menu: Mark Need / Pending / Have; admins also get
  Change year and Delete.

**Rows** (base/insert): card number, player · team, serial (when the card
has a print run), and three status buttons sized as the dominant element
of the row. Clicking a status button writes `user_card_status`. Marking a
card with a print run as Have opens the existing serial dialog. Inline
editing and the per-row edit pencil are admin-only. The Google Images
link stays, on hover.

**Marked cards leave the current filter.** With Need selected, marking a
card Have or Pending removes its row with a brief fade so the list
shrinks as the stack does. Undo: a toast with "Undo" for the last change,
and the row is always one filter click away.

**Multi-year insert sets**: rows grouped under collapsible year headers
showing owned/total and need count for that year. Within a year, base
cards come first, then a sub-header per parallel name with its cards,
exactly as today; that second level is kept. Years with no rows
matching the current filter collapse automatically; completed years
collapse by default when the filter is Need. **Expand all / Collapse all**
in the toolbar. Filters and search apply across all years.

**Rainbows**: the card number and player columns become parallel name and
print run (with the owned serial when present). Drag handles for ordering
stay (dnd-kit, point-and-click drag) but are **admin-only**, since order
is stored on the library item. Admins get **Add parallel**.

Empty checklist (library set with no cards yet): message plus, for
admins, **Import cards**.

### 5. Find a card (header search)

Replaces both the Card Search page and the collection Global Search modal.

- Searches the user's own sets only: card number, player, team, parallel,
  set name.
- Results appear in a dropdown under the box as you type, grouped
  **Cards** then **Sets**. Each card result shows number, player, set,
  year, and its current status as a small badge. Each set result shows
  name, year, progress.
- Clicking a card result navigates to that set with the row scrolled into
  view and highlighted, with the status filter switched to All if the row
  would otherwise be hidden. Clicking a set result selects the set.
- No status buttons inside the dropdown in v1; one more click on the row
  is acceptable and keeps the dropdown simple.

### 6. Library

Same list-and-detail shape as My Sets, read-only.

- Left pane: library sets with filter box, grouped by year; sport tabs
  (default Baseball) and Year / Brand / Type filters move into a compact
  filter row above the list.
- Right pane, nothing selected: a browse grid of library set cards with
  cover, name, badges, card count, and an **Add** button or **In my
  sets** badge.
- Right pane, set selected: the set header and a read-only checklist
  (number, player, team, serial where applicable; no status buttons) with
  a prominent **Add to my sets** button, or **In my sets · Open** if
  already added.
- Admins see **New set** here (not on My Sets) and the admin controls on
  the set header.
- Rainbow and multi-year sets stay excluded from Library browsing, as
  today. (Builder call: they are personal-collection constructs.)

### 7. Collections (user-owned)

- Any user can create, rename, delete collections and add or remove their
  sets, from a **Collections** section in the left pane's ⋮ or from the
  set's ⋮ menu (**Add to collection ▸**).
- Admin's Collections tab is removed; admins manage their own collections
  like anyone else.
- Collection grouping in the left pane and overview as described above.
  Per-collection summary (percentage, owned/total, pending) appears as the
  group header in collection view.

### 8. Admin

- Tabs: **Users** (unchanged), **Reference data** (brands, product lines,
  insert sets; unchanged), **Set library**.
- **Set library** tab: one guided **New set** flow combining today's Set
  Form and Import dialog into one two-step panel: (1) set details, (2)
  paste checklist with year and optional parallel label, preview, confirm.
  Creating a set also adds it to the admin's own `user_sets` so it shows
  up in their My Sets immediately. The same panel edits an existing set's
  details. The parser is unchanged.
- Page subtitle updated from "Manage reference data for set creation".

### 9. Permissions, made visible

Every control that writes to `library_sets`, `library_checklist_items`,
`brands`, `product_lines`, `insert_sets`, or `set-covers` storage is
rendered **only for admins** (`user_profiles.is_admin`). RLS enforces
this server-side for the tables already; the `set-covers` storage bucket
currently lets anyone write, so an additive policy migration restricting
insert/update/delete to admins is part of this work. Everything a non-admin can do writes to
`user_sets`, `user_card_status`, `user_collections`, or
`user_collection_sets`.

Specifically:
- "Delete" for users means delete their `user_sets` row (and their
  `user_card_status` rows for that set). Label: **Remove from my sets**.
  Admins additionally get **Delete from library** behind an AlertDialog
  that states it affects every user.
- Notes are per user (`user_sets.notes`). Library notes
  (`library_sets.notes`) are admin-edited and shown read-only in the
  Library detail.
- Status, serial, and "serial owned" always write `user_card_status`.
  Add Card, Edit Card, and the collection search paths that wrote
  `library_checklist_items.status` / `serial_owned` are removed or
  rerouted.
- Editing a set's collections touches only the current user's
  `user_collection_sets`.

### 10. Consistency rules

- One status vocabulary: Need / Pending / Have. One status color scheme,
  used in every row, badge, filter, and toast.
- Set-type labels defined once (`Base`, `Insert`, `Multi-year`,
  `Rainbow`).
- All destructive actions use AlertDialog; no `window.confirm`.
- Filter controls on My Sets, Library, and the checklist use the same
  components (segmented control for small enums, popover for longer
  lists, text box for search).
- One list row component with variants, not three hand-built tables.

### 11. Cleanup

Remove: `ShareView.tsx.bak`, `useAccessControl.ts`, unused `cycleStatus`,
the unused `queries` array and debug `console.log`s in
`SetDetailContent`, `CardSearch` page and route, `GlobalSearchModal`,
`SetDetailSheet`, `DashboardLayout` sidebar, admin `CollectionsTab` and
`CollectionSetsDialog`.

## Data changes

Additive only, plus three one-time data moves.

- **Before writing any migration, pull the live schema** (`supabase db
  pull` or a schema dump). The migration files do not match the live
  database: the original `card_status` enum was `missing/pending/owned`
  but all code and later migrations use `need`, with no rename migration
  on disk; `types.ts` still lists a dropped `parent_set_id`. Treat the
  live schema as truth and regenerate `types.ts` from it.
- **Notes**: copy each `library_sets.notes` value into the admin user's
  `user_sets.notes` for that set, then clear `library_sets.notes`. All
  notes written so far were Ben's personal notes through the Notes
  dialog, not library descriptions.
- **Collections**: assign any `user_collections` rows with a NULL
  `user_id` (and their `user_collection_sets`) to the admin user. These
  predate the multi-tenant migration.
- **Legacy status**: backfill any `library_checklist_items.status` /
  `serial_owned` values that differ from the default into the admin
  user's `user_card_status` rows where no row exists yet, mapping
  `missing` → `need` if that value is still present.

- Dashboard queries read `user_card_status.updated_at` and
  `user_sets.added_at`; no new columns. Builder may add an index on
  `user_card_status (user_id, updated_at desc)`.
- Find-a-card searches the user's sets client-side if the user's total
  card count is modest; builder decides the threshold and may add a
  Postgres function or `ilike` query for larger collections.
- Legacy columns `library_checklist_items.status` and `serial_owned` are
  left in place after the backfill (dropping is a later migration) but no
  longer read or written by the app.
- No new tables.

## Decisions made in conversation (Ben's)

- Main screen is **sets list on the left, checklist on the right**;
  flyout removed.
- Box-mode logging is the **existing row-with-status-buttons list**, made
  dominant, Need filter by default, marked rows leave the view.
- Home view is the **collection overview**, with a dashboard strip
  (totals, recently updated cards, recently added sets, closest to
  completion).
- Multi-year sets use **collapsible year groups** inside the one
  checklist.
- **No keyboard-driven flows.**
- SaaS is the target; library/collection separation is required.
- User-created sets, phone layout, and any new data source are **v2**.

## Calls made by the designer (overridable)

- Library page uses the same list-and-detail shape with a read-only
  checklist and "Add to my sets".
- Collections become user-owned and user-created; the admin Collections
  tab goes away.
- Set creation moves to Admin → Set library as a single guided flow.
- Find-a-card results have no status buttons in v1.
- Grid/list toggle on My Sets is dropped; the left pane is the list.
- Mascot and large image header retired from the app frame.
- Parallel sub-groups inside multi-year year groups are kept as they are.
- Existing library notes are treated as Ben's personal notes and moved to
  his `user_sets.notes`.
- Rainbow drag-reorder is admin-only.

## Left to the builder

- Component structure, hooks, file layout, and how set-type variants are
  expressed in the shared checklist component.
- Exact dashboard counts (how many "recent" items), fade/undo timing.
- Left-pane collapse behavior and widths; URL state shape beyond
  `/sets/:id`.
- Query strategy for stats and search; whether to add indexes or a
  Postgres function.
- Migration sequencing for the data moves listed under "Data changes".
- Order of implementation. A reasonable sequence: permissions and write
  paths first (they are bugs today), then the frame and left pane, then
  the unified checklist, then overview and dashboard, then Find a card,
  then Library, then Collections, then Admin set-library flow, then
  cleanup.

## Visual references

Brainstorm mockups from this session are in
`.superpowers/brainstorm/63694-1794081550/content/`:
`navigation-shape-a-v2.html` (frame and two panes), `home-view.html`
(option A), `box-mode-entry.html` (option B), `multi-year.html`
(option A plus rainbow). These are wireframes, not pixel specs.
