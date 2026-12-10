-- Program duration: every program runs 3, 6 or 12 months (default 12).
--
-- 1. programs.duration_months (NOT NULL, DEFAULT 12, CHECK 3/6/12). Existing programs get 12.
-- 2. Programs that already have a start AND end date get the closest duration
--    (<= 3 months -> 3, <= 6 months -> 6, otherwise 12) – but never shorter than their plan needs, so no
--    plan activity ends up outside the duration (nothing is deleted).
-- 3. End dates are recalculated: start date + duration - 1 day (31 Jan + 3 months -> 30 Apr).
--    Programs without a start date keep their end date untouched.
-- 4. Program plans start in the program's start month. Plans whose start month differs are moved, and
--    their activities' due dates move by the same number of months (as the plan editor does), so every
--    activity stays in its plan month.
-- 5. Triggers keep plan activities inside the duration.
--
-- Uses IF NOT EXISTS / IF EXISTS / CREATE OR REPLACE, so the file is safe to run again.
-- scripts/migrate.mjs runs this whole file in ONE transaction, so there is no BEGIN/COMMIT here.

-- ---------- 1. column -------------------------------------------------
ALTER TABLE programs ADD COLUMN IF NOT EXISTS duration_months integer NOT NULL DEFAULT 12;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'programs_duration_months_check' AND conrelid = 'programs'::regclass) THEN
    ALTER TABLE programs ADD CONSTRAINT programs_duration_months_check CHECK (duration_months IN (3, 6, 12));
  END IF;
END $$;

-- Same rule as programEndDate() in lib/constants.ts.
CREATE OR REPLACE FUNCTION program_end_date(p_start date, p_months integer) RETURNS date AS $$
  SELECT CASE
           WHEN p_start IS NULL OR p_months IS NULL THEN NULL
           -- the start day does not exist in the target month (Postgres clamps it): end on that month's last day
           WHEN extract(day FROM (p_start + make_interval(months => p_months))) < extract(day FROM p_start)
             THEN (p_start + make_interval(months => p_months))::date
           ELSE (p_start + make_interval(months => p_months))::date - 1
         END
$$ LANGUAGE sql IMMUTABLE;

-- ---------- 2. closest duration for programs with dates -----------------
WITH need AS (
  SELECT p.id,
         CASE
           WHEN p.start_date IS NULL OR p.end_date IS NULL OR p.end_date < p.start_date THEN p.duration_months
           WHEN p.end_date <= program_end_date(p.start_date, 3) THEN 3
           WHEN p.end_date <= program_end_date(p.start_date, 6) THEN 6
           ELSE 12
         END AS from_dates,
         COALESCE((SELECT max(a.month_no) FROM program_plan_activities a WHERE a.program_id = p.id), 0) AS max_month
    FROM programs p
)
UPDATE programs p
   SET duration_months = CASE
         WHEN GREATEST(n.from_dates, n.max_month) <= 3 THEN 3
         WHEN GREATEST(n.from_dates, n.max_month) <= 6 THEN 6
         ELSE 12
       END
  FROM need n
 WHERE n.id = p.id
   AND p.duration_months IS DISTINCT FROM (CASE
         WHEN GREATEST(n.from_dates, n.max_month) <= 3 THEN 3
         WHEN GREATEST(n.from_dates, n.max_month) <= 6 THEN 6
         ELSE 12
       END);

-- ---------- 3. end dates ----------------------------------------------
UPDATE programs
   SET end_date = program_end_date(start_date, duration_months)
 WHERE start_date IS NOT NULL
   AND end_date IS DISTINCT FROM program_end_date(start_date, duration_months);

-- ---------- 4. plans start in the program's start month ---------------
DROP TABLE IF EXISTS pg_temp._plan_shift;
CREATE TEMP TABLE _plan_shift ON COMMIT DROP AS
  SELECT pp.program_id,
         date_trunc('month', p.start_date)::date AS new_start,
         ((extract(year FROM p.start_date) * 12 + extract(month FROM p.start_date))
          - (extract(year FROM pp.start_month) * 12 + extract(month FROM pp.start_month)))::int AS months
    FROM program_plans pp JOIN programs p ON p.id = pp.program_id
   WHERE p.start_date IS NOT NULL
     AND pp.start_month <> date_trunc('month', p.start_date)::date;

-- plan first, then the due dates (the due-date trigger checks against the plan's start month)
UPDATE program_plans pp SET start_month = s.new_start FROM _plan_shift s WHERE s.program_id = pp.program_id;
UPDATE program_plan_activities a
   SET due_date = (a.due_date + make_interval(months => s.months))::date
  FROM _plan_shift s
 WHERE s.program_id = a.program_id AND a.due_date IS NOT NULL;

-- ---------- 5. keep activities inside the duration ---------------------
CREATE OR REPLACE FUNCTION check_plan_activity_month() RETURNS trigger AS $$
DECLARE
  d integer;
BEGIN
  SELECT duration_months INTO d FROM programs WHERE id = NEW.program_id;
  IF d IS NOT NULL AND NEW.month_no > d THEN
    RAISE EXCEPTION 'Plan month % is outside the program''s duration (% months).', NEW.month_no, d
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS plan_activities_month_check ON program_plan_activities;
CREATE TRIGGER plan_activities_month_check BEFORE INSERT OR UPDATE OF month_no ON program_plan_activities
  FOR EACH ROW EXECUTE FUNCTION check_plan_activity_month();

CREATE OR REPLACE FUNCTION check_program_duration_activities() RETURNS trigger AS $$
DECLARE
  m integer;
BEGIN
  IF NEW.duration_months < OLD.duration_months THEN
    SELECT max(month_no) INTO m FROM program_plan_activities WHERE program_id = NEW.id;
    IF m IS NOT NULL AND m > NEW.duration_months THEN
      RAISE EXCEPTION 'The program''s plan has activities in month %, outside % months. Move or remove them first.', m, NEW.duration_months
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS programs_duration_check ON programs;
CREATE TRIGGER programs_duration_check BEFORE UPDATE OF duration_months ON programs
  FOR EACH ROW EXECUTE FUNCTION check_program_duration_activities();
