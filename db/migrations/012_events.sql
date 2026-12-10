-- 012: Events held by a Chapter (table sub_chapters). chapter_id (the main charity) is stored for scoping and is
-- kept consistent with sub_chapter_id by the same trigger used by volunteers / tasks. Only adds a table.

CREATE TABLE IF NOT EXISTS events (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id             uuid NOT NULL REFERENCES chapters(id) ON DELETE RESTRICT,
  sub_chapter_id         uuid NOT NULL REFERENCES sub_chapters(id) ON DELETE RESTRICT,
  event_name             text NOT NULL CHECK (length(trim(event_name)) > 0),
  event_date             date,
  venue                  text,
  currency               text NOT NULL DEFAULT 'USD' CHECK (currency ~ '^[A-Z]{3}$'),
  ticket_price           numeric(12,2) CHECK (ticket_price IS NULL OR ticket_price >= 0),
  celebrity_guests       text,
  venue_capacity         integer CHECK (venue_capacity IS NULL OR venue_capacity >= 0),
  total_attended         integer CHECK (total_attended IS NULL OR total_attended >= 0),
  amount_pledged         numeric(12,2) CHECK (amount_pledged IS NULL OR amount_pledged >= 0),
  funds_collected        numeric(12,2) CHECK (funds_collected IS NULL OR funds_collected >= 0),
  funds_collected_as_of  date,
  ticket_revenue         numeric(12,2) CHECK (ticket_revenue IS NULL OR ticket_revenue >= 0),
  sponsors               text,
  admin_notes            text,
  created_by             uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_by             uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at             timestamptz NOT NULL DEFAULT now(),
  updated_at             timestamptz NOT NULL DEFAULT now()
);
-- total_attended > venue_capacity is allowed on purpose (override with a reason in admin notes, checked by the API).

CREATE INDEX IF NOT EXISTS events_chapter_idx ON events (chapter_id);
CREATE INDEX IF NOT EXISTS events_sub_idx ON events (sub_chapter_id);
CREATE INDEX IF NOT EXISTS events_date_idx ON events (event_date);

DROP TRIGGER IF EXISTS events_updated_at ON events;
CREATE TRIGGER events_updated_at BEFORE UPDATE ON events FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS events_unit_check ON events;
CREATE TRIGGER events_unit_check BEFORE INSERT OR UPDATE ON events FOR EACH ROW EXECUTE FUNCTION check_unit_consistency();

-- Moving a chapter to another main charity also moves its events (same function as in 001, plus events).
CREATE OR REPLACE FUNCTION cascade_sub_chapter_move() RETURNS trigger AS $$
BEGIN
  IF NEW.chapter_id IS DISTINCT FROM OLD.chapter_id THEN
    UPDATE volunteers             SET chapter_id = NEW.chapter_id WHERE sub_chapter_id = NEW.id;
    UPDATE tasks                  SET chapter_id = NEW.chapter_id WHERE sub_chapter_id = NEW.id;
    UPDATE leadership_assignments SET chapter_id = NEW.chapter_id WHERE sub_chapter_id = NEW.id;
    UPDATE program_associations   SET chapter_id = NEW.chapter_id WHERE sub_chapter_id = NEW.id;
    UPDATE events                 SET chapter_id = NEW.chapter_id WHERE sub_chapter_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
