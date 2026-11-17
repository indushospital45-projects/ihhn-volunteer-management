# Architecture

## Technology choices

| Concern | Choice | Why |
|---|---|---|
| Framework | Next.js 15 App Router + TypeScript | Pages (React Server Components) and API route handlers in one project; first-class on Vercel |
| Database | Neon PostgreSQL via `pg` (node-postgres) | Standard driver; works with Neon's pooled endpoint from Vercel functions |
| Schema | Plain SQL migrations (`db/migrations`) | Readable, reviewable, no ORM lock-in; constraints and triggers live in the database |
| Validation | zod | One schema per input, shared by API and import |
| Auth | Own session layer: bcrypt password hashes, random session tokens (HMAC-hashed in DB), HttpOnly cookie | No third-party service; sessions can be revoked |
| UI | Tailwind CSS, small in-house component set, SVG charts | No heavy UI or chart libraries |
| Excel/CSV | SheetJS (`xlsx`) in the browser | Large files never hit the serverless request limit |

## Request flow

```
Browser ──► middleware.ts (cookie present?) ──► page (server component)
                                                   │ requireUser() → session lookup in DB
                                                   │ lib/data/* (every query adds the user's scope)
                                                   ▼
                                                PostgreSQL (Neon)

Browser form ──► app/api/** route ──► route()/routeWithId() wrapper
                                         │ origin check (CSRF), session, password-change gate
                                         │ zod validation
                                         │ permission check (lib/permissions.ts)
                                         │ business rules + transaction + audit log
                                         ▼
                                      PostgreSQL
```

## Data model (main tables)

- `chapters` (main chapters, one per country, e.g. FOIH US, Indus Canada) → `sub_chapters`
  (there is no separate countries table; it was removed by `006_remove_countries.sql`)
- `volunteers` (`chapter_id` required, `sub_chapter_id` optional; `VOL-00001` style IDs)
- `board_members` (each main chapter's board of directors / trustees, with full profile and term; no photos are
  stored (initials avatars); independent of `volunteers`; managed by the chapter lead or an administrator)
- `leadership_roles`, `leadership_assignments` (history kept with start and end dates and a status)
- `programs`, `program_associations` (program ↔ chapter or sub-chapter, with history), `volunteer_programs`
- `tasks`, `task_assignees`, `task_updates` (comments, status, progress, assignment history)
- `users`, `user_scopes`, `sessions`
- `audit_logs`, `app_settings`, `import_runs`

Integrity rules enforced by the database:

- Unique names: chapters (global), sub-chapters (per chapter), programs, roles (case-insensitive).
- Unique volunteer email (case-insensitive).
- A trigger guarantees a row's `sub_chapter_id` belongs to its `chapter_id` (volunteers, tasks, leadership,
  program links).
- Moving a sub-chapter to another chapter automatically updates the chapter on all of its records.
- The same person cannot hold the same active role twice in the same unit.
- Date order checks (end ≥ start, due ≥ start); allowed values for statuses and priorities.

Business rules enforced by the API:

- **Leadership.** The role level must match the unit, the volunteer must belong to the unit, and
  "max active per unit" (for example one Chapter Lead) is respected.
- **Volunteers.** A volunteer with active leadership roles cannot be deactivated or moved until those roles
  are ended. Deactivating a volunteer removes them from open tasks.
- **Tasks.** Assignees must be active members of the task's unit.
- **Deactivation first, deletion only when nothing depends on it.** Every record type has a DELETE endpoint,
  but a hard delete is refused with a 409 (listing what still depends on it) when other records reference it,
  e.g. a chapter with sub-chapters, volunteers, tasks, leadership, program links or user scopes; a volunteer
  with leadership history, task assignments or a program to coordinate; a task with written progress updates;
  a user with recorded activity. The check runs in a transaction after locking the row (`lib/delete.ts`), and
  `ON DELETE RESTRICT` foreign keys are the final safety net. The UI then offers "Deactivate / Archive /
  Cancel instead". Users can never delete themselves or the last active Super Admin. Every delete is audited.
  A chapter or sub-chapter cannot be deactivated while it still has active children.
- **Users.** At least one active Super Admin must always remain. Users cannot deactivate themselves or change
  their own role.

## Permissions

`lib/permissions.ts` defines the roles and scopes. Every list or detail query runs through `scopeSql()` and
similar helpers, so a lead cannot read other chapters' records even by guessing IDs. Every write calls
`canManageUnit()` / `canManageChapter()` / `canManageReference()` on the server.

## Testing done during development

The data layer and every API route were exercised against a real PostgreSQL 16 database with an integration
script: 96 checks covering scope isolation per role, validation errors, duplicate detection, leadership rules,
task workflow and history, import (dry run, create, update, Excel dates, phone splitting, leadership
creation, automatic sub-chapter creation), exports, login lockout, age analytics, user management and password rules. All checks passed. Run
`npm run build` after `npm install` to compile and type-check the full UI.
