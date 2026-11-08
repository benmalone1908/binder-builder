# Redesign database push

Applies `20261107000000_storage_admin_write_policies.sql` and `20261107000001_redesign_data_moves.sql`.

## Push

```bash
supabase db push
```

## Verify (SQL editor)

```sql
SELECT count(*) FROM library_sets WHERE notes IS NOT NULL;
-- expected: 0

SELECT count(*) FROM user_collections WHERE user_id IS NULL;
-- expected: 0

SELECT policyname FROM pg_policies WHERE tablename = 'objects' AND policyname ILIKE '%set covers%';
-- expected: 4 rows: "Public read access for set covers" plus the three admin-gated
-- "Admins can upload/update/delete set covers"
```

Note: the notes backfill is one-way. Notes are copied to the admin's `user_sets.notes` and then cleared from `library_sets`; the migration aborts instead of clearing if any note has nowhere to go.
