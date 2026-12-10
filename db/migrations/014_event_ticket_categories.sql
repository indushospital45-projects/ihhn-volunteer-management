-- 014: Events can have several ticket categories (General, VIP, Family Table, …), each with its own price.
-- "Amount Received from Tickets" is now calculated as the sum of price × sold over the categories.
--
-- Existing data:
--  * each event's single ticket_price becomes a category "General" (sold = 0 unless it can be derived exactly);
--  * a ticket revenue entered by hand is kept: if it divides exactly by the price, it becomes the number sold;
--    otherwise it is appended to the event's admin notes so the amount is not lost. The old ticket_revenue
--    column is left in place (no longer used by the app); ticket_price is dropped after the copy.

CREATE TABLE IF NOT EXISTS event_ticket_categories (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id            uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  name                text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 80),
  price               numeric(12,2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  quantity_available  integer CHECK (quantity_available IS NULL OR quantity_available >= 0),
  quantity_sold       integer NOT NULL DEFAULT 0 CHECK (quantity_sold >= 0),
  sort_order          integer NOT NULL DEFAULT 0,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  CHECK (quantity_available IS NULL OR quantity_sold <= quantity_available)
);
CREATE UNIQUE INDEX IF NOT EXISTS event_ticket_categories_name_uq ON event_ticket_categories (event_id, lower(name));
CREATE INDEX IF NOT EXISTS event_ticket_categories_event_idx ON event_ticket_categories (event_id, sort_order);
DROP TRIGGER IF EXISTS event_ticket_categories_updated_at ON event_ticket_categories;
CREATE TRIGGER event_ticket_categories_updated_at BEFORE UPDATE ON event_ticket_categories
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
              WHERE table_schema = current_schema() AND table_name = 'events' AND column_name = 'ticket_price') THEN
    -- 1. "General" category from the single price
    EXECUTE $sql$
      INSERT INTO event_ticket_categories (event_id, name, price, quantity_sold, sort_order)
      SELECT e.id, 'General', e.ticket_price,
             CASE WHEN e.ticket_revenue IS NOT NULL AND e.ticket_price > 0
                       AND e.ticket_revenue = round(e.ticket_revenue / e.ticket_price) * e.ticket_price
                  THEN (e.ticket_revenue / e.ticket_price)::integer ELSE 0 END,
             10
        FROM events e
       WHERE e.ticket_price IS NOT NULL
         AND NOT EXISTS (SELECT 1 FROM event_ticket_categories c WHERE c.event_id = e.id)
    $sql$;
    -- 2. keep hand-entered ticket revenue that could not be turned into a number sold
    EXECUTE $sql$
      UPDATE events e
         SET admin_notes = concat_ws(E'\n\n', NULLIF(btrim(e.admin_notes), ''),
               'Amount received from tickets recorded before ticket categories: ' || e.currency || ' ' ||
               to_char(e.ticket_revenue, 'FM999,999,999,990.00'))
       WHERE e.ticket_revenue IS NOT NULL AND e.ticket_revenue > 0
         AND COALESCE((SELECT sum(c.price * c.quantity_sold) FROM event_ticket_categories c WHERE c.event_id = e.id), 0) <> e.ticket_revenue
    $sql$;
    ALTER TABLE events DROP COLUMN ticket_price;
  END IF;
END $$;
