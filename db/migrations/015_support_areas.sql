-- 015: "Which area would you like to support?" options move into a table that administrators manage in
-- Settings → Support areas. Volunteers link to it by support_area_id; support_area_other keeps the text for "Other".
-- Every existing answer is carried over before the old text column (and its check constraint) is removed.

CREATE TABLE IF NOT EXISTS support_areas (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  sort_order  integer NOT NULL DEFAULT 100,
  is_active   boolean NOT NULL DEFAULT true,
  -- the "Other" option (needs a description); exactly one row, it can be renamed but not deactivated or deleted
  is_other    boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS support_areas_name_uq ON support_areas (lower(name));
CREATE UNIQUE INDEX IF NOT EXISTS support_areas_other_uq ON support_areas (is_other) WHERE is_other;
DROP TRIGGER IF EXISTS support_areas_updated_at ON support_areas;
CREATE TRIGGER support_areas_updated_at BEFORE UPDATE ON support_areas FOR EACH ROW EXECUTE FUNCTION set_updated_at();

INSERT INTO support_areas (name, sort_order, is_other) VALUES
  ('Awareness & Community Engagement', 10, false),
  ('Event Organization',               20, false),
  ('Advisory Group',                   30, false),
  ('Youth Leadership',                 40, false),
  ('Annual Fundraising Gala',          50, false),
  ('Blood Donation Awareness',         60, false),
  ('Corporate Matching Gifts',         70, false),
  ('Gala Dinner 2027',                 80, false),
  ('Medical Volunteer Exchange',       90, false),
  ('Zakat & Ramadan Campaign',        100, false),
  ('Other',                           110, true)
ON CONFLICT DO NOTHING;

ALTER TABLE volunteers ADD COLUMN IF NOT EXISTS support_area_id uuid REFERENCES support_areas(id) ON DELETE RESTRICT;
CREATE INDEX IF NOT EXISTS volunteers_support_area_id_idx ON volunteers (support_area_id);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
              WHERE table_schema = current_schema() AND table_name = 'volunteers' AND column_name = 'support_area') THEN
    EXECUTE $sql$
      UPDATE volunteers v SET support_area_id = sa.id
        FROM support_areas sa
       WHERE v.support_area_id IS NULL AND v.support_area IS NOT NULL
         AND lower(sa.name) = lower(CASE v.support_area
               WHEN 'awareness_community' THEN 'Awareness & Community Engagement'
               WHEN 'event_organization'  THEN 'Event Organization'
               WHEN 'advisory_group'      THEN 'Advisory Group'
               WHEN 'youth_leadership'    THEN 'Youth Leadership'
               ELSE 'Other' END)
    $sql$;
    -- an unexpected stored value (should not exist because of the old check) is kept as "Other" text
    EXECUTE $sql$
      UPDATE volunteers v SET support_area_other = COALESCE(v.support_area_other, v.support_area)
       WHERE v.support_area IS NOT NULL
         AND v.support_area NOT IN ('awareness_community','event_organization','advisory_group','youth_leadership','other')
    $sql$;
    ALTER TABLE volunteers DROP CONSTRAINT IF EXISTS volunteers_support_area_chk;
    DROP INDEX IF EXISTS volunteers_support_area_idx;
    ALTER TABLE volunteers DROP COLUMN support_area;
  END IF;
END $$;
