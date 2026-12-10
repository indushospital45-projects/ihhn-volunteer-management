-- 013: New volunteer form fields. Only adds nullable columns (existing volunteers keep working and are shown as
-- "Profile incomplete" until the new fields are filled in). "Current Occupation or Area of Study" uses the existing
-- profession column and "Skills, Experience, or Areas of Expertise" the existing skills column.

ALTER TABLE volunteers ADD COLUMN IF NOT EXISTS first_name text;
ALTER TABLE volunteers ADD COLUMN IF NOT EXISTS last_name text;
ALTER TABLE volunteers ADD COLUMN IF NOT EXISTS country text;
ALTER TABLE volunteers ADD COLUMN IF NOT EXISTS province text;
ALTER TABLE volunteers ADD COLUMN IF NOT EXISTS support_area text;
ALTER TABLE volunteers ADD COLUMN IF NOT EXISTS support_area_other text;
ALTER TABLE volunteers ADD COLUMN IF NOT EXISTS hours_per_week text;
ALTER TABLE volunteers ADD COLUMN IF NOT EXISTS volunteer_format text;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'volunteers_support_area_chk') THEN
    ALTER TABLE volunteers ADD CONSTRAINT volunteers_support_area_chk CHECK (support_area IS NULL OR support_area IN
      ('awareness_community', 'event_organization', 'advisory_group', 'youth_leadership', 'other'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'volunteers_hours_per_week_chk') THEN
    ALTER TABLE volunteers ADD CONSTRAINT volunteers_hours_per_week_chk CHECK (hours_per_week IS NULL OR hours_per_week IN
      ('1_2', '3_5', '6_10', '10_plus'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'volunteers_format_chk') THEN
    ALTER TABLE volunteers ADD CONSTRAINT volunteers_format_chk CHECK (volunteer_format IS NULL OR volunteer_format IN
      ('virtual', 'in_person', 'hybrid'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS volunteers_support_area_idx ON volunteers (support_area);
CREATE INDEX IF NOT EXISTS volunteers_country_idx ON volunteers (lower(country));

-- Split existing full names: the last word is the last name; a one-word name goes to first_name.
UPDATE volunteers v SET
  first_name = CASE WHEN n.clean ~ ' ' THEN regexp_replace(n.clean, ' \S+$', '') ELSE n.clean END,
  last_name  = CASE WHEN n.clean ~ ' ' THEN substring(n.clean from '(\S+)$') ELSE NULL END
FROM (SELECT id, regexp_replace(btrim(full_name), '\s+', ' ', 'g') AS clean FROM volunteers) n
WHERE n.id = v.id AND v.first_name IS NULL AND v.last_name IS NULL;

-- full_name is kept as a derived value (first + last name) so search, lists, exports and duplicate checks keep
-- working. A trigger is used instead of a GENERATED column because an existing column cannot be turned into a
-- generated one without dropping it. When only full_name is written (e.g. an import with a "Full name" column),
-- it is split into first / last name the same way as above.
CREATE OR REPLACE FUNCTION sync_volunteer_name() RETURNS trigger AS $$
DECLARE
  clean text;
  joined text;
BEGIN
  NEW.first_name := NULLIF(btrim(NEW.first_name), '');
  NEW.last_name  := NULLIF(btrim(NEW.last_name), '');
  IF TG_OP = 'UPDATE'
     AND NEW.first_name IS NOT DISTINCT FROM OLD.first_name
     AND NEW.last_name IS NOT DISTINCT FROM OLD.last_name
     AND NEW.full_name IS DISTINCT FROM OLD.full_name THEN
    -- only the full name changed: split it
    NEW.first_name := NULL;
    NEW.last_name := NULL;
  END IF;
  IF NEW.first_name IS NULL AND NEW.last_name IS NULL AND NEW.full_name IS NOT NULL THEN
    clean := regexp_replace(btrim(NEW.full_name), '\s+', ' ', 'g');
    IF clean ~ ' ' THEN
      NEW.first_name := regexp_replace(clean, ' \S+$', '');
      NEW.last_name := substring(clean from '(\S+)$');
    ELSIF clean <> '' THEN
      NEW.first_name := clean;
    END IF;
  END IF;
  joined := btrim(concat_ws(' ', NEW.first_name, NEW.last_name));
  IF joined <> '' THEN
    NEW.full_name := joined;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS volunteers_name_sync ON volunteers;
CREATE TRIGGER volunteers_name_sync BEFORE INSERT OR UPDATE ON volunteers FOR EACH ROW EXECUTE FUNCTION sync_volunteer_name();
