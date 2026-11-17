# IHHN International Chapters – Volunteer Management System

A full-stack web application for managing IHHN's international chapters, sub-chapters, volunteers,
leadership, programs, tasks and age analytics.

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
index and foreign key) and the `countries` table. Every chapter, sub-chapter, volunteer, task, leadership,
program and board record is kept. Old `/countries` links redirect to `/chapters`.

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
| **Dashboard** | KPIs (main chapters, sub-chapters, volunteers, active / inactive, leads, active / overdue tasks, programs), charts by chapter / program, age donut, task status, chapter activity. Filters for chapter, sub-chapter, volunteer name, status, role, program, task status and date range, which all work together, plus **Clear all filters**. |
| **Chapters & Sub-Chapters** | Main chapter → sub-chapter hierarchy (each country is represented by its main chapter, e.g. FOIH US, Indus Canada). Chapter pages have tabs: Overview, Sub-chapters, Leadership, Volunteers, Programs, Tasks, Age analytics, Activity. Sub-chapter pages have tabs: Overview, Leadership, Team Members, Programs, Tasks & Activities, Age Analytics, Activity History. |
| **Volunteers** | Directory with search, filters, sorting and pagination; profiles with contact details, affiliation, leadership, programs, tasks and history; add / edit / deactivate; duplicate detection by email, phone, or name + date of birth. |
| **Leadership** | Current and historical assignments, linked to volunteer records. Configurable roles (level and "max active per unit", for example one Chapter Lead). |
| **Programs** | Create programs and link them to chapters / sub-chapters (with start/end history); volunteers and tasks per program. |
| **Tasks & Activities** | Create, assign, reassign; priority, status, progress, dates; overdue detection; comments and full history. |
| **Reports & Analytics** | Age analytics (overall plus comparison by main chapter / sub-chapter with donut charts), and task reports (overdue, unassigned, due in the next 14 days, completion by chapter). |
| **Import / Export** | Excel / CSV import with worksheet selection, header-row selection, column mapping, fixed values, preview, validation (dry run), duplicate / missing-field / relationship checks, row-level errors, create / update / create-and-update modes and a summary. Exports to Excel and CSV for every module. |
| **User Management** | Admin-created accounts, temporary passwords, roles and chapter / sub-chapter scopes, password resets, deactivation. |
| **Settings** | Profile and password, age groups, leadership roles, audit log, system status. |

### Roles

| Role | Can see | Can change |
|---|---|---|
| Super Admin | everything | everything, including other Super Admins |
| Global Administrator | everything | all data, settings and users (except Super Admins) |
| Chapter Lead | their main chapter(s) and all sub-chapters | volunteers, tasks, leadership, program links and sub-chapters in their chapter(s) |
| Sub-Chapter Lead | their sub-chapter(s) | volunteers, tasks, leadership and program links in their sub-chapter(s) |
| Viewer / Read-only | everything, or only the chapters / sub-chapters they are scoped to | nothing; dates of birth and admin notes are hidden |

Permissions are enforced in the API and data queries on the server, not only in the UI.
Changing an ID in the URL or calling the API directly returns "not found" or "forbidden".

---

## 6. Project structure

```
app/
  (app)/…           signed-in pages (dashboard, chapters, sub-chapters, volunteers, …)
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
- **Default leadership roles.** Chapter Lead (1 per chapter), Chapter Co-Lead, Sub-Chapter Lead
  (1 per sub-chapter), Sub-Chapter Co-Lead and Coordinator. Edit them in **Settings → Leadership roles**.
- **Default age groups.** 18–24, 25–34, 35–44, 45–54, 55+ (editable). Volunteers under 18 or without a
  date of birth are counted separately.
- **Optional AI assistant.** It is prepared for but not enabled. See [docs/AI-ASSISTANT.md](docs/AI-ASSISTANT.md).
