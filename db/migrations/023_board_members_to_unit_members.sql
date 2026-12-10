-- 023: Move the old affiliation "Board Members" list (table board_members) into the shared Members tab
-- (table unit_members) as member_type 'board' at affiliation level, so there is only one place for board members.
--
-- * Every board member becomes a membership linked to a volunteer. The volunteer is found, in this order, by:
--     1. an earlier run of this migration (unit_members.legacy_board_member_id),
--     2. email, case-insensitive,
--     3. exact name (case-insensitive) + the same phone digits.
--   Otherwise a minimal volunteer is created in that affiliation. It has no categories, so the app shows it as
--   "Profile incomplete". A person listed on several boards becomes one volunteer with several memberships.
-- * An email that two different people share in the old list stays only with the person whose name fits it
--   (e.g. maryam.mirza… → Maryam Mirza); the other person is matched or created without that email, with a note.
-- * A suffix such as ", MD." is taken off the name and kept as "Title: MD" in the membership notes.
-- * Kept: position, term start/end (→ start/end date), status, notes, created/updated date and by.
--   Organization, LinkedIn and bio go into the membership notes (max 2000 characters). City, profession and
--   expertise (→ skills) fill only EMPTY fields of the volunteer; nothing existing is overwritten.
-- * board_members is NOT dropped. It is made read-only by a trigger; 024_drop_board_members.sql drops it later.
-- * Safe to run twice: rows already moved are skipped. A summary is printed (RAISE NOTICE) and written to the
--   audit log.

ALTER TABLE unit_members ADD COLUMN IF NOT EXISTS legacy_board_member_id uuid;
CREATE UNIQUE INDEX IF NOT EXISTS unit_members_legacy_board_uq ON unit_members (legacy_board_member_id)
  WHERE legacy_board_member_id IS NOT NULL;

DO $$
DECLARE
  b              record;
  clean_name     text;
  title          text;
  email_ok       boolean;
  email_note     text;
  vid            uuid;
  how            text;
  member_notes   text;
  digits         text;
  n_total        int := 0;
  n_already      int := 0;
  n_moved        int := 0;
  n_by_email     int := 0;
  n_by_phone     int := 0;
  n_created      int := 0;
  n_reused       int := 0;  -- matched a volunteer created earlier in this run (same person on another board)
  skipped        text[] := '{}';
  created_ids    uuid[] := '{}';
BEGIN
  FOR b IN
    SELECT bm.*, c.name AS affiliation_name
    FROM board_members bm JOIN chapters c ON c.id = bm.chapter_id
    ORDER BY c.name, bm.sort_order, bm.created_at, bm.id
  LOOP
    n_total := n_total + 1;

    -- 1. already moved by an earlier run
    IF EXISTS (SELECT 1 FROM unit_members WHERE legacy_board_member_id = b.id) THEN
      n_already := n_already + 1;
      CONTINUE;
    END IF;

    -- name without a trailing title such as ", MD." / ", PhD"
    clean_name := regexp_replace(btrim(b.full_name), '\s+', ' ', 'g');
    title := NULL;
    IF clean_name ~ ',\s*[A-Za-z.]{1,10}$' THEN
      title := rtrim(substring(clean_name from ',\s*([A-Za-z.]{1,10})$'), '.');
      clean_name := btrim(regexp_replace(clean_name, ',\s*[A-Za-z.]{1,10}$', ''));
    END IF;
    IF clean_name = '' THEN
      skipped := skipped || format('%s (%s): empty name', b.full_name, b.affiliation_name);
      CONTINUE;
    END IF;

    -- is this email shared with a differently named person in the old list? Then only the one whose name fits
    -- the email (first.last…@) keeps it.
    email_ok := NULLIF(btrim(b.email), '') IS NOT NULL;
    email_note := NULL;
    IF email_ok AND EXISTS (
      SELECT 1 FROM board_members o
      WHERE o.id <> b.id AND lower(btrim(o.email)) = lower(btrim(b.email))
        AND lower(regexp_replace(btrim(regexp_replace(o.full_name, ',\s*[A-Za-z.]{1,10}$', '')), '\s+', ' ', 'g')) <> lower(clean_name)
    ) THEN
      IF position(lower(replace(clean_name, ' ', '.')) IN lower(split_part(btrim(b.email), '@', 1))) = 0 THEN
        email_ok := false;
        email_note := format('The old board record had the email %s, which belongs to another person; it was not copied.', btrim(b.email));
      END IF;
    END IF;

    digits := NULLIF(regexp_replace(COALESCE(b.phone, ''), '[^0-9]', '', 'g'), '');

    -- 2. email
    vid := NULL;
    IF email_ok THEN
      SELECT v.id INTO vid FROM volunteers v WHERE lower(v.email) = lower(btrim(b.email)) LIMIT 1;
      IF vid IS NOT NULL THEN how := 'email'; END IF;
    END IF;
    -- 3. exact name + phone
    IF vid IS NULL AND digits IS NOT NULL THEN
      SELECT v.id INTO vid FROM volunteers v
      WHERE lower(btrim(v.full_name)) IN (lower(clean_name), lower(btrim(b.full_name)))
        AND regexp_replace(COALESCE(v.phone, ''), '[^0-9]', '', 'g') = digits
      ORDER BY v.created_at LIMIT 1;
      IF vid IS NOT NULL THEN how := 'phone'; END IF;
    END IF;

    BEGIN
      IF vid IS NULL THEN
        -- 4. minimal new volunteer in the affiliation (no categories → "Profile incomplete")
        INSERT INTO volunteers (full_name, email, phone_code, phone, chapter_id, city, profession, skills, status, notes,
                                created_by, updated_by, created_at)
        VALUES (clean_name, CASE WHEN email_ok THEN btrim(b.email) END, b.phone_code, NULLIF(btrim(b.phone), ''), b.chapter_id,
                NULLIF(btrim(b.city), ''), NULLIF(btrim(b.profession), ''), NULLIF(btrim(b.expertise), ''),
                CASE WHEN b.status = 'former' THEN 'inactive' ELSE 'active' END,
                'Created from the old Board Members list of ' || b.affiliation_name || ' (migration 023). Profile incomplete: please add the missing details.',
                b.created_by, b.updated_by, b.created_at)
        RETURNING id INTO vid;
        how := 'created';
        created_ids := created_ids || vid;
      ELSE
        IF vid = ANY (created_ids) THEN how := 'reused'; END IF;
        -- fill only empty fields; nothing is overwritten
        UPDATE volunteers SET
          city       = COALESCE(NULLIF(btrim(city), ''), NULLIF(btrim(b.city), '')),
          profession = COALESCE(NULLIF(btrim(profession), ''), NULLIF(btrim(b.profession), '')),
          skills     = COALESCE(NULLIF(btrim(skills), ''), NULLIF(btrim(b.expertise), ''))
        WHERE id = vid
          AND ((NULLIF(btrim(city), '') IS NULL AND NULLIF(btrim(b.city), '') IS NOT NULL)
            OR (NULLIF(btrim(profession), '') IS NULL AND NULLIF(btrim(b.profession), '') IS NOT NULL)
            OR (NULLIF(btrim(skills), '') IS NULL AND NULLIF(btrim(b.expertise), '') IS NOT NULL));
      END IF;

      IF b.status = 'active' AND EXISTS (
        SELECT 1 FROM unit_members um WHERE um.volunteer_id = vid AND um.chapter_id = b.chapter_id
          AND um.member_type = 'board' AND um.status = 'active'
      ) THEN
        RAISE EXCEPTION 'already an active board member of this affiliation';
      END IF;

      member_notes := NULLIF(left(concat_ws(E'\n',
        NULLIF(btrim(b.notes), ''),
        CASE WHEN title IS NOT NULL THEN 'Title: ' || title END,
        CASE WHEN NULLIF(btrim(b.organization), '') IS NOT NULL THEN 'Organization: ' || btrim(b.organization) END,
        CASE WHEN NULLIF(btrim(b.linkedin_url), '') IS NOT NULL THEN 'LinkedIn: ' || btrim(b.linkedin_url) END,
        CASE WHEN NULLIF(btrim(b.bio), '') IS NOT NULL THEN 'Bio: ' || btrim(b.bio) END,
        email_note), 2000), '');

      INSERT INTO unit_members (chapter_id, sub_chapter_id, volunteer_id, member_type, position, start_date, end_date,
                                status, notes, created_by, updated_by, created_at, updated_at, legacy_board_member_id)
      VALUES (b.chapter_id, NULL, vid, 'board', NULLIF(left(btrim(b.position), 120), ''), b.term_start, b.term_end,
              b.status, member_notes, b.created_by, b.updated_by, b.created_at, b.updated_at, b.id);

      INSERT INTO audit_logs (action, entity_type, entity_id, chapter_id, summary, changes)
      VALUES ('create', 'affiliation_member', (SELECT id::text FROM unit_members WHERE legacy_board_member_id = b.id),
              b.chapter_id,
              left(format('Moved board member %s (%s) of %s from the old Board Members list', clean_name, b.position, b.affiliation_name), 500),
              jsonb_build_object('legacy_board_member_id', b.id, 'volunteer_id', vid, 'linked_by', how));

      n_moved := n_moved + 1;
      CASE how
        WHEN 'email' THEN n_by_email := n_by_email + 1;
        WHEN 'phone' THEN n_by_phone := n_by_phone + 1;
        WHEN 'created' THEN n_created := n_created + 1;
        ELSE n_reused := n_reused + 1;
      END CASE;
    EXCEPTION WHEN OTHERS THEN
      -- the volunteer insert/update of this row is rolled back too
      skipped := skipped || format('%s (%s): %s', b.full_name, b.affiliation_name, SQLERRM);
    END;
  END LOOP;

  RAISE NOTICE '--- Board members → Members tab ---';
  RAISE NOTICE 'Old board records:                      %', n_total;
  RAISE NOTICE 'Already moved by an earlier run:        %', n_already;
  RAISE NOTICE 'Moved now:                              %', n_moved;
  RAISE NOTICE '  linked to existing volunteer (email): %', n_by_email;
  RAISE NOTICE '  linked to existing volunteer (name + phone): %', n_by_phone;
  RAISE NOTICE '  new volunteers created:               %', n_created;
  RAISE NOTICE '  same person on another board (reused new volunteer): %', n_reused;
  RAISE NOTICE 'Not moved:                              %', COALESCE(array_length(skipped, 1), 0);
  FOR i IN 1 .. COALESCE(array_length(skipped, 1), 0) LOOP
    RAISE NOTICE '  - %', skipped[i];
  END LOOP;

  IF n_moved > 0 OR COALESCE(array_length(skipped, 1), 0) > 0 THEN
    INSERT INTO audit_logs (action, entity_type, summary, changes)
    VALUES ('import', 'board_member',
            format('Migration 023: moved %s of %s old board members to the Members tab (%s by email, %s by name + phone, %s new volunteers, %s reused); %s not moved',
                   n_moved, n_total, n_by_email, n_by_phone, n_created, n_reused, COALESCE(array_length(skipped, 1), 0)),
            jsonb_build_object('not_moved', to_jsonb(skipped)));
  END IF;
END $$;

-- The old table is kept for checking only: block every change to it until 024 drops it.
CREATE OR REPLACE FUNCTION board_members_read_only() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'board_members is read-only: board members are now kept in the Members tab (unit_members)';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS board_members_read_only ON board_members;
CREATE TRIGGER board_members_read_only BEFORE INSERT OR UPDATE OR DELETE ON board_members
  FOR EACH ROW EXECUTE FUNCTION board_members_read_only();
DROP TRIGGER IF EXISTS board_members_read_only_truncate ON board_members;
CREATE TRIGGER board_members_read_only_truncate BEFORE TRUNCATE ON board_members
  FOR EACH STATEMENT EXECUTE FUNCTION board_members_read_only();
