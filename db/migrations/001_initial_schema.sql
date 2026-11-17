-- =====================================================================
-- IHHN Volunteer Management System - initial schema
-- Hierarchy: countries -> chapters -> sub_chapters -> volunteers / tasks
-- =====================================================================

-- ---------- helper: updated_at -------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ---------- users & sessions ---------------------------------------
CREATE TABLE users (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email                 text NOT NULL,
  name                  text NOT NULL,
  password_hash         text NOT NULL,
  role                  text NOT NULL CHECK (role IN ('super_admin','global_admin','chapter_lead','sub_chapter_lead','viewer')),
  is_active             boolean NOT NULL DEFAULT true,
  must_change_password  boolean NOT NULL DEFAULT false,
  failed_login_count    integer NOT NULL DEFAULT 0,
  locked_until          timestamptz,
  last_login_at         timestamptz,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_uq ON users (lower(email));
CREATE TRIGGER users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE sessions (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  text NOT NULL UNIQUE,
  expires_at  timestamptz NOT NULL,
  ip          text,
  user_agent  text,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user_idx ON sessions (user_id);
CREATE INDEX sessions_expires_idx ON sessions (expires_at);

-- ---------- organisation hierarchy ---------------------------------
CREATE TABLE countries (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL,
  iso_code    text CHECK (iso_code IS NULL OR iso_code ~ '^[A-Z]{2}$'),
  region      text,
  is_active   boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX countries_name_uq ON countries (lower(name));
CREATE TRIGGER countries_updated_at BEFORE UPDATE ON countries FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE chapters (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  country_id       uuid NOT NULL REFERENCES countries(id) ON DELETE RESTRICT,
  name             text NOT NULL,
  description      text,
  email            text,
  phone            text,
  website          text,
  established_year integer CHECK (established_year IS NULL OR established_year BETWEEN 1900 AND 2100),
  is_active        boolean NOT NULL DEFAULT true,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX chapters_name_uq ON chapters (lower(name));
CREATE INDEX chapters_country_idx ON chapters (country_id);
CREATE TRIGGER chapters_updated_at BEFORE UPDATE ON chapters FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE sub_chapters (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id       uuid NOT NULL REFERENCES chapters(id) ON DELETE RESTRICT,
  name             text NOT NULL,
  city             text,
  description      text,
  email            text,
  phone            text,
  established_year integer CHECK (established_year IS NULL OR established_year BETWEEN 1900 AND 2100),
  is_active        boolean NOT NULL DEFAULT true,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX sub_chapters_name_uq ON sub_chapters (chapter_id, lower(name));
CREATE INDEX sub_chapters_chapter_idx ON sub_chapters (chapter_id);
CREATE TRIGGER sub_chapters_updated_at BEFORE UPDATE ON sub_chapters FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Rows that carry both chapter_id and sub_chapter_id must be consistent.
CREATE OR REPLACE FUNCTION check_unit_consistency() RETURNS trigger AS $$
BEGIN
  IF NEW.sub_chapter_id IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM sub_chapters s WHERE s.id = NEW.sub_chapter_id AND s.chapter_id = NEW.chapter_id) THEN
    RAISE EXCEPTION 'Sub-chapter % does not belong to chapter %', NEW.sub_chapter_id, NEW.chapter_id
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ---------- user scopes (which chapters / sub-chapters a user may access)
CREATE TABLE user_scopes (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  chapter_id      uuid REFERENCES chapters(id) ON DELETE CASCADE,
  sub_chapter_id  uuid REFERENCES sub_chapters(id) ON DELETE CASCADE,
  created_at      timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(chapter_id, sub_chapter_id) = 1)
);
CREATE UNIQUE INDEX user_scopes_chapter_uq ON user_scopes (user_id, chapter_id) WHERE chapter_id IS NOT NULL;
CREATE UNIQUE INDEX user_scopes_sub_uq ON user_scopes (user_id, sub_chapter_id) WHERE sub_chapter_id IS NOT NULL;

-- ---------- volunteers ---------------------------------------------
CREATE SEQUENCE volunteer_code_seq START 1;

CREATE TABLE volunteers (
  id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  volunteer_code           text NOT NULL UNIQUE DEFAULT ('VOL-' || lpad(nextval('volunteer_code_seq')::text, 5, '0')),
  full_name                text NOT NULL,
  email                    text,
  phone_code               text CHECK (phone_code IS NULL OR phone_code ~ '^\+[0-9]{1,4}$'),
  phone                    text,
  chapter_id               uuid NOT NULL REFERENCES chapters(id) ON DELETE RESTRICT,
  sub_chapter_id           uuid REFERENCES sub_chapters(id) ON DELETE RESTRICT,
  city                     text,
  designation              text,
  profession               text,
  date_of_birth            date CHECK (date_of_birth IS NULL OR date_of_birth > DATE '1900-01-01'),
  start_date               date,
  status                   text NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive','on_leave')),
  onboarding_status        text NOT NULL DEFAULT 'not_started' CHECK (onboarding_status IN ('completed','in_progress','not_started')),
  skills                   text,
  current_responsibilities text,
  notes                    text,
  created_by               uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_by               uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at               timestamptz NOT NULL DEFAULT now(),
  updated_at               timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX volunteers_email_uq ON volunteers (lower(email)) WHERE email IS NOT NULL;
CREATE INDEX volunteers_chapter_idx ON volunteers (chapter_id);
CREATE INDEX volunteers_sub_idx ON volunteers (sub_chapter_id);
CREATE INDEX volunteers_status_idx ON volunteers (status);
CREATE INDEX volunteers_name_idx ON volunteers (lower(full_name));
CREATE TRIGGER volunteers_updated_at BEFORE UPDATE ON volunteers FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER volunteers_unit_check BEFORE INSERT OR UPDATE ON volunteers FOR EACH ROW EXECUTE FUNCTION check_unit_consistency();

-- ---------- leadership ---------------------------------------------
CREATE TABLE leadership_roles (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name                 text NOT NULL,
  level                text NOT NULL CHECK (level IN ('chapter','sub_chapter','any')),
  max_active_per_unit  integer CHECK (max_active_per_unit IS NULL OR max_active_per_unit > 0),
  sort_order           integer NOT NULL DEFAULT 0,
  is_active            boolean NOT NULL DEFAULT true,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX leadership_roles_name_uq ON leadership_roles (lower(name));
CREATE TRIGGER leadership_roles_updated_at BEFORE UPDATE ON leadership_roles FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE leadership_assignments (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  volunteer_id    uuid NOT NULL REFERENCES volunteers(id) ON DELETE RESTRICT,
  role_id         uuid NOT NULL REFERENCES leadership_roles(id) ON DELETE RESTRICT,
  chapter_id      uuid NOT NULL REFERENCES chapters(id) ON DELETE RESTRICT,
  sub_chapter_id  uuid REFERENCES sub_chapters(id) ON DELETE RESTRICT,
  start_date      date NOT NULL DEFAULT current_date,
  end_date        date,
  status          text NOT NULL DEFAULT 'active' CHECK (status IN ('active','ended')),
  notes           text,
  created_by      uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CHECK (end_date IS NULL OR end_date >= start_date),
  CHECK (status = 'active' OR end_date IS NOT NULL)
);
CREATE INDEX leadership_volunteer_idx ON leadership_assignments (volunteer_id);
CREATE INDEX leadership_unit_idx ON leadership_assignments (chapter_id, sub_chapter_id);
CREATE INDEX leadership_status_idx ON leadership_assignments (status);
-- the same person cannot hold the same active role twice in the same unit
CREATE UNIQUE INDEX leadership_active_uq ON leadership_assignments
  (volunteer_id, role_id, chapter_id, COALESCE(sub_chapter_id, '00000000-0000-0000-0000-000000000000'::uuid))
  WHERE status = 'active';
CREATE TRIGGER leadership_updated_at BEFORE UPDATE ON leadership_assignments FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER leadership_unit_check BEFORE INSERT OR UPDATE ON leadership_assignments FOR EACH ROW EXECUTE FUNCTION check_unit_consistency();

-- ---------- programs -----------------------------------------------
CREATE TABLE programs (
  id                        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name                      text NOT NULL,
  description               text,
  status                    text NOT NULL DEFAULT 'active' CHECK (status IN ('planned','active','paused','completed')),
  start_date                date,
  end_date                  date,
  coordinator_volunteer_id  uuid REFERENCES volunteers(id) ON DELETE SET NULL,
  notes                     text,
  is_archived               boolean NOT NULL DEFAULT false,
  created_by                uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at                timestamptz NOT NULL DEFAULT now(),
  updated_at                timestamptz NOT NULL DEFAULT now(),
  CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date)
);
CREATE UNIQUE INDEX programs_name_uq ON programs (lower(name));
CREATE TRIGGER programs_updated_at BEFORE UPDATE ON programs FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE program_associations (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id      uuid NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  chapter_id      uuid NOT NULL REFERENCES chapters(id) ON DELETE RESTRICT,
  sub_chapter_id  uuid REFERENCES sub_chapters(id) ON DELETE RESTRICT,
  start_date      date,
  end_date        date,
  is_active       boolean NOT NULL DEFAULT true,
  notes           text,
  created_by      uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX program_assoc_uq ON program_associations
  (program_id, chapter_id, COALESCE(sub_chapter_id, '00000000-0000-0000-0000-000000000000'::uuid));
CREATE INDEX program_assoc_unit_idx ON program_associations (chapter_id, sub_chapter_id);
CREATE TRIGGER program_assoc_updated_at BEFORE UPDATE ON program_associations FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER program_assoc_unit_check BEFORE INSERT OR UPDATE ON program_associations FOR EACH ROW EXECUTE FUNCTION check_unit_consistency();

CREATE TABLE volunteer_programs (
  volunteer_id  uuid NOT NULL REFERENCES volunteers(id) ON DELETE CASCADE,
  program_id    uuid NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (volunteer_id, program_id)
);
CREATE INDEX volunteer_programs_program_idx ON volunteer_programs (program_id);

-- ---------- tasks --------------------------------------------------
CREATE TABLE tasks (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title           text NOT NULL,
  description     text,
  chapter_id      uuid NOT NULL REFERENCES chapters(id) ON DELETE RESTRICT,
  sub_chapter_id  uuid REFERENCES sub_chapters(id) ON DELETE RESTRICT,
  program_id      uuid REFERENCES programs(id) ON DELETE SET NULL,
  priority        text NOT NULL DEFAULT 'medium' CHECK (priority IN ('low','medium','high','urgent')),
  status          text NOT NULL DEFAULT 'todo' CHECK (status IN ('todo','in_progress','blocked','completed','cancelled')),
  progress        integer NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  start_date      date,
  due_date        date,
  completed_at    timestamptz,
  assigned_by     uuid REFERENCES users(id) ON DELETE SET NULL,
  created_by      uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_by      uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CHECK (due_date IS NULL OR start_date IS NULL OR due_date >= start_date)
);
CREATE INDEX tasks_unit_idx ON tasks (chapter_id, sub_chapter_id);
CREATE INDEX tasks_status_idx ON tasks (status);
CREATE INDEX tasks_due_idx ON tasks (due_date);
CREATE INDEX tasks_program_idx ON tasks (program_id);
CREATE TRIGGER tasks_updated_at BEFORE UPDATE ON tasks FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER tasks_unit_check BEFORE INSERT OR UPDATE ON tasks FOR EACH ROW EXECUTE FUNCTION check_unit_consistency();

CREATE TABLE task_assignees (
  task_id       uuid NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  volunteer_id  uuid NOT NULL REFERENCES volunteers(id) ON DELETE CASCADE,
  assigned_by   uuid REFERENCES users(id) ON DELETE SET NULL,
  assigned_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (task_id, volunteer_id)
);
CREATE INDEX task_assignees_volunteer_idx ON task_assignees (volunteer_id);

CREATE TABLE task_updates (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id     uuid NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  user_id     uuid REFERENCES users(id) ON DELETE SET NULL,
  kind        text NOT NULL CHECK (kind IN ('created','edited','comment','status','assignment','progress')),
  body        text,
  meta        jsonb,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX task_updates_task_idx ON task_updates (task_id, created_at DESC);

-- When a sub-chapter moves to another chapter, keep dependent rows consistent.
CREATE OR REPLACE FUNCTION cascade_sub_chapter_move() RETURNS trigger AS $$
BEGIN
  IF NEW.chapter_id IS DISTINCT FROM OLD.chapter_id THEN
    UPDATE volunteers             SET chapter_id = NEW.chapter_id WHERE sub_chapter_id = NEW.id;
    UPDATE tasks                  SET chapter_id = NEW.chapter_id WHERE sub_chapter_id = NEW.id;
    UPDATE leadership_assignments SET chapter_id = NEW.chapter_id WHERE sub_chapter_id = NEW.id;
    UPDATE program_associations   SET chapter_id = NEW.chapter_id WHERE sub_chapter_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER sub_chapters_move AFTER UPDATE OF chapter_id ON sub_chapters FOR EACH ROW EXECUTE FUNCTION cascade_sub_chapter_move();

-- ---------- audit, settings, imports -------------------------------
CREATE TABLE audit_logs (
  id              bigserial PRIMARY KEY,
  user_id         uuid REFERENCES users(id) ON DELETE SET NULL,
  user_email      text,
  action          text NOT NULL,
  entity_type     text NOT NULL,
  entity_id       text,
  chapter_id      uuid REFERENCES chapters(id) ON DELETE SET NULL,
  sub_chapter_id  uuid REFERENCES sub_chapters(id) ON DELETE SET NULL,
  summary         text,
  changes         jsonb,
  ip              text,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_created_idx ON audit_logs (created_at DESC);
CREATE INDEX audit_entity_idx ON audit_logs (entity_type, entity_id);
CREATE INDEX audit_unit_idx ON audit_logs (chapter_id, sub_chapter_id);

CREATE TABLE app_settings (
  key         text PRIMARY KEY,
  value       jsonb NOT NULL,
  updated_by  uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE import_runs (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        uuid REFERENCES users(id) ON DELETE SET NULL,
  entity         text NOT NULL,
  mode           text NOT NULL CHECK (mode IN ('create','update','upsert')),
  file_name      text,
  total_rows     integer NOT NULL DEFAULT 0,
  created_count  integer NOT NULL DEFAULT 0,
  updated_count  integer NOT NULL DEFAULT 0,
  skipped_count  integer NOT NULL DEFAULT 0,
  error_count    integer NOT NULL DEFAULT 0,
  errors         jsonb,
  created_at     timestamptz NOT NULL DEFAULT now()
);
