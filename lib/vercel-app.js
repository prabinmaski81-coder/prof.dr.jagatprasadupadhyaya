require("dotenv").config();

const path = require("path");
const { Readable } = require("stream");
const express = require("express");
const { handleUpload } = require("@vercel/blob/client");
const db = require("./vercel-db");
const localDb = require("./library-db");

const app = express();
const ROOT_DIR = localDb.ROOT_DIR;
const PUBLIC_DIR = path.join(ROOT_DIR, "public");
const USER_COOKIE = "pustakalaya_user_sid";
const ADMIN_COOKIE = "pustakalaya_admin_sid";

app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));

function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

app.use("/api", asyncRoute(async (req, res, next) => {
  await db.initialize();
  next();
}));

function requireReader(req, res, next) {
  asyncRoute(async () => {
    const session = await db.getSessionFromReq(req, USER_COOKIE, "user");
    if (!session) {
      if (req.path.startsWith("/api/")) {
        return res.status(401).json({ ok: false, error: "Please sign in first." });
      }
      return res.redirect(`/login.html?next=${encodeURIComponent(req.path)}`);
    }
    req.readerSession = session;
    next();
  })(req, res, next);
}

function requireAdmin(req, res, next) {
  asyncRoute(async () => {
    const session = await db.getSessionFromReq(req, ADMIN_COOKIE, "admin");
    if (!session) {
      if (req.path.startsWith("/api/")) {
        return res.status(401).json({ ok: false, error: "Admin authentication required." });
      }
      return res.redirect("/admin");
    }
    req.adminSession = session;
    next();
  })(req, res, next);
}

app.get("/api/health", asyncRoute(async (req, res) => {
  res.json({
    ok: true,
    service: "pustakalaya",
    emailConfigured: db.getEmailMode() === "smtp",
    mode: db.getEmailMode(),
  });
}));

app.get("/api/achievements", asyncRoute(async (req, res) => {
  res.json({ ok: true, achievements: await db.getAchievements() });
}));

app.get("/api/books", requireReader, asyncRoute(async (req, res) => {
  res.json({ ok: true, books: await db.getBooks() });
}));

app.get("/api/auth/me", asyncRoute(async (req, res) => {
  const session = await db.getSessionFromReq(req, USER_COOKIE, "user");
  res.json({ ok: true, session: session ? session.user : null });
}));

app.post("/api/auth/register", asyncRoute(async (req, res) => {
  const result = await db.createReaderUser(req.body || {});
  if (!result.ok) return res.status(400).json(result);
  const token = await db.createSession(result.user);
  db.setSessionCookie(res, USER_COOKIE, token);
  res.status(201).json({ ok: true, session: result.user });
}));

app.post("/api/auth/login", asyncRoute(async (req, res) => {
  const user = await db.verifyUserCredentials({ ...(req.body || {}), role: "user" });
  if (!user) return res.status(401).json({ ok: false, error: "Invalid email or password." });
  const token = await db.createSession(user);
  db.setSessionCookie(res, USER_COOKIE, token);
  res.json({ ok: true, session: user });
}));

app.post("/api/auth/logout", asyncRoute(async (req, res) => {
  await db.destroySession(req, USER_COOKIE);
  db.clearSessionCookie(res, USER_COOKIE);
  res.json({ ok: true });
}));

app.post("/api/auth/request-reset", asyncRoute(async (req, res) => {
  const result = await db.issueResetCode({ email: (req.body || {}).email, role: "user" });
  res.status(result.status).json(result.body);
}));

app.post("/api/auth/verify-and-reset", asyncRoute(async (req, res) => {
  const body = req.body || {};
  if (String(body.newPassword || "").length < 6) {
    return res.status(400).json({ ok: false, error: "New password must be at least 6 characters." });
  }
  const check = await db.consumeResetCode({ email: body.email, role: "user", code: body.code });
  if (check.status !== 200) return res.status(check.status).json(check.body);
  const updated = await db.updateUserPassword({
    email: body.email,
    role: "user",
    newPassword: body.newPassword,
  });
  if (!updated.ok) return res.status(400).json(updated);
  res.json({ ok: true, message: "Password updated successfully." });
}));

app.post("/api/auth/change-password", requireReader, asyncRoute(async (req, res) => {
  const body = req.body || {};
  const valid = await db.verifyUserCredentials({
    email: req.readerSession.user.email,
    password: body.currentPassword,
    role: "user",
  });
  if (!valid) return res.status(400).json({ ok: false, error: "Current password is incorrect." });
  const updated = await db.updateUserPassword({
    email: req.readerSession.user.email,
    role: "user",
    newPassword: body.newPassword,
  });
  if (!updated.ok) return res.status(400).json(updated);
  db.clearSessionCookie(res, USER_COOKIE);
  res.json({ ok: true, message: "Password updated successfully. Please sign in again." });
}));

app.get("/api/admin/storage-mode", (req, res) => {
  res.json({ ok: true, mode: "blob" });
});

app.get("/api/admin/me", asyncRoute(async (req, res) => {
  const session = await db.getSessionFromReq(req, ADMIN_COOKIE, "admin");
  res.json({ ok: true, session: session ? session.user : null });
}));

app.post("/api/admin/login", asyncRoute(async (req, res) => {
  const user = await db.verifyUserCredentials({ ...(req.body || {}), role: "admin" });
  if (!user) return res.status(401).json({ ok: false, error: "Invalid admin email or password." });
  const token = await db.createSession(user);
  db.setSessionCookie(res, ADMIN_COOKIE, token);
  res.json({ ok: true, session: user });
}));

app.post("/api/admin/logout", asyncRoute(async (req, res) => {
  await db.destroySession(req, ADMIN_COOKIE);
  db.clearSessionCookie(res, ADMIN_COOKIE);
  res.json({ ok: true });
}));

app.post("/api/admin/request-reset", asyncRoute(async (req, res) => {
  const result = await db.issueResetCode({ email: (req.body || {}).email, role: "admin" });
  res.status(result.status).json(result.body);
}));

app.post("/api/admin/verify-and-reset", asyncRoute(async (req, res) => {
  const body = req.body || {};
  if (String(body.newPassword || "").length < 6) {
    return res.status(400).json({ ok: false, error: "New password must be at least 6 characters." });
  }
  const check = await db.consumeResetCode({ email: body.email, role: "admin", code: body.code });
  if (check.status !== 200) return res.status(check.status).json(check.body);
  const updated = await db.updateUserPassword({
    email: body.email,
    role: "admin",
    newPassword: body.newPassword,
  });
  if (!updated.ok) return res.status(400).json(updated);
  res.json({ ok: true, message: "Admin password updated successfully." });
}));

app.post("/api/admin/change-password", asyncRoute(async (req, res) => {
  const body = req.body || {};
  const session = await db.getSessionFromReq(req, ADMIN_COOKIE, "admin");
  const email = session ? session.user.email : body.email;
  const valid = await db.verifyUserCredentials({
    email,
    password: body.currentPassword,
    role: "admin",
  });
  if (!valid) {
    return res.status(400).json({ ok: false, error: "Admin email or current password is incorrect." });
  }
  const updated = await db.updateUserPassword({
    email,
    role: "admin",
    newPassword: body.newPassword,
  });
  if (!updated.ok) return res.status(400).json(updated);
  if (session) db.clearSessionCookie(res, ADMIN_COOKIE);
  res.json({ ok: true, message: "Admin password updated successfully." });
}));

app.post("/api/admin/blob-upload", requireAdmin, asyncRoute(async (req, res) => {
  try {
    const result = await handleUpload({
      body: req.body,
      request: req,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        let payload;
        try {
          payload = JSON.parse(clientPayload || "{}");
        } catch {
          throw new Error("Invalid upload request.");
        }
        const kinds = {
          cover: { folder: "covers", types: ["image/png", "image/jpeg", "image/webp", "image/gif", "image/svg+xml"], max: 4 * 1024 * 1024 },
          pdf: { folder: "pdfs", types: ["application/pdf"], max: 100 * 1024 * 1024 },
          achievement: { folder: "achievements", types: ["image/png", "image/jpeg", "image/webp", "image/gif"], max: 4 * 1024 * 1024 },
        };
        const kind = kinds[payload.kind];
        if (
          !kind ||
          !new RegExp(`^pustakalaya/${kind.folder}/[A-Za-z0-9._-]+$`).test(pathname) ||
          pathname.includes("..")
        ) {
          throw new Error("Unsupported upload type.");
        }
        return {
          allowedContentTypes: kind.types,
          maximumSizeInBytes: kind.max,
          addRandomSuffix: true,
          tokenPayload: JSON.stringify({ adminId: req.adminSession.user.id, kind: payload.kind }),
        };
      },
    });
    res.json(result);
  } catch (error) {
    if (error.message === "Admin authentication required.") {
      return res.status(401).json({ ok: false, error: error.message });
    }
    throw error;
  }
}));

app.get("/api/admin/stats", requireAdmin, asyncRoute(async (req, res) => {
  res.json({ ok: true, stats: await db.getBooksStats() });
}));

app.get("/api/admin/books", requireAdmin, asyncRoute(async (req, res) => {
  res.json({ ok: true, books: await db.getBooks() });
}));

app.get("/api/admin/achievements", requireAdmin, asyncRoute(async (req, res) => {
  res.json({ ok: true, achievements: await db.getAchievements() });
}));

app.post("/api/admin/books", requireAdmin, asyncRoute(async (req, res) => {
  const book = await db.createBook(req.body || {});
  res.status(201).json({ ok: true, book });
}));

app.put("/api/admin/books/:id", requireAdmin, asyncRoute(async (req, res) => {
  const book = await db.updateBook(req.params.id, req.body || {});
  res.json({ ok: true, book });
}));

app.delete("/api/admin/books/:id", requireAdmin, asyncRoute(async (req, res) => {
  const books = await db.deleteBook(req.params.id);
  res.json({ ok: true, books });
}));

app.post("/api/admin/books/reset", requireAdmin, asyncRoute(async (req, res) => {
  res.json({ ok: true, books: await db.resetBooksToDefaults() });
}));

app.post("/api/admin/achievements", requireAdmin, asyncRoute(async (req, res) => {
  const achievement = await db.createAchievement(req.body || {});
  res.status(201).json({ ok: true, achievement });
}));

app.put("/api/admin/achievements/:id", requireAdmin, asyncRoute(async (req, res) => {
  const achievement = await db.updateAchievement(req.params.id, req.body || {});
  res.json({ ok: true, achievement });
}));

app.delete("/api/admin/achievements/:id", requireAdmin, asyncRoute(async (req, res) => {
  res.json({ ok: true, achievements: await db.deleteAchievement(req.params.id) });
}));

app.get("/api/media", asyncRoute(async (req, res) => {
  const pathname = String(req.query.path || "");
  if (!pathname || pathname.length > 512) return res.status(400).send("Bad Request");
  const reference = await db.getMediaReference(pathname);
  if (!reference) return res.status(404).send("Not Found");
  if (reference.protected && !(await db.getSessionFromReq(req, USER_COOKIE, "user"))) {
    return res.status(401).send("Sign in required.");
  }
  const media = await db.resolvePrivateMedia(pathname);
  if (!media || media.statusCode !== 200) return res.status(404).send("Not Found");
  res.setHeader("Content-Type", media.blob.contentType || reference.type || "application/octet-stream");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", reference.protected ? "private, no-store" : "public, max-age=3600");
  if (reference.protected) res.setHeader("Content-Disposition", "inline");
  Readable.fromWeb(media.stream).pipe(res);
}));

app.get("/admin", (req, res) => res.redirect("/admin-app/index.html"));
app.get("/admin/login", (req, res) => res.redirect("/admin-app/index.html"));
app.get("/admin/dashboard", (req, res) => res.redirect("/admin-app/dashboard.html"));
app.get("/admin/logout", (req, res) => res.redirect("/admin-app/logout.html"));
app.get("/admin/recover", (req, res) => {
  const query = req.originalUrl.slice("/admin/recover".length);
  res.redirect(`/admin-app/recover.html${query}`);
});
app.get("/dashboard", (req, res) => res.redirect("/admin-app/dashboard.html"));
app.get("/recover-admin", (req, res) => res.redirect("/admin-app/recover.html"));
app.get(
  ["/admin-app/dashboard", "/admin-app/dashboard.html"],
  requireAdmin,
  (req, res) => res.sendFile(path.join(ROOT_DIR, "admin-app", "dashboard.html"))
);

const READER_PAGES = {
  "/books": "books.html",
  "/books.html": "books.html",
  "/biography": "biography.html",
  "/biography.html": "biography.html",
  "/biography-en": "biography-en.html",
  "/biography-en.html": "biography-en.html",
};

app.get(Object.keys(READER_PAGES), requireReader, (req, res) => {
  res.sendFile(path.join(ROOT_DIR, READER_PAGES[req.path]));
});

app.use("/books", requireReader, express.static(path.join(ROOT_DIR, "books")));
app.use("/uploads/pdfs", requireReader, express.static(path.join(ROOT_DIR, "uploads", "pdfs")));

const PUBLIC_PAGES = {
  "/": "index.html",
  "/index.html": "index.html",
  "/achievements": "achievements.html",
  "/achievements.html": "achievements.html",
  "/login": "login.html",
  "/login.html": "login.html",
  "/signup": "signup.html",
  "/signup.html": "signup.html",
  "/logout": "logout.html",
  "/logout.html": "logout.html",
  "/recover": "recover.html",
  "/recover.html": "recover.html",
};

app.get(Object.keys(PUBLIC_PAGES), (req, res) => {
  res.sendFile(path.join(ROOT_DIR, PUBLIC_PAGES[req.path]));
});

app.use("/css", express.static(path.join(ROOT_DIR, "css")));
app.use("/js", express.static(path.join(ROOT_DIR, "js")));
app.use("/images", express.static(path.join(ROOT_DIR, "images")));

const PUBLIC_ADMIN_FILES = {
  "/": "index.html",
  "/index": "index.html",
  "/index.html": "index.html",
  "/login": "index.html",
  "/login.html": "index.html",
  "/recover": "recover.html",
  "/recover.html": "recover.html",
  "/logout": "logout.html",
  "/logout.html": "logout.html",
  "/admin.js": "admin.js",
  "/blob-upload.bundle.js": "blob-upload.bundle.js",
  "/blob-upload.mjs": "blob-upload.mjs",
};

app.use("/admin-app", (req, res, next) => {
  let decoded;
  try {
    decoded = decodeURIComponent(req.path || "/");
  } catch {
    return res.status(400).send("Bad Request");
  }
  const normalized = path.posix.normalize(decoded).toLowerCase();
  if (normalized === "/dashboard" || normalized === "/dashboard.html" || normalized === "/dashboard/") {
    return requireAdmin(req, res, (err) => {
      if (err) return next(err);
      return res.sendFile(path.join(ROOT_DIR, "admin-app", "dashboard.html"));
    });
  }
  const safeFile = PUBLIC_ADMIN_FILES[normalized];
  if (safeFile) {
    return res.sendFile(path.join(ROOT_DIR, "admin-app", safeFile));
  }
  return res.status(404).send("Not Found");
});

app.use(express.static(PUBLIC_DIR, { extensions: ["html"] }));

app.use((req, res) => res.status(404).send("Not Found"));

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  console.error("[VERCEL APP ERROR]", error);
  const status = Number(error.status) >= 400 && Number(error.status) < 600 ? Number(error.status) : 500;
  res.status(status).json({
    ok: false,
    error: status < 500 ? error.message : "The request could not be completed.",
  });
});

module.exports = app;
