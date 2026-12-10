-- 019: Volunteers are assigned to a program per work area (program_assignments), so one program can hold its
-- whole team: e.g. one volunteer on "Audio & sound management", another on "Food & beverages management".
-- Replaces program_people (tagged people without a work area). Nothing is lost:
--   * every tagged person moves to the program's "General" work area (created, and selected on the program,
--     when needed); a role label such as "Coordinator" is kept as the assignment's notes, and the program's first
--     Coordinator becomes the lead of the General area;
--   * program-level volunteer tags of the program team (program_plan_assignees without an activity) move to
--     their work area, or to General when they had none.
-- Activity tags (program_plan_assignees with an activity) are unchanged. Whole-team program-level tags (a main
-- charity or chapter, not a volunteer) are left in program_plan_assignees untouched.
-- scripts/migrate.mjs runs this whole file in ONE transaction.

-- ---------- "General" work area ----------------------------------------
INSERT INTO work_areas (name, sort_order)
SELECT 'General', 5
 WHERE NOT EXISTS (SELECT 1 FROM work_areas WHERE lower(name) = 'general');

-- ---------- assignments ------------------------------------------------
CREATE TABLE IF NOT EXISTS program_assignments (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id    uuid NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  volunteer_id  uuid NOT NULL REFERENCES volunteers(id) ON DELETE CASCADE,
  work_area_id  uuid NOT NULL REFERENCES work_areas(id) ON DELETE RESTRICT,
  is_area_lead  boolean NOT NULL DEFAULT false,
  notes         text CHECK (notes IS NULL OR length(btrim(notes)) BETWEEN 1 AND 300),
  created_by    uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (program_id, volunteer_id, work_area_id),
  -- only work areas selected for the program can be used. NO ACTION (checked at the end of the statement) so that
  -- deleting a program can cascade to both tables without tripping over the order of the cascades.
  FOREIGN KEY (program_id, work_area_id) REFERENCES program_work_areas(program_id, work_area_id) ON DELETE NO ACTION
);
CREATE INDEX IF NOT EXISTS program_assignments_volunteer_idx ON program_assignments (volunteer_id);
CREATE INDEX IF NOT EXISTS program_assignments_area_idx ON program_assignments (program_id, work_area_id);
CREATE INDEX IF NOT EXISTS program_assignments_work_area_idx ON program_assignments (work_area_id);
-- at most one lead per work area of a program
CREATE UNIQUE INDEX IF NOT EXISTS program_assignments_one_lead_uq ON program_assignments (program_id, work_area_id) WHERE is_area_lead;

DROP TRIGGER IF EXISTS program_assignments_updated_at ON program_assignments;
CREATE TRIGGER program_assignments_updated_at BEFORE UPDATE ON program_assignments FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------- move program_people -> General ----------------------------
DO $$
DECLARE
  general_id uuid := (SELECT id FROM work_areas WHERE lower(name) = 'general');
BEGIN
  IF to_regclass('program_people') IS NOT NULL THEN
    INSERT INTO program_work_areas (program_id, work_area_id)
    SELECT DISTINCT program_id, general_id FROM program_people
    ON CONFLICT DO NOTHING;

    INSERT INTO program_assignments (program_id, volunteer_id, work_area_id, notes, created_by, created_at)
    SELECT program_id, volunteer_id, general_id, NULLIF(btrim(role_label), ''), created_by, created_at FROM program_people
    ON CONFLICT (program_id, volunteer_id, work_area_id) DO NOTHING;

    -- the first Coordinator of each program leads its General area
    UPDATE program_assignments a SET is_area_lead = true
      FROM (SELECT DISTINCT ON (program_id) program_id, volunteer_id
              FROM program_people WHERE lower(btrim(role_label)) = 'coordinator'
             ORDER BY program_id, created_at, id) c
     WHERE a.program_id = c.program_id AND a.volunteer_id = c.volunteer_id AND a.work_area_id = general_id
       AND NOT EXISTS (SELECT 1 FROM program_assignments x WHERE x.program_id = c.program_id AND x.work_area_id = general_id AND x.is_area_lead);
  END IF;

  -- program-level volunteer tags of the old program team
  INSERT INTO program_work_areas (program_id, work_area_id)
  SELECT DISTINCT program_id, general_id FROM program_plan_assignees
   WHERE activity_id IS NULL AND volunteer_id IS NOT NULL AND work_area_id IS NULL
  ON CONFLICT DO NOTHING;

  INSERT INTO program_assignments (program_id, volunteer_id, work_area_id, created_by, created_at)
  SELECT program_id, volunteer_id, COALESCE(work_area_id, general_id), created_by, created_at FROM program_plan_assignees
   WHERE activity_id IS NULL AND volunteer_id IS NOT NULL
  ON CONFLICT (program_id, volunteer_id, work_area_id) DO NOTHING;

  DELETE FROM program_plan_assignees WHERE activity_id IS NULL AND volunteer_id IS NOT NULL;
END $$;

-- program_people is replaced by program_assignments (every row was copied above)
DROP TABLE IF EXISTS program_people;
