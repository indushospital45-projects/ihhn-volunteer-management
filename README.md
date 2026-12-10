# IHHN International Chapters – Volunteer Management System

A full-stack web application for managing IHHN's international main charities and their chapters, volunteers,
events, management, programs (with a 3, 6 or 12-month duration, work areas and month-by-month plans), tasks and age analytics.

- **One project, one deployment.** Next.js (App Router) serves the pages *and* the API
  (`app/api/**`). There is no separate backend server.
- **Database:** Neon PostgreSQL (plain SQL migrations in `db/migrations`).
- **Hosting:** Vercel (or `npm run dev` locally from VS Code).

---

## 1. What you need

| Tool | Version | Notes |
|---|---|---|
| Node.js | 20.9 or newer (22 LTS recommended) | <https://nodejs.org> |
| VS Code | any recent | Open the project folder |
| Neon account | free tier is fine | <https://neon.tech> |
| GitHub + Vercel accounts | – | only for deployment |

---

## 2. Run locally in VS Code

Open the folder in VS Code, then open **Terminal → New Terminal** and run:

```bash
# 1) install dependencies
npm install

# 2) create your local environment file
#    Windows PowerShell:  Copy-Item .env.example .env.local
#    macOS / Linux:       cp .env.example .env.local
```

Edit `.env.local` and fill in:

- `DATABASE_URL`: your Neon **pooled** connection string (see section 3).
- `SESSION_SECRET`: a long random string. Generate one with
  `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`.

Then:

```bash
# 3) create the tables (safe to run again; only new migrations are applied)
npm run db:migrate

# 4) optional: add the 11 IHHN chapters and the proposal's sub-chapters
npm run db:seed

# 5) create the first Super Admin (prints a one-time temporary password)
npm run create-admin -- --email you@example.org --name "Your Name"

# 6) start the app
npm run dev
```

Open <http://localhost:3000>, sign in with the email and temporary password, and set a new password.

Other commands:

| Command | What it does |
|---|---|
| `npm run build` | Production build (also type-checks) |
| `npm run start` | Runs the production build locally |
| `npm run typecheck` | TypeScript check only |
| `npm run check` | Type-check + production build |

---

## 3. Neon PostgreSQL

1. Create a project at <https://console.neon.tech>.
2. On the project dashboard, click **Connect**. Copy:
   - the **Pooled connection** string (host contains `-pooler`) → `DATABASE_URL`
   - optionally the **direct** string → `DATABASE_URL_UNPOOLED` (used by migrations / scripts only)
3. Both must end with `?sslmode=require`.
4. Pick a Neon region close to your Vercel region (for example both in US East) to keep the app fast.

Every change to the database structure is a numbered SQL file in `db/migrations/`. `npm run db:migrate`
applies the new ones in order, each inside a transaction, and records them in `schema_migrations`.

**Before running a migration that removes data structures, create a backup branch in Neon**
(project → **Branches → Create branch**, e.g. `backup-before-006`). The branch is an instant copy of the
database; if something goes wrong you can restore from it (or point `DATABASE_URL` at it).

`006_remove_countries.sql` removes the old *Countries* level: it drops `chapters.country_id` (with its
index and foreign key) and the `countries` table. Every chapter, sub-chapter, volunteer, task, management,
program and board record is kept. Old `/countries` links redirect to `/chapters`.

`007_work_areas_program_plans.sql` only **adds** tables: `work_areas` (seeded with the 7 default work areas),
`program_work_areas`, `program_plans`, `program_plan_activities` and `program_plan_assignees`, plus one nullable
column `tasks.plan_activity_id`. Nothing is renamed or removed, so it is safe to run on a database with data
(a Neon backup branch first is still good practice).

`008_program_admin_notes_people.sql` changes the `programs` table:
- `description` and `notes` are merged into one internal `admin_notes` column (both filled: description,
  a blank line, then notes; one filled: that one), then the two old columns are dropped. No text is lost.
- The single `coordinator_volunteer_id` is copied into the new `program_people` link table (role "Coordinator")
  and the old column is dropped. Programs can now have any number of tagged people.

Every step uses `IF EXISTS` / `IF NOT EXISTS`. Take a Neon backup branch first: the dropped columns cannot be
restored from the app.

Migrations 010–013 (Main Charity / Chapter wording, chapter details, events, new volunteer form) only **add**
columns and one table and update a few values. Nothing is dropped:

- `010_charity_labels.sql`: the screens now say **Main Charity** (table `chapters`) and **Chapter** (table
  `sub_chapters`). Tables, columns and API paths are unchanged. The default management roles are renamed in a safe
  order ("Chapter Lead/Co-Lead" → "Main Charity Lead/Co-Lead", then "Sub-Chapter Lead/Co-Lead" → "Chapter
  Lead/Co-Lead"), but only while they still have their default names.
- `011_chapter_details.sql`: nullable `country`, `region` and `whatsapp_group_link` (must start with `https://`)
  on `sub_chapters`.
- `012_events.sql`: new `events` table (per chapter, with its main charity for scoping). It also extends the
  "move chapter" trigger so events follow when a chapter moves to another main charity.
- `013_volunteer_profile.sql`: new volunteer columns `first_name`, `last_name`, `country`, `province`,
  `support_area`, `support_area_other`, `hours_per_week` and `volunteer_format`. Existing `full_name` values are
  split (the last word is the last name; one-word names go to `first_name`). A trigger keeps `full_name` equal to
  first + last name, so search, lists, exports and duplicate checks keep working. Writing only `full_name` (for
  example an import) splits it the same way. Older volunteers missing the new required fields are shown as
  **Profile incomplete**.

Migrations 014–016 (ticket categories, support-area options, programs from tagging) keep every existing value:

- `014_event_ticket_categories.sql`: new `event_ticket_categories` table (name, price, tickets available
  (optional), tickets sold; unique name per event; sold ≤ available). Each event's single ticket price becomes a
  category "General". A ticket revenue entered by hand becomes the number sold when it divides exactly by the price;
  otherwise it is added to the event's Admin Notes. Then `events.ticket_price` is dropped. "Amount Received from
  Tickets" is now calculated (sum of price × sold). The old `ticket_revenue` column is kept but no longer used.
- `015_support_areas.sql`: new `support_areas` table seeded with the 11 options ("Other" is marked
  `is_other`). Volunteers link to it by `support_area_id`, and every answer from the old radio-button field is
  carried over. Then the old `volunteers.support_area` column and its check constraint are removed.
- `016_volunteer_programs_to_tagging.sql`: the volunteer form no longer has "Programs supported" check boxes. A
  volunteer's programs come from program tagging (`program_people`, edited on the Program pages). Every old
  check-box link is copied into program tagging, so nobody loses a program. The old `volunteer_programs` table is
  kept untouched.
- `017_event_volunteers.sql`: new `event_volunteers` link table (event, volunteer, optional role at the event,
  created by / at). Deleting an event or a volunteer removes its tags. It also adds an index on the audit log
  so an event's History can show its tag / untag entries. Only adds things: no existing data changes.
- `025_volunteer_support_area_links.sql`: "Which area would you like to support?" becomes multiple choice. New
  `volunteer_support_area_links` table (volunteer, support area). Every volunteer's current single answer is copied
  into it first (the migration stops if any answer was not copied), then the old `volunteers.support_area_id` column
  is dropped. `support_area_other` (the "Other" description) is kept. Number 024 is reserved for
  `db/pending/024_drop_board_members.sql`.
- `026_event_sponsors.sql`: event sponsors become rows in a new `event_sponsors` table (category, sponsor name,
  optional amount, notes). The old free-text `events.sponsors` is split into rows (each line or comma-separated name,
  category "Other", no amount); the migration checks every name was copied, then drops the old column.

---

## 4. Deploy to Vercel

See **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)** for the step-by-step guide (GitHub → Vercel → environment
variables → migrations → first admin). In short:

1. Push this folder to a **private** GitHub repository.
2. In Vercel: **Add New → Project → Import** the repository (framework: Next.js, no other settings needed).
3. Add `DATABASE_URL`, `SESSION_SECRET` (and optionally `DATABASE_URL_UNPOOLED`) under
   **Settings → Environment Variables**.
4. Run `npm run db:migrate` (and `db:seed`, `create-admin` once) from your computer against the same Neon
   database, then deploy.

---

## 5. Features

| Section | What it does |
|---|---|
| **Dashboard** | KPIs (main charities, chapters, volunteers, active / inactive, leads, active / overdue tasks, programs, **events, total attended, total pledged, total collected**), charts by main charity / program, age donut, task status, **volunteers by support area / hours per week / format**, main charity activity. Filters for main charity, chapter, volunteer name, status, role, program, task status and date range (the date range also applies to event dates), which all work together, plus **Clear all filters**. Event money is totalled per currency, never added across currencies. |
| **Main Charities & Chapters** | Main Charity → Chapter hierarchy (each country is represented by its main charity, e.g. FOIH US, Indus Canada). Main charity pages have tabs: Overview, Members (Board, Executive and Non-Executive members), Chapters, Management, Volunteers, Programs, Tasks, Age analytics, Activity. Chapter pages have tabs: Overview, Management, Team Members, **Events**, Programs, Tasks & Activities, Age Analytics, Activity History. Chapters have **Country, City, Region** and a **WhatsApp Group Link**, shown as an "Open WhatsApp group" button (new tab) to signed-in users who can see the chapter. Chapter cards show the location, team size, events count and the WhatsApp button. Filters for Country and Region. |
| **Events** | Each chapter's events (name, date, venue, **ticket categories** (e.g. General, VIP, Family Table, Student, Sponsor Table, each with price, tickets available and sold; the total revenue is calculated), celebrity guests, venue capacity, total attended, amount pledged, funds collected with a "collected till" date, sponsors one per line, admin notes, currency per event, default USD). Separate pages: `/sub-chapters/[id]/events/new`, `/events/new`, `/events/[id]`, `/events/[id]/edit`. The detail page shows attendance as % of capacity and pledged vs collected. An attendance above capacity needs an explicit override plus a reason in Admin Notes. **Event tagging**: the volunteer form has "Events volunteered at" (a searchable multi-select of the events in the user's scope, newest first, shown as "Annual Gala – 12 Mar 2026 – Houston", with an optional "Role at event"). The volunteer profile lists their events. The event page has a **Volunteers** tab (count, role, main charity / chapter, contact, Remove) and `/events/[id]/volunteers/new` to tag several volunteers at once. The Volunteers list has an **Event** filter, an optional **Events** count column (sortable), and an "Events" column in exports and imports. Tags outside the user's scope are counted, never named or changed, and every tag change is in the audit log. The sidebar **Events** page lists every event in the user's scope with Main Charity / Chapter / date filters and Excel / CSV export. Admin Notes are hidden from viewers on screen and in exports. |
| **Volunteers** | Directory with search, filters (incl. **support areas (several at once), hours per week, format, country, province, profile incomplete**), sorting and pagination; profiles with contact details, the volunteer form answers, affiliation, management roles, program teams, **program activities**, tasks and history, plus a **12-Month Plan** tab (program activities and tasks month by month); add / edit / deactivate; duplicate detection by email, phone, or name + date of birth. The add / edit form has the sections Volunteer Categories, Personal Information, Volunteer Groups (support areas, multiple choice), Professional & Volunteer Background, Volunteer Interests (hours per week), Preferred Volunteer Format, then the admin section "Charity & Chapter assignment" and an optional **Rating** card (users allowed to rate only; saved with the volunteer). Choices use accessible radio groups (fieldset + legend, arrow keys). |
| **Management** | Current and historical management roles (main charity leads, chapter leads, coordinators …), linked to volunteer records. Configurable roles (level and "max active per unit", for example one Main Charity Lead). Assigning and editing a role use their own pages (`/management/new`, `/management/[id]/edit`). Old `/leadership` links redirect to `/management`. |
| **Programs** | Create programs, select their **work areas** (check boxes) and link them to chapters / sub-chapters (with start/end history). **Program Duration** (3, 6 or 12 months, default 12): the end date is calculated from the start date (start + duration − 1 day, e.g. 1 Jan + 3 months → 31 Mar; 31 Jan + 3 months → 30 Apr) and shown read-only. List and card views with duration and work-area badges, and duration / work-area filters. Each program has tabs: Overview, **Program Plan (N months)**, Team, Volunteers & tasks, History. **Tagged people**: a searchable multi-select (Management / Volunteers groups, chips, ★ marks a Coordinator) on the program form, and `/programs/[id]/people/edit` for leads, who can only tag volunteers in their own chapter / sub-chapter. Shown on the program list (first 3 + "+N more"), the program page, exports and each volunteer profile. **Admin Notes** (one internal field) are hidden from Viewer / read-only users on screen and in exports. |
| **Program plans** | One month per month of the program's duration (3, 6 or 12), starting in the program's start month (a chosen month while the program has no start date). Activities cannot be added outside the duration, and a duration cannot be shortened while later months have activities unless the user confirms removing them. For each month, activities (title, description, work area, target, due date within the month, status, progress %, notes). Tag volunteers, chapter / sub-chapter leads (shown with their role) or whole chapters / sub-chapters on each activity and on the program as a whole, with the work area(s) each one handles. Month grid with the current month highlighted, overdue activities in red and overall % complete. "Create tasks" turns an activity into normal tasks for the tagged volunteers. Activities due this month or overdue appear in the notification bell. |
| **Help** | `/help`: a role-aware user guide (Getting started plus one step-by-step guide per section; users only see guides and steps their role allows), a "Who can do what" table, FAQs, a search box and a **Contact support** box that administrators edit in Settings → Help & support. The **?** button in the top bar opens the guide for the current page; the sidebar has a Help item. Small ⓘ tooltips explain fields such as Rating, Member type, Work areas and Program Duration. |
| **Tasks & Activities** | Create, assign, reassign; priority, status, progress, dates; overdue detection; comments and full history. |
| **Reports & Analytics** | Age analytics (overall plus comparison by main charity / chapter with donut charts), **volunteer profiles** (by support area, hours per week, preferred format), **events** (KPIs and list), task reports (overdue, unassigned, due in the next 14 days, completion by main charity), and program reports (programs per work area, plan progress and duration per program, overdue plan activities). |
| **Import / Export** | Excel / CSV import with worksheet selection, header-row selection, column mapping, fixed values, preview, validation (dry run), duplicate / missing-field / relationship checks, row-level errors, create / update / create-and-update modes and a summary. Exports to Excel and CSV for every module, including programs (with duration, work areas and plan progress), program plans and events. Volunteer imports accept First + Last name or a Full name, plus the new form fields (labels such as "3–5 Hours" or "In Person" are understood). A bare "Chapter" column maps to the chapter (former sub-chapter); "Main Charity" (or the old "Main chapter") maps to the main charity. |
| **User Management** | Admin-created accounts, temporary passwords, roles and main charity / chapter scopes, password resets, deactivation. |
| **Settings** | Profile and password, branding, age groups, management roles, **work areas** and **support areas** (the options of "Which area would you like to support?"; add, rename, reorder, deactivate), audit log, system status. |

### Roles

| Role | Can see | Can change |
|---|---|---|
| Super Admin | everything | everything, including other Super Admins, work areas, programs and all program plans |
| Global Administrator | everything | all data, settings, work areas, programs and plans, and users (except Super Admins) |
| Main Charity Lead (`chapter_lead`) | their main charity(ies) and all of its chapters | volunteers, tasks, **events**, management roles, program links and chapters in their main charity(ies); add / edit plan activities of programs linked to their main charity and tag people and teams in it |
| Chapter Lead (`sub_chapter_lead`) | their chapter(s) | volunteers, tasks, **events**, management roles and program links in their chapter(s); update status / progress / notes of plan activities tagged to their chapter or its volunteers, and tag people in their chapter |
| Viewer / Read-only | everything, or only the main charities / chapters they are scoped to | nothing; dates of birth and admin notes (volunteers, programs, events) are hidden |

Programs and their plan activities are organisation-wide, but tagged volunteers are only ever shown to users whose
scope includes them, and people can only tag volunteers and teams inside their own units.

Permissions are enforced in the API and data queries on the server, not only in the UI.
Changing an ID in the URL or calling the API directly returns "not found" or "forbidden".

---

## 6. Project structure

```
app/
  (app)/…           signed-in pages (dashboard, chapters = main charities, sub-chapters = chapters, events, volunteers, …)
  api/…             API route handlers (same deployment)
  login/, change-password/
components/         UI building blocks, forms, charts, tables
lib/
  db.ts             PostgreSQL pool (pg), query helpers
  auth.ts           sessions (HttpOnly cookie, hashed tokens in DB), login lockout
  permissions.ts    roles and scope rules (used by every query and API)
  validation.ts     zod schemas for every input
  data/…            data-access layer (scoped queries)
  import.ts         Excel/CSV import engine
db/migrations/      SQL migrations
scripts/            migrate, seed, create-admin
docs/               deployment, architecture, AI assistant plan
```

More detail: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## 7. Assumptions

- **Seed data.** It contains only the chapter structure you provided (FOIH US, Indus Canada, Australia,
  Germany, Switzerland, Denmark, Norway, Spain, France, Finland, Netherlands) and the sub-chapters named in the
  proposal sketch (Seattle, Houston, Dallas, Toronto, Calgary, Sydney, Brisbane, Melbourne). It contains no
  volunteers, programs or personal data. Import those from the chapter data-collection Excel file.
- **Illustrative numbers.** The age percentages in the proposal are illustrative only. All figures in the
  app are calculated from the database.
- **Default management roles.** Main Charity Lead (1 per main charity), Main Charity Co-Lead, Chapter Lead
  (1 per chapter), Chapter Co-Lead and Coordinator. Edit them in **Settings → Management roles**.
- **"Main Charity / Chapter" vs. "chapter / sub-chapter".** The screens say *Main Charity* and *Chapter*. The
  database (`chapters`, `sub_chapters`), API paths (`/api/chapters`, `/api/sub-chapters`), page URLs
  (`/chapters`, `/sub-chapters/[id]`), role keys (`chapter_lead`, `sub_chapter_lead`) and export entity names keep
  the old names, so no URL changed and no redirects were needed. Audit-log entries written before the rename keep
  their original wording.
- **Volunteer form.** "Which area would you like to support?" is a dropdown of the options in Settings → Support areas. Deactivated options stay on existing volunteers but cannot be newly chosen; "Other" asks for a description. Programs are not chosen on the volunteer form: the profile lists the programs the volunteer is tagged on. "Current Occupation or Area of Study" is stored in the existing `profession` column and
  "Skills, Experience, or Areas of Expertise" in `skills`. The new required fields are enforced for new volunteers.
  Existing volunteers can still be saved while incomplete and show a **Profile incomplete** badge until filled in.
  Imports are not blocked by missing new fields.
- **"Management" vs. "leadership".** The screens say *Management*; the database tables (`leadership_roles`,
  `leadership_assignments`), the API (`/api/leadership`) and the export entity name keep the old name so no data
  migration was needed. Audit-log entries written before the rename keep their original wording.
- **Default work areas.** Tickets setup, Audio & sound management, Mobilization, Volunteer engagement,
  Celebrities coordination, Food & beverages management, Pledges management (editable in **Settings → Work areas**).
- **Plan progress.** A plan's "% complete" is the average progress of its activities, ignoring skipped ones
  (completed = 100%). An activity is overdue when it is not started / in progress and its due date (or, without a
  due date, the end of its month) has passed.
- **Default age groups.** 18–24, 25–34, 35–44, 45–54, 55+ (editable). Volunteers under 18 or without a
  date of birth are counted separately.
- **Optional AI assistant.** It is prepared for but not enabled. See [docs/AI-ASSISTANT.md](docs/AI-ASSISTANT.md).
