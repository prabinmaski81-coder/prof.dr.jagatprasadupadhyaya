/**
 * THE PUSTAKALAYA — Dedicated Private Admin Server
 * --------------------------------------------------------------------
 * Binds strictly to 127.0.0.1:4000 (unreachable from external network).
 *
 * Manages the shared backend database (`data/books.json`, `data/users.json`)
 * and uploaded files (`uploads/covers/`, `uploads/pdfs/`), so every change
 * made here appears immediately on the public site (`http://localhost:3000`).
 */

require("dotenv").config();
const path = require("path");
const express = require("express");
const db = require("./lib/library-db");

db.initDatabase();
if (!db.getUsers().some((user) => user.role === "admin")) {
  throw new Error(
    "No admin account is configured. Set OWNER_ADMIN_EMAIL and OWNER_ADMIN_PASSWORD in .env."
  );
}

const app = express();
const ADMIN_PORT = Number(process.env.ADMIN_PORT) || 4000;
const ADMIN_HOST = "127.0.0.1";
const ADMIN_COOKIE = "pustakalaya_admin_sid";
const ADMIN_APP_DIR = path.join(db.ROOT_DIR, "admin-app");

app.disable("x-powered-by");
app.use(express.json({ limit: "35mb" }));

app.get("/api/admin/storage-mode", (req, res) => {
  res.json({ ok: true, mode: "local" });
});

/* ---------- Loopback Defense-in-Depth ---------- */
app.use((req, res, next) => {
  const ip = String((req.socket && req.socket.remoteAddress) || "");
  if (ip !== "127.0.0.1" && ip !== "::1" && ip !== "::ffff:127.0.0.1") {
    return res.status(404).send("Not Found");
  }
  next();
});

function requireAdmin(req, res, next) {
  const sess = db.getSessionFromReq(req, ADMIN_COOKIE, "admin");
  if (!sess) {
    return res.status(401).json({ ok: false, error: "Admin authentication required." });
  }
  req.adminSession = sess;
  next();
}

/* ---------- Admin Auth & Recovery API ---------- */
app.get("/api/health", (req, res) => {
  const emailMode = db.getEmailMode();
  res.json({
    ok: true,
    service: "admin",
    emailConfigured: emailMode !== "unconfigured",
    mode: emailMode,
  });
});

app.get("/api/admin/me", (req, res) => {
  const sess = db.getSessionFromReq(req, ADMIN_COOKIE, "admin");
  res.json({ ok: true, session: sess ? sess.user : null });
});

app.post("/api/admin/login", (req, res) => {
  const { email, password } = req.body || {};
  const user = db.verifyUserCredentials({ email, password, role: "admin" });
  if (!user) {
    return res.status(401).json({ ok: false, error: "Invalid admin email or password." });
  }
  const token = db.createSession(user);
  db.setSessionCookie(res, ADMIN_COOKIE, token);
  res.json({ ok: true, session: user });
});

app.post("/api/admin/logout", (req, res) => {
  db.destroySession(req, ADMIN_COOKIE);
  db.clearSessionCookie(res, ADMIN_COOKIE);
  res.json({ ok: true });
});

app.post("/api/admin/request-reset", async (req, res) => {
  const { email } = req.body || {};
  const out = await db.issueResetCode({ email, role: "admin" });
  res.status(out.status).json(out.body);
});

app.post("/api/admin/verify-and-reset", (req, res) => {
  const { email, code, newPassword } = req.body || {};
  if (String(newPassword || "").length < 6) {
    return res
      .status(400)
      .json({ ok: false, error: "New password must be at least 6 characters." });
  }
  const check = db.consumeResetCode({ email, role: "admin", code });
  if (check.status !== 200) return res.status(check.status).json(check.body);

  const updated = db.updateUserPassword({ email, role: "admin", newPassword });
  if (!updated.ok) return res.status(400).json(updated);
  res.json({ ok: true, message: "Admin password updated successfully." });
});

app.post("/api/admin/change-password", (req, res) => {
  const sess = db.getSessionFromReq(req, ADMIN_COOKIE, "admin");
  const { email, currentPassword, newPassword } = req.body || {};
  const targetEmail = sess ? sess.user.email : email;

  const valid = db.verifyUserCredentials({
    email: targetEmail,
    password: currentPassword,
    role: "admin",
  });
  if (!valid) {
    return res
      .status(400)
      .json({ ok: false, error: "Admin email or current password is incorrect." });
  }

  const updated = db.updateUserPassword({
    email: targetEmail,
    role: "admin",
    newPassword,
  });
  if (!updated.ok) return res.status(400).json(updated);
  res.json({ ok: true, message: "Admin password updated successfully." });
});

/* ---------- Protected Book Management API ---------- */
app.get("/api/admin/stats", requireAdmin, (req, res) => {
  const books = db.getBooks();
  const users = db.getUsers();
  const categories = new Set(books.map((b) => b.category)).size;
  const uploadedPdfs = books.filter((b) => String(b.pdf || "").startsWith("uploads/")).length;
  res.json({
    ok: true,
    stats: {
      totalBooks: books.length,
      categories,
      uploadedPdfs,
      accounts: users.length,
    },
  });
});

app.get("/api/admin/books", requireAdmin, (req, res) => {
  res.json({ ok: true, books: db.getBooks() });
});

app.get("/api/admin/achievements", requireAdmin, (req, res) => {
  res.json({ ok: true, achievements: db.getAchievements() });
});

app.post("/api/admin/achievements", requireAdmin, (req, res) => {
  try {
    const achievement = db.createAchievement(req.body || {});
    res.status(201).json({ ok: true, achievement });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message || "Failed to create achievement." });
  }
});

app.put("/api/admin/achievements/:id", requireAdmin, (req, res) => {
  try {
    const achievement = db.updateAchievement(req.params.id, req.body || {});
    res.json({ ok: true, achievement });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message || "Failed to update achievement." });
  }
});

app.delete("/api/admin/achievements/:id", requireAdmin, (req, res) => {
  try {
    const achievements = db.deleteAchievement(req.params.id);
    res.json({ ok: true, achievements });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message || "Failed to remove achievement." });
  }
});

app.post("/api/admin/books", requireAdmin, (req, res) => {
  try {
    const book = db.createBook(req.body || {});
    res.status(201).json({ ok: true, book });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message || "Failed to create book." });
  }
});

app.put("/api/admin/books/:id", requireAdmin, (req, res) => {
  try {
    const book = db.updateBook(req.params.id, req.body || {});
    res.json({ ok: true, book });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message || "Failed to update book." });
  }
});

app.delete("/api/admin/books/:id", requireAdmin, (req, res) => {
  try {
    const books = db.deleteBook(req.params.id);
    res.json({ ok: true, books });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message || "Failed to delete book." });
  }
});

app.post("/api/admin/books/reset", requireAdmin, (req, res) => {
  const books = db.resetBooksToDefaults();
  res.json({ ok: true, books });
});

/* ---------- Shared Static Assets Needed by Admin UI ---------- */
app.use("/css", express.static(path.join(db.ROOT_DIR, "css")));
app.use("/images", express.static(path.join(db.ROOT_DIR, "images")));
app.use("/books", express.static(path.join(db.ROOT_DIR, "books")));
app.use("/uploads", express.static(db.UPLOADS_DIR));

/* ---------- Dedicated Admin App Pages ---------- */
const ADMIN_PAGES = {
  "/": "index.html",
  "/login": "index.html",
  "/admin": "index.html",
  "/admin/login": "index.html",
  "/admin/recover": "recover.html",
  "/admin/dashboard": "dashboard.html",
  "/admin/logout": "logout.html",
  "/recover": "recover.html",
  "/dashboard": "dashboard.html",
  "/logout": "logout.html",
};

Object.entries(ADMIN_PAGES).forEach(([route, file]) => {
  app.get(route, (req, res) => {
    res.sendFile(path.join(ADMIN_APP_DIR, file));
  });
});

app.use(express.static(ADMIN_APP_DIR, { extensions: ["html"] }));
app.use("/admin-app", express.static(ADMIN_APP_DIR, { extensions: ["html"] }));

app.use((req, res) => {
  res.status(404).send("Not Found");
});

app.listen(ADMIN_PORT, ADMIN_HOST, () => {
  console.log(`\n[ADMIN CONSOLE] Private local-only app at http://${ADMIN_HOST}:${ADMIN_PORT}`);
  console.log(`                Email mode: ${db.getEmailMode()}`);
  console.log(`                Bound strictly to loopback (${ADMIN_HOST})\n`);
});
