-- 020: Volunteer categories ("Volunteer Categories", the first section of the volunteer form).
-- A volunteer chooses one or more categories (volunteer_category_links). Administrators manage the list in
-- Settings → Volunteer categories: add, rename, reorder, change the icon / colour, deactivate. A deactivated
-- category stays on the volunteers who have it but cannot be newly chosen.
-- Only adds tables: no existing data changes. Existing volunteers start without categories and are shown as
-- "Profile incomplete" until a category is chosen on their next edit.
-- scripts/migrate.mjs runs this whole file in ONE transaction.

CREATE TABLE IF NOT EXISTS volunteer_categories (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name         text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  description  text CHECK (description IS NULL OR length(btrim(description)) BETWEEN 1 AND 300),
  -- icon key (lib/category-style.ts maps it to a lucide icon) and colour key (a palette in the same file)
  icon         text NOT NULL DEFAULT 'tag' CHECK (icon ~ '^[a-z0-9-]{1,40}$'),
  colour       text NOT NULL DEFAULT 'slate' CHECK (colour ~ '^[a-z]{1,20}$'),
  sort_order   integer NOT NULL DEFAULT 100,
  is_active    boolean NOT NULL DEFAULT true,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS volunteer_categories_name_uq ON volunteer_categories (lower(name));
DROP TRIGGER IF EXISTS volunteer_categories_updated_at ON volunteer_categories;
CREATE TRIGGER volunteer_categories_updated_at BEFORE UPDATE ON volunteer_categories FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS volunteer_category_links (
  volunteer_id  uuid NOT NULL REFERENCES volunteers(id) ON DELETE CASCADE,
  -- a category that volunteers have cannot be deleted (deactivate it instead)
  category_id   uuid NOT NULL REFERENCES volunteer_categories(id) ON DELETE RESTRICT,
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (volunteer_id, category_id)
);
-- the primary key serves "categories of a volunteer"; this one serves the Category filter and counts
CREATE INDEX IF NOT EXISTS volunteer_category_links_category_idx ON volunteer_category_links (category_id, volunteer_id);

INSERT INTO volunteer_categories (name, description, icon, colour, sort_order) VALUES
  ('Event Management & Coordination',      'Gala planning, event logistics, registration, hospitality, guest coordination',           'calendar',       'orange',  10),
  ('Community Outreach & Engagement',      'Community networking, mosque outreach, health awareness, information booths',             'map-pin',        'green',   20),
  ('Marketing & Communications',           'Social media, graphic design, photography, videography, content writing, PR',             'megaphone',      'violet',  30),
  ('Fundraising & Donor Relations',        'Donor engagement, pledge follow-ups, fundraising campaigns, donor stewardship',           'heart',          'rose',    40),
  ('Healthcare Professionals',             'Doctors, nurses, pharmacists, healthcare educators, medical advisors',                    'stethoscope',    'teal',    50),
  ('Professional & Technical Services',    'IT, accounting, finance, legal, HR, data analysis, business consulting',                  'laptop',         'navy',    60),
  ('Corporate Relations & Partnerships',   'Corporate sponsorships, business networking, partnership development',                    'handshake',      'lime',    70),
  ('Youth & Student Volunteers',           'Student engagement, campus ambassadors, internships, youth initiatives',                  'graduation-cap', 'amber',   80),
  ('Administrative & Operational Support', 'Data entry, documentation, database management, office administration',                   'settings',       'cyan',    90),
  ('Education & Mentorship',               'Career guidance, student mentoring, professional development, workshops',                 'book-open',      'purple', 100),
  ('Research & Development',               'Research, data collection, impact assessment, report preparation',                        'search',         'emerald',110),
  ('Volunteer Recruitment & Management',   'Volunteer onboarding, recruitment, coordination, retention',                              'users',          'blue',   120)
ON CONFLICT DO NOTHING;
