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

- `chapters` → `sub_chapters`. On screen these are **Main Charities** (one per country, e.g. FOIH US, Indus Canada)
  and **Chapters** (e.g. Seattle). Only labels changed (`010_charity_labels.sql`); table, column, API and URL names
  did not. There is no separate countries table; it was removed by `006_remove_countries.sql`. Chapters have
  `country`, `city`, `region` and `whatsapp_group_link` (https only).
- `events` (per chapter: `sub_chapter_id` plus its `chapter_id` for scoping; money `numeric(12,2)` ≥ 0 with a
  per-event `currency`, counts integer ≥ 0, internal `admin_notes`)
- `event_ticket_categories` (per event: name unique per event, price, optional tickets available, tickets sold ≤
  available). Ticket revenue, tickets sold and tickets available are always calculated from these rows.
- `support_areas` (options of "Which area would you like to support?", ordered, can be deactivated; one `is_other`
  row). A volunteer chooses one or more (`volunteer_support_area_links`, migration 025); `support_area_other`
  holds the description for "Other".
- `volunteers` (`chapter_id` required, `sub_chapter_id` optional; `VOL-00001` style IDs). `first_name` / `last_name`
  drive `full_name`, which a trigger keeps equal to first + last name. Form answers are stored in `support_area` (+
  `support_area_other`), `hours_per_week` and `volunteer_format`, plus `country` and `province`.
- `board_members` (each main chapter's board of directors / trustees, with full profile and term; no photos are
  stored (initials avatars); independent of `volunteers`; managed by the chapter lead or an administrator)
- `leadership_roles`, `leadership_assignments`: shown as **Management** in the app (history kept with start and end
  dates and a status). Only the labels were renamed; `/leadership` redirects to `/management`.
- `programs` (with internal `admin_notes`), `program_people` (tagged people: program ↔ volunteer, optional
  `role_label` such as "Coordinator", unique per program; this is also where a volunteer's programs come from), `program_associations` (program ↔ chapter or
  sub-chapter, with history), `volunteer_programs` (old check-box links, kept but no longer read or written)
- `work_areas` (configurable list) and `program_work_areas` (program ↔ work area)
- `program_plans` (one per program: start month), `program_plan_activities` (month 1–12, work area, target, due
  date, status, progress, notes), `program_plan_assignees` (tags: exactly one of volunteer / chapter / sub-chapter,
  on an activity or on the program as a whole, optional work area; one row per work area)
- `tasks.plan_activity_id` links tasks created from a plan activity
- `tasks`, `task_assignees`, `task_updates` (comments, status, progress, assignment history)
- `users`, `user_scopes`, `sessions`
- `audit_logs`, `app_settings`, `import_runs`

Integrity rules enforced by the database:

- Unique names: chapters (global), sub-chapters (per chapter), programs, roles (case-insensitive).
- Unique volunteer email (case-insensitive).
- A trigger guarantees a row's `sub_chapter_id` belongs to its `chapter_id` (volunteers, tasks, leadership,
  program links, events).
- Moving a chapter (sub-chapter) to another main charity automatically updates the main charity on all of its records,
  including events.
- Volunteer `support_area`, `hours_per_week` and `volunteer_format` only accept their listed values. A WhatsApp group
  link must start with `https://`.
- The same person cannot hold the same active role twice in the same unit.
- Date order checks (end ≥ start, due ≥ start); allowed values for statuses and priorities.
- Plan activities: a trigger keeps the due date inside the activity's plan month; the activity's work area and every
  tag's work area must be one of the program's selected work areas (composite foreign keys); a tag points to exactly
  one volunteer / chapter / sub-chapter (`num_nonnulls(...) = 1`) and duplicates are blocked by a unique index.

Business rules enforced by the API:

- **Management roles.** The role level must match the unit, the volunteer must belong to the unit, and
  "max active per unit" (for example one Main Charity Lead) is respected.
- **Volunteers.** A volunteer with active management roles cannot be deactivated or moved until those roles
  are ended. Deactivating a volunteer removes them from open tasks. New volunteers must fill in every field the form
  marks with * (`volunteerCreateSchema`), and choosing "Other" needs a description. Edits of older volunteers may
  stay incomplete (`PROFILE_INCOMPLETE_SQL` marks them).
- **Events.** Managed with `canManageUnit(user, chapter_id, sub_chapter_id)`: administrators everywhere, Main
  Charity Leads in their main charity, Chapter Leads in their chapter, viewers never. A total attended above the
  venue capacity needs `confirm_over_capacity` and a reason in the admin notes (`lib/event-rules.ts`). Admin notes are
  removed on the server for viewers (`canViewAdminNotes`). Create, update and delete are audited (`entity_type =
  'event'`).
- **Tasks.** Assignees must be active members of the task's unit.
- **Deactivation first, deletion only when nothing depends on it.** Every record type has a DELETE endpoint,
  but a hard delete is refused with a 409 (listing what still depends on it) when other records reference it,
  e.g. a chapter with sub-chapters, volunteers, tasks, leadership, program links or user scopes; a volunteer
  with leadership history, task assignments or programs they are tagged on; a task with written progress updates;
  a user with recorded activity. The check runs in a transaction after locking the row (`lib/delete.ts`), and
  `ON DELETE RESTRICT` foreign keys are the final safety net. The UI then offers "Deactivate / Archive /
  Cancel instead". Users can never delete themselves or the last active Super Admin. Every delete is audited.
  A chapter or sub-chapter cannot be deactivated while it still has active children.
- **Users.** At least one active Super Admin must always remain. Users cannot deactivate themselves or change
  their own role.

- **Work areas.** Deactivated areas stay on programs, activities and tags that already use them but cannot be newly
  selected. An area cannot be removed from a program while its plan uses it, and is deleted only when unused.
- **Program plans.** Only administrators set up a plan (start month; changing it moves every due date by the same
  number of months). Chapter leads add / edit activities of programs linked to their chapter. Sub-chapter leads
  update status / progress / notes of activities tagged to their sub-chapter or its volunteers. Tags can only be
  added or removed for active volunteers / units inside the user's own units (`canTagUnit`); tags outside them are
  never touched. Every tag change writes its own audit entry (with the tagged unit, so it shows in that unit's
  activity history).

## Permissions

`lib/permissions.ts` defines the roles and scopes. Every list or detail query runs through `scopeSql()` and
similar helpers, so a lead cannot read other chapters' records even by guessing IDs. Every write calls
`canManageUnit()` / `canManageChapter()` / `canManageReference()` on the server. Program plans add
`canManagePlans()`, `canTagUnit()` and `planTagScopeSql()` (lib/permissions.ts) plus `planAccess()` /
`hasProgramAccess()` (lib/data/program-plans.ts), which check that a lead's unit is linked to the program.

## Testing done during development

The data layer and every API route were exercised against a real PostgreSQL 16 database with an integration
script: 96 checks covering scope isolation per role, validation errors, duplicate detection, leadership rules,
task workflow and history, import (dry run, create, update, Excel dates, phone splitting, leadership
creation, automatic sub-chapter creation), exports, login lockout, age analytics, user management and password rules. All checks passed. Run
`npm run build` after `npm install` to compile and type-check the full UI.
