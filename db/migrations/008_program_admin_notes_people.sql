-- Programs: one internal "Admin Notes" field, and several tagged people per program.
--
-- 1. programs.description + programs.notes  ->  programs.admin_notes
--    Both have text:  "<description>\n\n<notes>".  Only one has text: that one.  Then both old columns go.
-- 2. programs.coordinator_volunteer_id  ->  program_people (one row per tagged person, role_label 'Coordinator')
--    Then the old single-value column goes.
--
-- Every step uses IF EXISTS / IF NOT EXISTS (and dynamic SQL where an old column is read), so the file is
-- safe to run against a database where some or all of it has already been applied.
-- scripts/migrate.mjs runs this whole file in ONE transaction, so there is no BEGIN/COMMIT here.

-- ---------- 1. Admin Notes ---------------------------------------------
ALTER TABLE programs ADD COLUMN IF NOT EXISTS admin_notes text;

DO $$
DECLARE
  has_desc  boolean;
  has_notes boolean;
  d text := 'NULL::text';
  n text := 'NULL::text';
BEGIN
  SELECT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_schema = current_schema() AND table_name = 'programs' AND column_name = 'description')
    INTO has_desc;
  SELECT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_schema = current_schema() AND table_name = 'programs' AND column_name = 'notes')
    INTO has_notes;
  IF NOT has_desc AND NOT has_notes THEN
    RETURN;
  END IF;
  IF has_desc  THEN d := 'NULLIF(btrim(description), '''')'; END IF;
  IF has_notes THEN n := 'NULLIF(btrim(notes), '''')'; END IF;
  -- Only fill rows that do not have admin notes yet (never overwrite).
  EXECUTE format(
    $sql$UPDATE programs
            SET admin_notes = CASE
                  WHEN %1$s IS NOT NULL AND %2$s IS NOT NULL THEN %3$s || E'\n\n' || %4$s
                  WHEN %1$s IS NOT NULL THEN %3$s
                  ELSE %4$s
                END
          WHERE admin_notes IS NULL AND (%1$s IS NOT NULL OR %2$s IS NOT NULL)$sql$,
    d, n,
    CASE WHEN has_desc  THEN 'description' ELSE 'NULL::text' END,
    CASE WHEN has_notes THEN 'notes'       ELSE 'NULL::text' END
  );
END $$;

ALTER TABLE programs DROP COLUMN IF EXISTS description;
ALTER TABLE programs DROP COLUMN IF EXISTS notes;

-- ---------- 2. Tagged people -------------------------------------------
CREATE TABLE IF NOT EXISTS program_people (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id    uuid NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  volunteer_id  uuid NOT NULL REFERENCES volunteers(id) ON DELETE CASCADE,
  role_label    text CHECK (role_label IS NULL OR length(btrim(role_label)) BETWEEN 1 AND 80),
  created_by    uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (program_id, volunteer_id)
);
CREATE INDEX IF NOT EXISTS program_people_volunteer_idx ON program_people (volunteer_id);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
              WHERE table_schema = current_schema() AND table_name = 'programs' AND column_name = 'coordinator_volunteer_id') THEN
    EXECUTE $sql$INSERT INTO program_people (program_id, volunteer_id, role_label, created_by, created_at)
                 SELECT id, coordinator_volunteer_id, 'Coordinator', created_by, created_at
                   FROM programs WHERE coordinator_volunteer_id IS NOT NULL
                 ON CONFLICT (program_id, volunteer_id) DO NOTHING$sql$;
  END IF;
END $$;

ALTER TABLE programs DROP COLUMN IF EXISTS coordinator_volunteer_id;
