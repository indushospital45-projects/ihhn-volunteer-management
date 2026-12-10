-- 025: "Which area would you like to support?" becomes multiple choice.
-- A volunteer can choose one or more support areas (volunteer_support_area_links). The description for "Other"
-- stays in volunteers.support_area_other.
-- Every volunteer's current single answer (volunteers.support_area_id) is copied into the new table first, so
-- nobody loses their answer; the old single-value column is then removed (nothing else uses it).
-- (024 is reserved for db/pending/024_drop_board_members.sql.)
-- scripts/migrate.mjs runs this whole file in ONE transaction.

CREATE TABLE IF NOT EXISTS volunteer_support_area_links (
  volunteer_id     uuid NOT NULL REFERENCES volunteers(id) ON DELETE CASCADE,
  -- an option that volunteers have chosen cannot be deleted (deactivate it instead)
  support_area_id  uuid NOT NULL REFERENCES support_areas(id) ON DELETE RESTRICT,
  created_at       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (volunteer_id, support_area_id)
);
-- the primary key serves "areas of a volunteer"; this one serves the Support area filter and counts
CREATE INDEX IF NOT EXISTS volunteer_support_area_links_area_idx ON volunteer_support_area_links (support_area_id, volunteer_id);

DO $$
DECLARE
  copied int;
  expected int;
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
              WHERE table_schema = current_schema() AND table_name = 'volunteers' AND column_name = 'support_area_id') THEN
    SELECT count(*) INTO expected FROM volunteers WHERE support_area_id IS NOT NULL;
    INSERT INTO volunteer_support_area_links (volunteer_id, support_area_id)
      SELECT id, support_area_id FROM volunteers WHERE support_area_id IS NOT NULL
      ON CONFLICT DO NOTHING;
    SELECT count(*) INTO copied FROM volunteers v
     WHERE v.support_area_id IS NOT NULL
       AND EXISTS (SELECT 1 FROM volunteer_support_area_links l WHERE l.volunteer_id = v.id AND l.support_area_id = v.support_area_id);
    IF copied <> expected THEN
      RAISE EXCEPTION 'Only % of % support area answers were copied; nothing was changed', copied, expected;
    END IF;
    RAISE NOTICE '025: copied % volunteer support area answer(s) into volunteer_support_area_links', copied;
    DROP INDEX IF EXISTS volunteers_support_area_id_idx;
    ALTER TABLE volunteers DROP COLUMN support_area_id;
  END IF;
END $$;
