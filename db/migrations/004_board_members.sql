-- Board members of each main chapter (the chapter organisation's board of directors / trustees).
-- Kept separate from volunteers: a board member does not have to be a registered volunteer.

CREATE TABLE board_members (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id      uuid NOT NULL REFERENCES chapters(id) ON DELETE RESTRICT,
  full_name       text NOT NULL,
  position        text NOT NULL,
  email           text,
  phone_code      text CHECK (phone_code IS NULL OR phone_code ~ '^\+[0-9]{1,4}$'),
  phone           text,
  city            text,
  profession      text,
  organization    text,
  linkedin_url    text,
  bio             text,
  expertise       text,
  term_start      date,
  term_end        date,
  status          text NOT NULL DEFAULT 'active' CHECK (status IN ('active','former')),
  sort_order      integer NOT NULL DEFAULT 100,
  notes           text,
  photo_mime      text CHECK (photo_mime IS NULL OR photo_mime IN ('image/png','image/jpeg','image/webp')),
  photo_data      text,
  created_by      uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_by      uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CHECK (term_end IS NULL OR term_start IS NULL OR term_end >= term_start),
  CHECK ((photo_mime IS NULL) = (photo_data IS NULL))
);
CREATE INDEX board_members_chapter_idx ON board_members (chapter_id, status, sort_order);
CREATE TRIGGER board_members_updated_at BEFORE UPDATE ON board_members FOR EACH ROW EXECUTE FUNCTION set_updated_at();
