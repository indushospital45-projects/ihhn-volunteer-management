-- Official chapter names, display order, and the UK, UAE and Ireland chapters.
-- Each country has one main chapter; the chapter is matched by its country's ISO code.

ALTER TABLE chapters  ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 1000;
ALTER TABLE countries ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 1000;

CREATE TEMP TABLE official_chapters (iso text, country text, region text, chapter text, ord integer) ON COMMIT DROP;
INSERT INTO official_chapters VALUES
  ('US', 'United States',        'North America', 'Friends of Indus Hospital - US',          10),
  ('CA', 'Canada',               'North America', 'Indus Development Foundation - Canada',   20),
  ('GB', 'United Kingdom',       'Europe',        'Indus Health Network UK',                 30),
  ('AU', 'Australia',            'Oceania',       'Indus Health Australia',                  40),
  ('AE', 'United Arab Emirates', 'Middle East',   'Indus Hospital UAE',                      50),
  ('DE', 'Germany',              'Europe',        'Friends of Indus Hospital - Germany',     60),
  ('CH', 'Switzerland',          'Europe',        'Friends of Indus Hospital - Switzerland', 70),
  ('ES', 'Spain',                'Europe',        'Friends of Indus Hospital - Spain',       80),
  ('NO', 'Norway',               'Europe',        'Friends of Indus Hospital - Norway',      90),
  ('DK', 'Denmark',              'Europe',        'Friends of Indus Hospital - Denmark',    100),
  ('IE', 'Ireland',              'Europe',        'Friends of Indus Hospital - Ireland',    110),
  ('FI', 'Finland',              'Europe',        'Friends of Indus Hospital - Finland',    120),
  ('FR', 'France',               'Europe',        'Indus Health France',                    130),
  ('NL', 'Netherlands',          'Europe',        'Indus Health Netherlands',               140);

INSERT INTO countries (name, iso_code, region)
SELECT o.country, o.iso, o.region FROM official_chapters o
 WHERE NOT EXISTS (SELECT 1 FROM countries co WHERE co.iso_code = o.iso OR lower(co.name) = lower(o.country));

UPDATE countries co SET sort_order = o.ord
  FROM official_chapters o WHERE co.iso_code = o.iso OR lower(co.name) = lower(o.country);

-- Rename the existing chapter of each country (the first one, if a country somehow has several).
UPDATE chapters c SET name = o.chapter, sort_order = o.ord
  FROM official_chapters o JOIN countries co ON co.iso_code = o.iso OR lower(co.name) = lower(o.country)
 WHERE c.country_id = co.id
   AND c.id = (SELECT c2.id FROM chapters c2 WHERE c2.country_id = co.id ORDER BY c2.created_at LIMIT 1);

INSERT INTO chapters (country_id, name, sort_order)
SELECT co.id, o.chapter, o.ord
  FROM official_chapters o JOIN countries co ON co.iso_code = o.iso OR lower(co.name) = lower(o.country)
 WHERE NOT EXISTS (SELECT 1 FROM chapters c WHERE c.country_id = co.id);

CREATE INDEX IF NOT EXISTS chapters_sort_idx ON chapters (sort_order, name);
