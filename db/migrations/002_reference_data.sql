-- Default configuration (editable later in Settings).

INSERT INTO leadership_roles (name, level, max_active_per_unit, sort_order) VALUES
  ('Chapter Lead',         'chapter',     1,    10),
  ('Chapter Co-Lead',      'chapter',     NULL, 20),
  ('Sub-Chapter Lead',     'sub_chapter', 1,    30),
  ('Sub-Chapter Co-Lead',  'sub_chapter', NULL, 40),
  ('Coordinator',          'any',         NULL, 50)
ON CONFLICT DO NOTHING;

INSERT INTO app_settings (key, value) VALUES
  ('age_groups', '[
     {"label":"18–24","min":18,"max":24},
     {"label":"25–34","min":25,"max":34},
     {"label":"35–44","min":35,"max":44},
     {"label":"45–54","min":45,"max":54},
     {"label":"55+","min":55,"max":null}
   ]'::jsonb),
  ('organization', '{"name":"IHHN International Chapters"}'::jsonb)
ON CONFLICT (key) DO NOTHING;
