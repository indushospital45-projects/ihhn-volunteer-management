-- Work areas, program 12-month plans and tagged people / units.
--
-- Only NEW tables are created, plus one nullable column on tasks (tasks.plan_activity_id).
-- Nothing existing is renamed or removed. ("Leadership" is shown as "Management" in the app, but the
-- leadership_roles / leadership_assignments tables keep their names.)
--
-- scripts/migrate.mjs runs this whole file in ONE transaction, so there is no BEGIN/COMMIT here.

-- ---------- work areas ------------------------------------------------
CREATE TABLE work_areas (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL CHECK (length(btrim(name)) > 0),
  sort_order  integer NOT NULL DEFAULT 100,
  is_active   boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX work_areas_name_uq ON work_areas (lower(name));
CREATE TRIGGER work_areas_updated_at BEFORE UPDATE ON work_areas FOR EACH ROW EXECUTE FUNCTION set_updated_at();

INSERT INTO work_areas (name, sort_order) VALUES
  ('Tickets setup',                  10),
  ('Audio & sound management',       20),
  ('Mobilization',                   30),
  ('Volunteer engagement',           40),
  ('Celebrities coordination',       50),
  ('Food & beverages management',    60),
  ('Pledges management',             70)
ON CONFLICT DO NOTHING;

-- Work areas selected for a program (many-to-many).
CREATE TABLE program_work_areas (
  program_id    uuid NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  work_area_id  uuid NOT NULL REFERENCES work_areas(id) ON DELETE RESTRICT,
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (program_id, work_area_id)
);
CREATE INDEX program_work_areas_area_idx ON program_work_areas (work_area_id);

-- ---------- 12-month plan ---------------------------------------------
-- One plan per program. Month 1 of the plan is start_month (always the 1st day of a month).
CREATE TABLE program_plans (
  program_id   uuid PRIMARY KEY REFERENCES programs(id) ON DELETE CASCADE,
  start_month  date NOT NULL CHECK (extract(day FROM start_month) = 1),
  notes        text,
  created_by   uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER program_plans_updated_at BEFORE UPDATE ON program_plans FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE program_plan_activities (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id    uuid NOT NULL REFERENCES program_plans(program_id) ON DELETE CASCADE,
  month_no      smallint NOT NULL CHECK (month_no BETWEEN 1 AND 12),
  title         text NOT NULL CHECK (length(btrim(title)) > 0),
  description   text,
  work_area_id  uuid,
  target        text,
  due_date      date,
  status        text NOT NULL DEFAULT 'not_started' CHECK (status IN ('not_started','in_progress','completed','skipped')),
  progress      integer NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  notes         text,
  sort_order    integer NOT NULL DEFAULT 100,
  created_by    uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_by    uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, program_id),
  -- the activity's work area must be one of the program's selected work areas
  FOREIGN KEY (program_id, work_area_id) REFERENCES program_work_areas(program_id, work_area_id) ON DELETE RESTRICT
);
CREATE INDEX plan_activities_program_idx ON program_plan_activities (program_id, month_no, sort_order);
CREATE INDEX plan_activities_due_idx ON program_plan_activities (due_date);
CREATE TRIGGER plan_activities_updated_at BEFORE UPDATE ON program_plan_activities FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- The due date must fall inside the activity's plan month.
CREATE OR REPLACE FUNCTION check_plan_activity_due() RETURNS trigger AS $$
DECLARE
  m_start date;
BEGIN
  IF NEW.due_date IS NULL THEN
    RETURN NEW;
  END IF;
  SELECT (start_month + make_interval(months => NEW.month_no - 1))::date INTO m_start
    FROM program_plans WHERE program_id = NEW.program_id;
  IF NEW.due_date < m_start OR NEW.due_date >= (m_start + interval '1 month')::date THEN
    RAISE EXCEPTION 'The due date must be within plan month % (% to %).', NEW.month_no, m_start, ((m_start + interval '1 month')::date - 1)
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER plan_activities_due_check BEFORE INSERT OR UPDATE OF due_date, month_no ON program_plan_activities
  FOR EACH ROW EXECUTE FUNCTION check_plan_activity_due();

-- ---------- tagged people / units -------------------------------------
-- A tag is either program-level (activity_id IS NULL) or on one activity, and points to exactly one
-- volunteer, chapter (whole team) or sub-chapter (whole team). Management leads are tagged as volunteers.
-- One row per work area the person handles (work_area_id NULL = no specific work area).
CREATE TABLE program_plan_assignees (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id      uuid NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  activity_id     uuid,
  volunteer_id    uuid REFERENCES volunteers(id) ON DELETE CASCADE,
  chapter_id      uuid REFERENCES chapters(id) ON DELETE CASCADE,
  sub_chapter_id  uuid REFERENCES sub_chapters(id) ON DELETE CASCADE,
  work_area_id    uuid,
  created_by      uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(volunteer_id, chapter_id, sub_chapter_id) = 1),
  -- the activity must belong to the same program
  FOREIGN KEY (activity_id, program_id) REFERENCES program_plan_activities(id, program_id) ON DELETE CASCADE,
  -- the work area must be one of the program's selected work areas
  FOREIGN KEY (program_id, work_area_id) REFERENCES program_work_areas(program_id, work_area_id) ON DELETE RESTRICT
);
CREATE UNIQUE INDEX plan_assignees_uq ON program_plan_assignees (
  program_id,
  COALESCE(activity_id,    '00000000-0000-0000-0000-000000000000'::uuid),
  COALESCE(volunteer_id,   '00000000-0000-0000-0000-000000000000'::uuid),
  COALESCE(chapter_id,     '00000000-0000-0000-0000-000000000000'::uuid),
  COALESCE(sub_chapter_id, '00000000-0000-0000-0000-000000000000'::uuid),
  COALESCE(work_area_id,   '00000000-0000-0000-0000-000000000000'::uuid)
);
CREATE INDEX plan_assignees_activity_idx ON program_plan_assignees (activity_id);
CREATE INDEX plan_assignees_volunteer_idx ON program_plan_assignees (volunteer_id) WHERE volunteer_id IS NOT NULL;
CREATE INDEX plan_assignees_chapter_idx ON program_plan_assignees (chapter_id) WHERE chapter_id IS NOT NULL;
CREATE INDEX plan_assignees_sub_idx ON program_plan_assignees (sub_chapter_id) WHERE sub_chapter_id IS NOT NULL;

-- ---------- tasks created from a plan activity -------------------------
ALTER TABLE tasks ADD COLUMN plan_activity_id uuid REFERENCES program_plan_activities(id) ON DELETE SET NULL;
CREATE INDEX tasks_plan_activity_idx ON tasks (plan_activity_id) WHERE plan_activity_id IS NOT NULL;
