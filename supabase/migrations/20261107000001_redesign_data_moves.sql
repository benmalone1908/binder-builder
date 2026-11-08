-- Redesign data moves: activity index, then move the admin's personal data off
-- shared library rows before the app stops reading them.

-- 1. Activity feed reads a user's most recent status changes.
CREATE INDEX IF NOT EXISTS idx_user_card_status_user_updated
  ON public.user_card_status(user_id, updated_at DESC);

-- 2. Set notes were the admin's personal notes written to the shared library row.
-- Most library rows hold '' rather than NULL; only real text is copied so empty
-- strings don't land in user_sets.
DO $$
DECLARE
  admin_id uuid;
  orphaned int;
BEGIN
  FOR admin_id IN SELECT id FROM public.user_profiles WHERE is_admin = true LOOP
    UPDATE public.user_sets us
    SET notes = ls.notes
    FROM public.library_sets ls
    WHERE us.library_set_id = ls.id
      AND us.user_id = admin_id
      AND NULLIF(btrim(ls.notes), '') IS NOT NULL
      AND us.notes IS NULL;
  END LOOP;

  -- Clearing is one-way, so abort (rolling back the copy too) if any real note
  -- would be lost: no admin user_sets row for that set, or a different note there.
  SELECT count(*) INTO orphaned
  FROM public.library_sets ls
  WHERE NULLIF(btrim(ls.notes), '') IS NOT NULL
    AND NOT EXISTS (
      SELECT 1
      FROM public.user_sets us
      JOIN public.user_profiles up ON up.id = us.user_id AND up.is_admin = true
      WHERE us.library_set_id = ls.id
        AND us.notes = ls.notes
    );

  IF orphaned > 0 THEN
    RAISE EXCEPTION 'redesign_data_moves: % library_sets note(s) have no admin user_sets destination; not clearing', orphaned;
  END IF;

  UPDATE public.library_sets SET notes = NULL WHERE notes IS NOT NULL;
END $$;

-- 3. Pre-multi-tenant collections have no owner; they belong to the admin.
UPDATE public.user_collections
SET user_id = (SELECT id FROM public.user_profiles WHERE is_admin ORDER BY created_at LIMIT 1)
WHERE user_id IS NULL;

-- 4. Copy the admin's legacy per-card values from the shared checklist rows.
-- The live card_status enum is ('need', 'pending', 'owned'), so no 'missing'
-- mapping is needed. Existing user_card_status rows are newer and win.
INSERT INTO public.user_card_status (user_id, library_checklist_item_id, status, serial_owned)
SELECT admin.id, lci.id, lci.status, NULLIF(btrim(lci.serial_owned), '')
FROM public.library_checklist_items lci
CROSS JOIN (
  SELECT id FROM public.user_profiles WHERE is_admin ORDER BY created_at LIMIT 1
) admin
WHERE lci.status <> 'need'
   OR NULLIF(btrim(lci.serial_owned), '') IS NOT NULL
ON CONFLICT (user_id, library_checklist_item_id) DO NOTHING;
