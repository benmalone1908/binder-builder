# Capture database push

Applies `20261116000000_library_capture.sql`.

This adds where-it-came-from columns to library sets, a notes column to cards, golf as a sport, and one function that saves a captured set all-or-nothing. It deletes and rewrites nothing: every change is an addition.

Until this push is done, the capture screen can read pages but saving a set will fail.

## Before pushing

Back up first, the same way as for the redesign push (Supabase dashboard, Database, Backups, then take a backup now, or whichever backup step you used last time). Wait until it shows as complete.

Then list the migrations:

```bash
supabase migration list
```

Run it from a checkout that contains the `20261116000000` file (the `main` branch once this work is merged, or the `feature/browser-capture` worktree). Expect exactly one row with a Local version and no Remote version: `20261116000000`. If anything else is pending, stop: `db push` would apply it too.

## Push

```bash
supabase db push
```

## Verify (SQL editor)

Run each in the Supabase dashboard's SQL editor.

```sql
SELECT proname FROM pg_proc WHERE proname = 'import_library_set';
-- expected: 1 row
```

```sql
SELECT column_name FROM information_schema.columns
WHERE table_name = 'library_sets' AND column_name IN ('source_ref','source_url','imported_at');
-- expected: 3 rows
```

## Regenerate the types

From the repository root:

```bash
supabase gen types typescript --linked > src/integrations/supabase/types.ts
```

Then check what changed:

```bash
git diff --stat
```

It should show no change beyond formatting. If it shows real differences, do not commit them; tell Claude.

## If the push fails

The migration is additive and safe to run again, so run `supabase db push` once more. If it fails a second time, stop and ask rather than editing the database by hand, and paste the error message.
