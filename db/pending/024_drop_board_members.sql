-- 024: Drop the old board_members table. Board members now live in unit_members (Members tab), moved there by 023.
-- NOT applied yet: move this file into db/migrations only after checking that every affiliation's Members tab
-- shows its board members correctly. It refuses to run if any old board record was not moved.

DO $$
DECLARE
  missing int;
BEGIN
  IF to_regclass('board_members') IS NULL THEN
    RETURN;
  END IF;
  SELECT count(*) INTO missing FROM board_members b
  WHERE NOT EXISTS (SELECT 1 FROM unit_members um WHERE um.legacy_board_member_id = b.id);
  IF missing > 0 THEN
    RAISE EXCEPTION '% old board member(s) are not in the Members tab yet; nothing was dropped', missing;
  END IF;
END $$;

DROP TABLE IF EXISTS board_members;
DROP FUNCTION IF EXISTS board_members_read_only();
-- unit_members.legacy_board_member_id is kept: it records where each moved membership came from.
