-- 017: Event tagging for volunteers ("Events volunteered at"). A volunteer can be tagged on several events, each
-- with an optional "Role at event" (free text such as Ticket desk, Stage, Hospitality). Only adds a table:
-- no existing data is changed. Deleting an event or a volunteer removes its tags (ON DELETE CASCADE).

CREATE TABLE IF NOT EXISTS event_volunteers (
  event_id       uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  volunteer_id   uuid NOT NULL REFERENCES volunteers(id) ON DELETE CASCADE,
  role_at_event  text CHECK (role_at_event IS NULL OR length(btrim(role_at_event)) BETWEEN 1 AND 80),
  created_by     uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (event_id, volunteer_id)
);

-- The primary key already serves lookups by event_id; both ids get their own index as well.
CREATE INDEX IF NOT EXISTS event_volunteers_event_idx ON event_volunteers (event_id);
CREATE INDEX IF NOT EXISTS event_volunteers_volunteer_idx ON event_volunteers (volunteer_id);

-- Tag / untag audit entries are logged on the volunteer with changes.event_id; the event's History looks them up.
CREATE INDEX IF NOT EXISTS audit_event_tags_idx ON audit_logs ((changes->>'event_id')) WHERE entity_type = 'volunteer';
