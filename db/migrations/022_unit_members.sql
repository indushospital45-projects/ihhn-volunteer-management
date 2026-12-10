-- 022: Board / Executive / Non-Executive members for affiliations as well as chapters, in ONE table.
-- chapter_members (021) is renamed to unit_members; every existing row keeps its id and data and stays a
-- chapter-level membership. A row now belongs to exactly one unit:
--   chapter_id      = an affiliation (table chapters)   → affiliation-level membership
--   sub_chapter_id  = a chapter (table sub_chapters)    → chapter-level membership
-- (the same column names as every other table: chapters = affiliations, sub_chapters = chapters).
-- scripts/migrate.mjs runs this whole file in ONE transaction.

ALTER TABLE chapter_members RENAME TO unit_members;
ALTER INDEX chapter_members_pkey RENAME TO unit_members_pkey;
ALTER INDEX chapter_members_chapter_idx RENAME TO unit_members_sub_chapter_idx;
ALTER INDEX chapter_members_volunteer_idx RENAME TO unit_members_volunteer_idx;
ALTER TRIGGER chapter_members_updated_at ON unit_members RENAME TO unit_members_updated_at;

ALTER TABLE unit_members ADD COLUMN chapter_id uuid REFERENCES chapters(id) ON DELETE RESTRICT;
ALTER TABLE unit_members ALTER COLUMN sub_chapter_id DROP NOT NULL;
ALTER TABLE unit_members ADD CONSTRAINT unit_members_one_unit_chk CHECK ((chapter_id IS NULL) <> (sub_chapter_id IS NULL));

-- one active entry per volunteer + unit + member type, at each level (former entries are history and may repeat)
DROP INDEX IF EXISTS chapter_members_active_uq;
CREATE UNIQUE INDEX unit_members_active_sub_uq ON unit_members (volunteer_id, sub_chapter_id, member_type)
  WHERE status = 'active' AND sub_chapter_id IS NOT NULL;
CREATE UNIQUE INDEX unit_members_active_chapter_uq ON unit_members (volunteer_id, chapter_id, member_type)
  WHERE status = 'active' AND chapter_id IS NOT NULL;
CREATE INDEX unit_members_chapter_idx ON unit_members (chapter_id, member_type, status) WHERE chapter_id IS NOT NULL;
