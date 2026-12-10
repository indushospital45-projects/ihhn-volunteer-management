-- 018: Volunteer star ratings (1–5 whole stars). Internal: hidden from Viewer / read-only users.
-- Adds a history table (volunteer_ratings) and three cached columns on volunteers that a trigger keeps in step
-- with the history, so lists can filter and sort by rating without aggregating. No existing data is changed:
-- every volunteer starts as "Not rated yet" (current_rating NULL, rating_count 0).

CREATE TABLE IF NOT EXISTS volunteer_ratings (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  volunteer_id  uuid NOT NULL REFERENCES volunteers(id) ON DELETE CASCADE,
  rating        smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment       text CHECK (comment IS NULL OR length(btrim(comment)) BETWEEN 1 AND 1000),
  -- which event the rating is for (optional); the rating is kept if the event is deleted
  event_id      uuid REFERENCES events(id) ON DELETE SET NULL,
  rated_by      uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS volunteer_ratings_volunteer_idx ON volunteer_ratings (volunteer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS volunteer_ratings_event_idx ON volunteer_ratings (event_id, volunteer_id, created_at DESC) WHERE event_id IS NOT NULL;

-- Cached values: displayed rating = most recent rating; plus the average and number of ratings.
ALTER TABLE volunteers ADD COLUMN IF NOT EXISTS current_rating smallint CHECK (current_rating IS NULL OR current_rating BETWEEN 1 AND 5);
ALTER TABLE volunteers ADD COLUMN IF NOT EXISTS average_rating numeric(3,2);
ALTER TABLE volunteers ADD COLUMN IF NOT EXISTS rating_count integer NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS volunteers_current_rating_idx ON volunteers (current_rating);

CREATE OR REPLACE FUNCTION refresh_volunteer_rating(vid uuid) RETURNS void AS $$
  UPDATE volunteers v SET
    current_rating = (SELECT r.rating FROM volunteer_ratings r WHERE r.volunteer_id = vid ORDER BY r.created_at DESC, r.id DESC LIMIT 1),
    average_rating = (SELECT round(avg(r.rating), 2) FROM volunteer_ratings r WHERE r.volunteer_id = vid),
    rating_count   = (SELECT count(*) FROM volunteer_ratings r WHERE r.volunteer_id = vid)
  WHERE v.id = vid;
$$ LANGUAGE sql;

CREATE OR REPLACE FUNCTION volunteer_ratings_sync() RETURNS trigger AS $$
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    PERFORM refresh_volunteer_rating(OLD.volunteer_id);
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') AND (TG_OP = 'INSERT' OR NEW.volunteer_id <> OLD.volunteer_id OR NEW.rating <> OLD.rating) THEN
    PERFORM refresh_volunteer_rating(NEW.volunteer_id);
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS volunteer_ratings_sync ON volunteer_ratings;
CREATE TRIGGER volunteer_ratings_sync AFTER INSERT OR UPDATE OR DELETE ON volunteer_ratings
  FOR EACH ROW EXECUTE FUNCTION volunteer_ratings_sync();

-- A rating is not an edit of the volunteer's record: keep "Last updated" unchanged when only the cached rating
-- columns change. Every other update still sets updated_at, exactly as set_updated_at() did before.
CREATE OR REPLACE FUNCTION volunteers_set_updated_at() RETURNS trigger AS $$
BEGIN
  IF (NEW.current_rating, NEW.average_rating, NEW.rating_count) IS DISTINCT FROM (OLD.current_rating, OLD.average_rating, OLD.rating_count)
     AND (to_jsonb(NEW) - ARRAY['current_rating', 'average_rating', 'rating_count', 'updated_at'])
         = (to_jsonb(OLD) - ARRAY['current_rating', 'average_rating', 'rating_count', 'updated_at']) THEN
    NEW.updated_at := OLD.updated_at;
  ELSE
    NEW.updated_at := now();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS volunteers_updated_at ON volunteers;
CREATE TRIGGER volunteers_updated_at BEFORE UPDATE ON volunteers FOR EACH ROW EXECUTE FUNCTION volunteers_set_updated_at();

-- Rating audit entries (entity_type 'volunteer_rating') are looked up by volunteer.
CREATE INDEX IF NOT EXISTS audit_volunteer_ratings_idx ON audit_logs ((changes->>'volunteer_id')) WHERE entity_type = 'volunteer_rating';
