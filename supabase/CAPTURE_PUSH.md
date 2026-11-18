# Capture database push

Applies `20261116000000_library_capture.sql`.

This adds where-it-came-from columns to library sets, a notes column to cards, golf as a sport, and one function that saves a captured set all-or-nothing. No data is deleted or rewritten. The one thing replaced is the rule listing the allowed sports, which is swapped for the same list plus golf.

Until this push is done, the capture screen can read pages but saving a set will fail.

## Before pushing

Run everything below from the main project folder once this work is merged into `main`. A worktree is not linked to the Supabase project, so the commands fail there.

Back up the data first (the free tier keeps no backups of its own). The file lands in a git-ignored folder:

```bash
supabase db dump --data-only -f supabase/.temp/backups/pre-capture-data.sql
```

Check the file exists and is a couple of megabytes, like the earlier ones in that folder.

Then list the migrations:

```bash
supabase migration list
```

Expect exactly one row with a Local version and no Remote version: `20261116000000`. If anything else is pending, stop: `db push` would apply it too.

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

```sql
SELECT column_name FROM information_schema.columns
WHERE table_name = 'library_checklist_items' AND column_name = 'notes';
-- expected: 1 row
```

```sql
SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname = 'library_sets_sport_check';
-- expected: 1 row whose text includes 'golf'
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

It should show no change beyond formatting. If it shows real differences, do not commit them; paste the output of `git diff src/integrations/supabase/types.ts` to Claude.

## If the push fails

The migration is additive and safe to run again, so run `supabase db push` once more. If it fails a second time, stop and ask rather than editing the database by hand, and paste the error message.
