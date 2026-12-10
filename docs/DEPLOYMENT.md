# Deployment guide – GitHub, Neon and Vercel

The application is a single Next.js project. Vercel builds it once and serves the pages and the API
routes from the same deployment, so there is no backend server to run or maintain.

## Step 1 – Neon database

1. Sign in at <https://console.neon.tech> and create a project (for example `ihhn-volunteers`).
2. Choose a region. Vercel functions default to **Washington, D.C. (iad1)**, so **AWS US East (N. Virginia)**
   is a good match. If you change one, change the other too (Vercel: *Settings → Functions → Region*).
3. Click **Connect** and copy the connection strings:
   - **Pooled** (host contains `-pooler`) → this is `DATABASE_URL`.
   - **Direct** (no `-pooler`) → this is `DATABASE_URL_UNPOOLED` (optional; used by the scripts).

## Step 2 – Prepare the database (from your computer, once)

In VS Code's terminal, with `.env.local` pointing at the Neon database:

```bash
npm install
npm run db:migrate
npm run db:seed                       # optional – 11 chapters + proposal sub-chapters
npm run create-admin -- --email you@example.org --name "Your Name"
```

`create-admin` prints a **temporary password once**. Keep it until you sign in. You will be asked to choose
a new password. It refuses to run if a Super Admin already exists. Use `--force` only if every Super Admin is
locked out; it resets that email's password.

## Step 3 – GitHub

1. Create a **private** repository on GitHub (for example `ihhn-volunteer-management`).
2. In VS Code: *Source Control → Initialize Repository → commit*, then *Publish Branch*. Or use the terminal:

```bash
git init
git add .
git commit -m "IHHN Volunteer Management System"
git branch -M main
git remote add origin https://github.com/<your-account>/ihhn-volunteer-management.git
git push -u origin main
```

`.env.local` is in `.gitignore` and is never committed. Keep it that way.

## Step 4 – Vercel

1. Sign in at <https://vercel.com> with GitHub.
2. **Add New → Project → Import** the repository.
3. Framework preset: **Next.js** (detected automatically). Leave the build and output settings as they are.
4. Under **Environment Variables** add these for **Production** (and **Preview** if you use preview deployments):

| Name | Value |
|---|---|
| `DATABASE_URL` | Neon pooled connection string |
| `SESSION_SECRET` | a new long random string (do not reuse your local one) |
| `DATABASE_URL_UNPOOLED` | optional, Neon direct string |
| `SESSION_TTL_HOURS` | optional, default 12 |

5. Click **Deploy**. When it finishes, open the URL and sign in.

> **Preview deployments.** Preview deployments share the variables you give them. To keep test data away from
> production, create a Neon **branch** (for example `preview`) and use its connection string for the Preview
> environment.

## Step 5 – Later updates

- **Code changes.** Push to `main` and Vercel redeploys automatically.
- **Database changes.** Add a new numbered file in `db/migrations/` (never edit an applied one). First create
  a backup branch in Neon (**Branches → Create branch**), then run `npm run db:migrate` against Neon
  **before** pushing the code that needs it.
- **Removing countries (`006_remove_countries.sql`).** The hierarchy is now *main chapter → sub-chapter*.
  Create the Neon backup branch, run `npm run db:migrate`, then deploy the new code. The migration drops
  `chapters.country_id` and the `countries` table and keeps every chapter, sub-chapter, volunteer, task,
  management, program and board record. To undo, restore from the backup branch and redeploy the previous
  code.

## Checklist after the first deployment

- [ ] Sign in works, and you were asked to change the temporary password.
- [ ] **Settings → System** shows *Database: Connected*.
- [ ] Create a test volunteer, refresh the page, and check it is still there (data is persisted in Neon).
- [ ] Create a Chapter Lead user scoped to one chapter, sign in as them in a private window, and check they
      only see that chapter.
- [ ] Import the chapter data-collection workbook in **Import / Export**: validate first, then confirm.

## Limits and notes

- Excel and CSV files are read **in the browser**. Only the mapped rows are sent to the server, in batches of
  200, so large files stay within Vercel's request-size limit (4.5 MB) and time limit. Files up to 15 MB are
  accepted.
- The database pool keeps at most 5 connections per function instance (`DB_POOL_MAX`). Always use the Neon
  **pooled** string for `DATABASE_URL`.
- Sessions are stored in the database (hashed tokens) and in an HttpOnly, Secure, SameSite=Lax cookie.
  Deactivating a user or resetting their password signs them out immediately.
- Five wrong passwords lock an account for 15 minutes.
