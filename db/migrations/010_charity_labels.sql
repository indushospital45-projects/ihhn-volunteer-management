-- 010: "Main Chapter" is now called "Main Charity" and "Sub-Chapter" is now called "Chapter" on screen.
-- Table, column and API names are unchanged (chapters = main charities, sub_chapters = chapters).
-- Management role names are data, so the default roles are renamed here. Order matters because role
-- names are unique (case-insensitive): first free up "Chapter …", then rename "Sub-Chapter …".
-- A role is only renamed while it still has its default name; roles an admin renamed are left alone.

UPDATE leadership_roles SET name = 'Main Charity Lead'
 WHERE name = 'Chapter Lead' AND level = 'chapter'
   AND NOT EXISTS (SELECT 1 FROM leadership_roles WHERE lower(name) = 'main charity lead');

UPDATE leadership_roles SET name = 'Main Charity Co-Lead'
 WHERE name = 'Chapter Co-Lead' AND level = 'chapter'
   AND NOT EXISTS (SELECT 1 FROM leadership_roles WHERE lower(name) = 'main charity co-lead');

UPDATE leadership_roles SET name = 'Chapter Lead'
 WHERE name = 'Sub-Chapter Lead' AND level = 'sub_chapter'
   AND NOT EXISTS (SELECT 1 FROM leadership_roles WHERE lower(name) = 'chapter lead');

UPDATE leadership_roles SET name = 'Chapter Co-Lead'
 WHERE name = 'Sub-Chapter Co-Lead' AND level = 'sub_chapter'
   AND NOT EXISTS (SELECT 1 FROM leadership_roles WHERE lower(name) = 'chapter co-lead');
