# prof.dr.jagatprasadupadhyaya

## The Pustakalaya — Separated Public Site & Private Admin App

This project runs as **two completely separate web applications** sharing one backend database (`data/books.json`, `data/achievements.json`, `data/users.json`, and `uploads/`):

- **Public Website (`server.js`)** → `http://localhost:3000`
  - Author profile, a dedicated achievements catalogue, reader login, sign-up, logout, and email password recovery.
  - Reader sign-in is required to open either detailed biography, browse the books reading room, or access book PDFs.
  - The EN / नेपाली language switch applies across the public pages and is remembered while navigating.
  - **Contains zero admin code, zero admin links, and returns `404` for all admin routes.**
- **Private local Admin Console (`admin-server.js`)** → `http://127.0.0.1:4000`
  - Binds strictly to loopback `127.0.0.1` (unreachable from other devices or the public internet).
  - Add, edit, preview, and remove books (uploads real cover images to `uploads/covers/` and real PDFs to `uploads/pdfs/`).
  - Add, edit, and remove author achievements, including optional photos saved under `uploads/achievements/`.
  - Admin-managed books appear in the reader-only books catalogue (`http://localhost:3000/books`) after sign-in; achievements appear in the public catalogue (`http://localhost:3000/achievements`).
  - Open public pages refresh their book and achievement data when revisited.
- **Vercel deployment (`server.js`)** → public site at `/`, authenticated admin console at `/admin`.
  - Uses Neon Postgres and a private Vercel Blob store instead of ephemeral function-local files.
  - The admin API and dashboard require the seeded admin account and use secure, HTTP-only cookies.

## Run Locally

Create a private `.env` file in the project root and set `OWNER_ADMIN_EMAIL` and `OWNER_ADMIN_PASSWORD` for a fresh local admin account. Use a unique password. SMTP settings are optional for email recovery; without them, recovery is unavailable.

Run both local apps together:
   ```powershell
   npm.cmd run start:all
   ```

Or separately: `npm.cmd start` (`http://localhost:3000`) and `npm.cmd run admin` (`http://127.0.0.1:4000`).

## Deploy to Vercel

The Vercel deployment uses Express for the public and admin routes, Neon Postgres for persistent accounts, sessions, books, achievements, and reset codes, and a **private** Vercel Blob store for uploaded files. Local runs continue to use the JSON files and disk uploads.

1. Create a Neon Postgres database and connect it to the Vercel project. Add `DATABASE_URL` to the project's Production environment (and Preview if you will test previews).
2. In Vercel Storage, create a **private** Blob store and connect it to this project. Enable the read/write token for the store so the authenticated admin upload route can issue client upload tokens.
3. Add these Vercel environment variables:
   - `OWNER_ADMIN_EMAIL`: the admin sign-in email.
   - `OWNER_ADMIN_PASSWORD`: a new, unique admin password of at least 12 characters.
   - `DATABASE_URL`: the Neon connection string (keep it private).
   - `BLOB_READ_WRITE_TOKEN`: added by the private Blob store connection; never put it in source control.
   - `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, and optionally `EMAIL_FROM` if password-reset email is needed.
4. On the Vercel import screen, use the repository root (`./`) and the Express preset. Leave build/output settings at their defaults; `vercel-build` prepares the safe static assets.
5. After deployment, open `/admin` for the admin console. The public website is at `/`.

The database schema and initial admin account are created on the first API request. Vercel's admin interface uploads files directly to the private Blob store; book PDFs are served through an authenticated route.

### Import Existing Local Records

After the Vercel project and private Blob store are connected, pull its Development variables into a local, ignored file:

```powershell
vercel link
vercel env pull .env.local
npm.cmd run import:local
```

The one-time import replaces the cloud books and achievements with the local JSON records, uploads referenced files from `uploads/` and `books/`, imports reader accounts using their existing password hashes, and intentionally does not import admin accounts or active sessions. The Vercel environment's `OWNER_ADMIN_EMAIL` and `OWNER_ADMIN_PASSWORD` create the cloud admin account. Review local files before running; the command fails if a required data file or referenced local media file is missing.

Do not commit `.env`, `.env.local`, database connection strings, Blob tokens, local `data/`, or `uploads/`.

## Folder Structure

```text
The pustakalaya/
├── server.js           # Local/Vercel entry point; local mode serves public routes only
├── lib/local-server.js # Existing local public server
├── lib/vercel-app.js   # Combined public/admin Express app for Vercel
├── lib/vercel-db.js    # Neon storage, sessions, auth, and Blob media
├── vercel.json         # Vercel routing and protected-page file inclusion
├── admin-server.js     # Private loopback-only admin server (127.0.0.1:4000)
├── start-all.js        # Launches both servers together
├── lib/library-db.js   # Shared JSON DB, disk uploads, auth & Nodemailer SMTP
├── admin-app/          # Dedicated private admin web app UI
│   ├── index.html      # Centered Admin Login
│   ├── recover.html    # Admin Account Recovery (registered mail + reset)
│   ├── dashboard.html  # Manage Books + Account Security
│   ├── logout.html     # Admin Sign Out page
│   └── admin.js        # Admin API client + password eye toggles
├── index.html          # Public Author Biography & Achievements
├── achievements.html   # Public Achievements & Honors Catalogue
├── biography.html      # Reader-only Nepali biography and professional record
├── biography-en.html   # Reader-only English biography and professional record
├── books.html          # Reader-only Books Catalogue & PDF Reader Modal
├── login.html          # Centered Reader Login
├── signup.html         # Centered Reader Sign Up
├── logout.html         # Centered Reader Logout
├── recover.html        # Centered Reader Account Recovery
├── css/styles.css      # Shared dark-mode editorial theme
├── js/data.js          # Public author bio and achievements
├── js/store.js         # Public API client (zero admin code)
├── js/app.js           # Public UI controllers + password eye toggles
├── data/               # Auto-created shared JSON database (books, users, sessions)
└── uploads/            # Auto-created uploaded covers & PDFs
```
