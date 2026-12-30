# prof.dr.jagatprasadupadhyaya

## The Pustakalaya — Separated Public Site & Private Admin App

This project runs as **two completely separate web applications** sharing one backend database (`data/books.json`, `data/achievements.json`, `data/users.json`, and `uploads/`):

- **Public Website (`server.js`)** → `http://localhost:3000`
  - Author profile, a dedicated achievements catalogue, reader login, sign-up, logout, and email password recovery.
  - Reader sign-in is required to open either detailed biography, browse the books reading room, or access book PDFs.
  - The EN / नेपाली language switch applies across the public pages and is remembered while navigating.
  - **Contains zero admin code, zero admin links, and returns `404` for all admin routes.**
- **Private Admin Console (`admin-server.js`)** → `http://127.0.0.1:4000`
  - Binds strictly to loopback `127.0.0.1` (unreachable from other devices or the public internet).
  - Add, edit, preview, and remove books (uploads real cover images to `uploads/covers/` and real PDFs to `uploads/pdfs/`).
  - Add, edit, and remove author achievements, including optional photos saved under `uploads/achievements/`.
  - Admin-managed books appear in the reader-only books catalogue (`http://localhost:3000/books`) after sign-in; achievements appear in the public catalogue (`http://localhost:3000/achievements`).
  - Open public pages refresh their book and achievement data when revisited.

## Quick Start

1. **Configure the admin account and email (SMTP is optional)**:
   ```powershell
   copy .env.example .env
   ```
   Set `OWNER_ADMIN_EMAIL` and `OWNER_ADMIN_PASSWORD` in `.env` to seed the admin account on a fresh install. The admin password must contain at least 6 characters. Set SMTP credentials for email recovery, or set `EMAIL_DEV_CONSOLE=true` to print reset codes in the terminal.

2. **Run BOTH apps together** (recommended):
   ```powershell
   npm.cmd run start:all
   ```
   Or run them in separate terminals:
   - Public site only: `npm.cmd start` (`http://localhost:3000`)
   - Private admin app only: `npm.cmd run admin` (`http://127.0.0.1:4000`)

## Folder Structure

```text
The pustakalaya/
├── server.js           # Public website server (port 3000, NO admin routes)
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
