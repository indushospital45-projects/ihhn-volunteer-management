-- Countries are removed: each country is represented by exactly one main chapter (FOIH US, Indus Canada, …),
-- so the hierarchy is now chapters -> sub_chapters -> volunteers / leadership / programs / tasks.
--
-- Only the country link is removed. Every chapter, sub-chapter, volunteer, task, leadership, program and
-- board record is kept unchanged. Chapter names stay unique (chapters_name_uq is not touched).
--
-- scripts/migrate.mjs runs this whole file in ONE transaction (BEGIN … COMMIT, ROLLBACK on any error),
-- so there is no BEGIN/COMMIT here. If you ever run it by hand in the Neon SQL editor, wrap it in
-- BEGIN; … COMMIT; yourself.
-- Before running: create a backup branch in Neon (Branches -> Create branch).

-- 1) indexes that depend on chapters.country_id
DROP INDEX IF EXISTS chapters_country_idx;

-- 2) foreign key chapters.country_id -> countries(id) (default name from 001_initial_schema.sql)
ALTER TABLE IF EXISTS chapters DROP CONSTRAINT IF EXISTS chapters_country_id_fkey;

-- 3) the column itself
ALTER TABLE IF EXISTS chapters DROP COLUMN IF EXISTS country_id;

-- 4) the countries table (its trigger and unique index are dropped with it).
--    No CASCADE: if anything unexpected still depends on it, the migration fails and nothing changes.
DROP TABLE IF EXISTS countries;
