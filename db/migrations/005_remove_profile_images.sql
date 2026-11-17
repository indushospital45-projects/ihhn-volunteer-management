-- Profile photos are no longer stored (keeps the database small and avoids holding personal photos).
-- Dropping the columns also drops their CHECK constraints. Neon's autovacuum reclaims the space over time.
ALTER TABLE board_members DROP COLUMN IF EXISTS photo_data;
ALTER TABLE board_members DROP COLUMN IF EXISTS photo_mime;
