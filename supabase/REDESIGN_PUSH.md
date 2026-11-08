# Redesign database push

Applies `20261107000000_storage_admin_write_policies.sql` and `20261107000001_redesign_data_moves.sql`.

## Before pushing

```bash
supabase migration list
```

Confirm the only migrations with a Local version and no Remote version are the two `20261107*` files above. If anything else is pending, stop: `db push` would apply it too, and this runbook doesn't cover it.

## Push

```bash
supabase db push
```

### Ordering with the app deploy

Either order is safe: the new app does not read `library_sets.notes` or the legacy per-card columns, and the old app keeps working against the migrated schema. One caveat: once the push has run, do not use the old app's Notes dialog. It writes to `library_sets.notes`, which the new app no longer reads, so anything saved there is invisible.

## If the push fails

### `redesign_data_moves: N library_sets note(s) have no admin user_sets destination; not clearing`

The guard raised before anything was cleared, and the whole migration rolled back: nothing changed (the index, the note copy, collections and card statuses are all untouched). Find the notes that have nowhere to go:

```sql
SELECT ls.id, ls.name, ls.year, ls.notes
FROM public.library_sets ls
WHERE NULLIF(btrim(ls.notes), '') IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM public.user_sets us
    JOIN public.user_profiles up ON up.id = us.user_id AND up.is_admin = true
    WHERE us.library_set_id = ls.id
      AND us.notes = ls.notes
  );
```

For each row, either:

- the admin has no `user_sets` row for that set: add one (`INSERT INTO public.user_sets (user_id, library_set_id) VALUES ('<admin id>', '<set id>');`), and the migration will copy the note into it; or
- the admin's `user_sets` row already holds a different note: reconcile by hand (merge the text into `user_sets.notes`, or copy the `user_sets` note over `library_sets.notes` if that's the one to keep) so the two match.

Then run `supabase db push` again.

### Collections step fails with a unique violation on `(user_id, name)`

Step 3 assigns ownerless collections to the admin. If an ownerless collection has the same name as one the admin already owns, `UNIQUE(user_id, name)` rejects it. This is a no-op on current data, but if it happens, rename one of the two collections and push again. The migration rolled back, so nothing changed.

## Verify (SQL editor)

```sql
SELECT count(*) FROM library_sets WHERE notes IS NOT NULL;
-- expected: 0

SELECT count(*) FROM user_sets WHERE notes IS NOT NULL;
-- expected: 2 or more (the admin's notes now live here)

SELECT count(*) FROM user_collections WHERE user_id IS NULL;
-- expected: 0

SELECT policyname FROM pg_policies WHERE tablename = 'objects' AND policyname ILIKE '%set covers%';
-- expected: 4 rows: "Public read access for set covers" plus the three admin-gated
-- "Admins can upload/update/delete set covers"
```

If the policy query returns:

- **more than 4 rows**: an old permissive policy survived (anyone could still upload, replace or delete covers). Drop it by the name shown, e.g. `DROP POLICY "Allow uploads to set covers" ON storage.objects;`, and re-run the query.
- **fewer than 4 rows**: public read was lost and covers will stop loading. Recreate `"Public read access for set covers"` as a `FOR SELECT` policy on `storage.objects` with `USING (bucket_id = 'set-covers')`.

Note: the notes backfill is one-way. Notes are copied to the admin's `user_sets.notes` and then cleared from `library_sets`; the migration aborts instead of clearing if any note has nowhere to go.
