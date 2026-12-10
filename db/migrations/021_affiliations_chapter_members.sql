-- 021: "Main Charity" is now called "Affiliation" on screen, and chapters get Board / Executive / Non-Executive members.
-- Table, column and API names are unchanged (chapters = affiliations, sub_chapters = chapters).
-- scripts/migrate.mjs runs this whole file in ONE transaction. No existing data is removed.

-- ---------- management role names (data, so renamed here) ----------
-- Only roles that still have their default name are renamed; roles an admin renamed are left alone.
UPDATE leadership_roles SET name = 'Affiliation Lead'
 WHERE name = 'Main Charity Lead'
   AND NOT EXISTS (SELECT 1 FROM leadership_roles WHERE lower(name) = 'affiliation lead');

UPDATE leadership_roles SET name = 'Affiliation Co-Lead'
 WHERE name = 'Main Charity Co-Lead'
   AND NOT EXISTS (SELECT 1 FROM leadership_roles WHERE lower(name) = 'affiliation co-lead');

-- ---------- chapter members ----------
-- One row per membership of a volunteer in a chapter (table sub_chapters) as a Board, Executive or Non-Executive
-- member. The affiliation is read through sub_chapters, so moving a chapter to another affiliation keeps its members.
-- Ending a membership keeps the row as history (status 'former', with an end date).
CREATE TABLE IF NOT EXISTS chapter_members (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sub_chapter_id  uuid NOT NULL REFERENCES sub_chapters(id) ON DELETE RESTRICT,
  volunteer_id    uuid NOT NULL REFERENCES volunteers(id) ON DELETE RESTRICT,
  member_type     text NOT NULL CHECK (member_type IN ('board', 'executive', 'non_executive')),
  position        text CHECK (position IS NULL OR length(btrim(position)) BETWEEN 1 AND 120),
  start_date      date,
  end_date        date,
  status          text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'former')),
  notes           text CHECK (notes IS NULL OR length(btrim(notes)) BETWEEN 1 AND 2000),
  created_by      uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_by      uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date)
);

-- one active entry per volunteer + chapter + member type (former entries are history and may repeat)
CREATE UNIQUE INDEX IF NOT EXISTS chapter_members_active_uq
  ON chapter_members (volunteer_id, sub_chapter_id, member_type) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS chapter_members_chapter_idx ON chapter_members (sub_chapter_id, member_type, status);
CREATE INDEX IF NOT EXISTS chapter_members_volunteer_idx ON chapter_members (volunteer_id, status);

DROP TRIGGER IF EXISTS chapter_members_updated_at ON chapter_members;
CREATE TRIGGER chapter_members_updated_at BEFORE UPDATE ON chapter_members FOR EACH ROW EXECUTE FUNCTION set_updated_at();
