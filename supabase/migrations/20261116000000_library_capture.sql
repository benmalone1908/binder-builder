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
