# Baseball Card Set Tracker

## Overview
Web app for tracking baseball card collections. Replaces spreadsheets with centralized checklist management, status tracking, and fast import from Beckett.

## Tech Stack
- Vite 5.4 / React 18 / TypeScript
- shadcn/ui + Radix UI + Tailwind CSS 3.4
- Supabase (PostgreSQL) - see `src/integrations/supabase/client.ts` for credentials
- react-hook-form + Zod for forms
- react-router-dom for routing
- sonner for toast notifications

## Commands
```bash
npm run dev          # Start dev server on port 8080
npm run build        # Production build
npm run lint         # ESLint
npm test             # Vitest (tests colocated with source)
```

## Project Structure
```
src/
  components/
    ui/              # shadcn/ui base components
    layout/          # AppShell, TwoPane
    sets/            # SetListPane, SetListRow, SetOverview, DashboardStrip, SetCard, SetFormDialog, SetDetailsFields, set dialogs
    checklist/       # Checklist, ChecklistHeader, ChecklistToolbar, ChecklistRow, StatusButtons, StatusFilterControl,
                     # YearGroupSection, ParallelList, ImportChecklistPanel, card dialogs
    library/         # LibraryBrowse, LibraryListPane, LibrarySetDetail
    collections/     # AddToCollectionMenu, ManageCollectionsDialog
    search/          # FindCard (header search)
    home/            # CardResultRow, PendingDialog
    admin/           # SetLibraryTab, SetWizard, ReferenceDataTab, UsersTab
    auth/, shared/   # ProtectedRoute; ComboboxWithCreate, CoverImageInput
  pages/             # Home, MySets (the All sets tab), Library, Admin, Login, SignUp, ForgotPassword, SubscriptionRequired, NotFound
  contexts/          # AuthContext, MySetsContext
  data/              # user-data writes (+ library set create/update): user-sets, card-status, collections, library-sets
  hooks/             # useChecklist, useLibrarySets, useAddToMySets, useQuickStatus
  lib/               # status, set-types, checklist, set-grouping, set-display, search, image-search, dashboard,
                     # library-filters, types, schemas,
                     # checklist-parser, csv-export, sports, utils
  integrations/
    supabase/        # client.ts, types.ts
  test/              # fixtures, setup, supabase-mock
```

## Database
Library tables (`library_sets`, `library_checklist_items`) are a shared catalog: readable by all, writable by admins via RLS.
User tables (`user_sets`, `user_card_status`, `user_collections`, `user_collection_sets`) hold per-user data scoped by RLS to `auth.uid()`.
`user_profiles` carries `is_admin`, trial and subscription fields.
Migrations in `supabase/migrations/`; `supabase/REDESIGN_PUSH.md` is the runbook for the two newest migrations.

## Key Patterns
- Status vocabulary is Need / Pending / Have, defined in `lib/status`; never hardcode labels elsewhere
- All user writes go through `src/data/*`; components do not write user data directly
- Library-write controls (edit set, cards, import, reference data) render only for admins (`isAdmin`) and `/admin` is `adminOnly`
- `MySetsProvider` loads the user's sets, library items and statuses once; pages read from context
- One `Checklist` component serves every set type (base, insert, rainbow, multi-year)
- Home (`/`) is a card search plus recently touched sets; the full set list is the All sets tab (`/sets`)
- Set lists group by product from the name (`Product - Insert`); rows show only what differs (`lib/set-grouping`)
- Checklist import: paste text → parse → preview table → upsert
- Parser splits on LAST ` - ` to handle hyphenated player names
- Card number sort: numeric-aware (parseInt with string fallback)
