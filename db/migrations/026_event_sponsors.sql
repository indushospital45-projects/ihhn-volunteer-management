-- 026: Event sponsors become rows (like ticket categories): category, sponsor name and an optional amount.
-- "Total sponsorship" of an event is the sum of its sponsor amounts (in the event's currency).
--
-- Existing data: the old free-text events.sponsors ("one sponsor per line") is split into rows: every line, and
-- every comma-separated name within a line, becomes one sponsor with category "Other" and no amount. Duplicate
-- names within an event (case-insensitive) are kept once. The migration checks that every name was copied and
-- only then drops the old column (nothing else uses it).
-- scripts/migrate.mjs runs this whole file in ONE transaction.

CREATE TABLE IF NOT EXISTS event_sponsors (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id      uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  -- Title Sponsor, Platinum, Gold, Silver, Bronze, In-kind, Other … or any custom text
  category      text NOT NULL DEFAULT 'Other' CHECK (length(btrim(category)) BETWEEN 1 AND 60),
  sponsor_name  text NOT NULL CHECK (length(btrim(sponsor_name)) BETWEEN 1 AND 200),
  -- in the event's currency; optional (e.g. in-kind sponsors)
  amount        numeric(12,2) CHECK (amount IS NULL OR amount >= 0),
  sort_order    integer NOT NULL DEFAULT 0,
  notes         text CHECK (notes IS NULL OR length(btrim(notes)) BETWEEN 1 AND 500),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS event_sponsors_event_idx ON event_sponsors (event_id, sort_order);
-- no duplicate sponsor name within one event (case-insensitive)
CREATE UNIQUE INDEX IF NOT EXISTS event_sponsors_name_uq ON event_sponsors (event_id, lower(btrim(sponsor_name)));
DROP TRIGGER IF EXISTS event_sponsors_updated_at ON event_sponsors;
CREATE TRIGGER event_sponsors_updated_at BEFORE UPDATE ON event_sponsors FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DO $$
DECLARE
  expected int;
  copied int;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_schema = current_schema() AND table_name = 'events' AND column_name = 'sponsors') THEN
    RETURN;
  END IF;

  CREATE TEMP TABLE _old_sponsors ON COMMIT DROP AS
    SELECT DISTINCT ON (event_id, lower(name)) event_id, name, pos
      FROM (
        SELECT e.id AS event_id, left(btrim(part), 200) AS name, ord AS pos
          FROM events e,
               regexp_split_to_table(e.sponsors, E'[\\r\\n,]+') WITH ORDINALITY AS t(part, ord)
         WHERE e.sponsors IS NOT NULL AND btrim(part) <> ''
      ) x
     ORDER BY event_id, lower(name), pos;

  SELECT count(*) INTO expected FROM _old_sponsors;
  INSERT INTO event_sponsors (event_id, category, sponsor_name, amount, sort_order)
    SELECT event_id, 'Other', name, NULL, (row_number() OVER (PARTITION BY event_id ORDER BY pos)) * 10
      FROM _old_sponsors
    ON CONFLICT DO NOTHING;
  SELECT count(*) INTO copied FROM _old_sponsors o
   WHERE EXISTS (SELECT 1 FROM event_sponsors s WHERE s.event_id = o.event_id AND lower(btrim(s.sponsor_name)) = lower(btrim(o.name)));
  IF copied <> expected THEN
    RAISE EXCEPTION 'Only % of % old sponsor names were copied; nothing was changed', copied, expected;
  END IF;
  RAISE NOTICE '026: moved % sponsor name(s) from events.sponsors into event_sponsors', copied;

  ALTER TABLE events DROP COLUMN sponsors;
END $$;
