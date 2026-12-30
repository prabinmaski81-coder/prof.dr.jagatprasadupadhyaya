/**
 * THE PUSTAKALAYA — Public Website Server
 * --------------------------------------------------------------------
 * Runs on http://localhost:3000
 *
 * Serves ONLY the public author website, books reading room, and reader
 * auth/email-reset APIs. All admin pages and admin APIs live in a
 * completely separate private server (`admin-server.js` on port 4000)
 * and are completely blocked here (HTTP 404).
 */

require("dotenv").config();
const path = require("path");
const express = require("express");
const db = require("./lib/library-db");

db.initDatabase();

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const USER_COOKIE = "pustakalaya_user_sid";

app.disable("x-powered-by");
app.use(express.json({ limit: "64kb" }));

/* ---------- Public API Routes ---------- */
app.get("/api/health", (req, res) => {
  const emailMode = db.getEmailMode();
  res.json({
    ok: true,
    service: "public",
    emailConfigured: emailMode !== "unconfigured",
    mode: emailMode,
  });
});

function requireReader(req, res, next) {
  const session = db.getSessionFromReq(req, USER_COOKIE, "user");
  if (!session) {
    if (req.path.startsWith("/api/")) {
      return res.status(401).json({ ok: false, error: "Please sign in first." });
    }
    return res.redirect(`/login.html?next=${encodeURIComponent(req.path)}`);
  }
  next();
}

app.get("/api/books", requireReader, (req, res) => {
  res.json({ ok: true, books: db.getBooks() });
});

app.get("/api/achievements", (req, res) => {
  res.json({ ok: true, achievements: db.getAchievements() });
});

app.get("/api/auth/me", (req, res) => {
  const sess = db.getSessionFromReq(req, USER_COOKIE, "user");
  if (!sess) return res.json({ ok: true, session: null });
  res.json({ ok: true, session: sess.user });
});

app.post("/api/auth/register", (req, res) => {
  const { name, email, password } = req.body || {};
  const result = db.createReaderUser({ name, email, password });
  if (!result.ok) return res.status(400).json(result);
  const token = db.createSession(result.user);
  db.setSessionCookie(res, USER_COOKIE, token);
  res.status(201).json({ ok: true, session: result.user });
});

app.post("/api/auth/login", (req, res) => {
  const { email, password } = req.body || {};
  const user = db.verifyUserCredentials({ email, password, role: "user" });
  if (!user) {
    return res.status(401).json({ ok: false, error: "Invalid email or password." });
  }
  const token = db.createSession(user);
  db.setSessionCookie(res, USER_COOKIE, token);
  res.json({ ok: true, session: user });
});

app.post("/api/auth/logout", (req, res) => {
  db.destroySession(req, USER_COOKIE);
  db.clearSessionCookie(res, USER_COOKIE);
  res.json({ ok: true });
});

app.post("/api/auth/request-reset", async (req, res) => {
  const { email } = req.body || {};
  const out = await db.issueResetCode({ email, role: "user" });
  res.status(out.status).json(out.body);
});

app.post("/api/auth/verify-and-reset", (req, res) => {
  const { email, code, newPassword } = req.body || {};
  if (String(newPassword || "").length < 6) {
    return res
      .status(400)
      .json({ ok: false, error: "New password must be at least 6 characters." });
  }
  const check = db.consumeResetCode({ email, role: "user", code });
  if (check.status !== 200) return res.status(check.status).json(check.body);

  const updated = db.updateUserPassword({ email, role: "user", newPassword });
  if (!updated.ok) return res.status(400).json(updated);
  res.json({ ok: true, message: "Password updated successfully." });
});

app.post("/api/auth/change-password", (req, res) => {
  const sess = db.getSessionFromReq(req, USER_COOKIE, "user");
  if (!sess) {
    return res.status(401).json({ ok: false, error: "Please sign in first." });
  }
  const { currentPassword, newPassword } = req.body || {};
  const valid = db.verifyUserCredentials({
    email: sess.user.email,
    password: currentPassword,
    role: "user",
  });
  if (!valid) {
    return res.status(400).json({ ok: false, error: "Current password is incorrect." });
  }
  const updated = db.updateUserPassword({
    email: sess.user.email,
    role: "user",
    newPassword,
  });
  if (!updated.ok) return res.status(400).json(updated);
  res.json({ ok: true, message: "Password updated successfully." });
});

/* ---------- Block ALL Private / Admin / Backend Files on Public Port ---------- */
const BLOCKED_EXACT = new Set([
  "/.env",
  "/.env.example",
  "/.gitignore",
  "/server.js",
  "/admin-server.js",
  "/start-all.js",
  "/package.json",
  "/package-lock.json",
  "/readme.md",
  "/admin",
  "/admin.html",
  "/admin-access",
  "/admin-access.html",
  "/admin-recover",
  "/admin-recover.html",
]);

const BLOCKED_PREFIXES = [
  "/admin-app",
  "/api/admin",
  "/data",
  "/lib",
  "/node_modules",
];

app.use((req, res, next) => {
  const reqPath = decodeURIComponent(req.path || "").toLowerCase();
  if (
    BLOCKED_EXACT.has(reqPath) ||
    BLOCKED_PREFIXES.some((prefix) => reqPath === prefix || reqPath.startsWith(`${prefix}/`))
  ) {
    return res.status(404).send("Not Found");
  }
  next();
});

/* ---------- Explicit Public Extensionless Page Routes ---------- */
const PUBLIC_PAGES = {
  "/": "index.html",
  "/login": "login.html",
  "/signup": "signup.html",
  "/logout": "logout.html",
  "/recover": "recover.html",
};

Object.entries(PUBLIC_PAGES).forEach(([route, file]) => {
  app.get(route, (req, res) => {
    res.sendFile(path.join(db.ROOT_DIR, file));
  });
});

/* ---------- Reader-Only Pages & Book Files ---------- */
const READER_PAGES = {
  "/books": "books.html",
  "/books.html": "books.html",
  "/biography": "biography.html",
  "/biography.html": "biography.html",
  "/biography-en": "biography-en.html",
  "/biography-en.html": "biography-en.html",
};

app.get(Object.keys(READER_PAGES), requireReader, (req, res) => {
  res.sendFile(path.join(db.ROOT_DIR, READER_PAGES[req.path]));
});

app.use((req, res, next) => {
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(req.path);
  } catch {
    return res.status(400).send("Bad Request");
  }

  const targetPath = path.resolve(db.ROOT_DIR, `.${decodedPath}`).toLowerCase();
  const protectedPages = Object.values(READER_PAGES).map((file) =>
    path.resolve(db.ROOT_DIR, file).toLowerCase()
  );
  const privateRoots = [
    path.resolve(db.ROOT_DIR, "books").toLowerCase(),
    path.resolve(db.UPLOADS_DIR, "pdfs").toLowerCase(),
  ];
  const isPrivateFile =
    protectedPages.includes(targetPath) ||
    privateRoots.some((root) => targetPath === root || targetPath.startsWith(`${root}${path.sep}`));
  if (isPrivateFile) return requireReader(req, res, next);
  next();
});

app.use("/books", requireReader);
app.use(
  "/uploads/pdfs",
  requireReader,
  express.static(path.join(db.UPLOADS_DIR, "pdfs"))
);

/* ---------- Static Public Assets & Shared Uploads ---------- */
app.use("/uploads/covers", express.static(path.join(db.UPLOADS_DIR, "covers")));
app.use(
  "/uploads/achievements",
  express.static(path.join(db.UPLOADS_DIR, "achievements"))
);
app.use(express.static(db.ROOT_DIR, { extensions: ["html"] }));

app.use((req, res) => {
  res.status(404).send("Not Found");
});

app.listen(PORT, () => {
  console.log(`\n[PUBLIC SITE] Running at http://localhost:${PORT}`);
  console.log(`              Email mode: ${db.getEmailMode()}`);
  console.log(`              Admin routes: DISABLED (run admin-server.js separately)\n`);
});
