/**
 * THE PUSTAKALAYA — Shared Backend Database, Auth & Email Helper
 * --------------------------------------------------------------------
 * Shared by BOTH:
 *   - server.js       (Public site: http://localhost:3000)
 *   - admin-server.js (Private admin console: http://127.0.0.1:4000)
 *
 * Data persisted on disk:
 *   - data/books.json      (live catalogue shared by both servers)
 *   - data/users.json      (salted SHA-256 hashed user & owner admin accounts)
 *   - data/sessions.json   (server-side opaque session tokens)
 *   - uploads/covers/      (admin-uploaded front cover images)
 *   - uploads/pdfs/        (admin-uploaded PDF books)
 */

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const nodemailer = require("nodemailer");

const ROOT_DIR = path.resolve(__dirname, "..");
const DATA_DIR = path.join(ROOT_DIR, "data");
const UPLOADS_DIR = path.join(ROOT_DIR, "uploads");
const COVERS_DIR = path.join(UPLOADS_DIR, "covers");
const PDFS_DIR = path.join(UPLOADS_DIR, "pdfs");
const ACHIEVEMENTS_DIR = path.join(UPLOADS_DIR, "achievements");

const BOOKS_FILE = path.join(DATA_DIR, "books.json");
const USERS_FILE = path.join(DATA_DIR, "users.json");
const SESSIONS_FILE = path.join(DATA_DIR, "sessions.json");
const ACHIEVEMENTS_FILE = path.join(DATA_DIR, "achievements.json");

const OWNER_ADMIN_EMAIL = String(process.env.OWNER_ADMIN_EMAIL || "").trim().toLowerCase();
const OWNER_ADMIN_PASSWORD = String(process.env.OWNER_ADMIN_PASSWORD || "");

const DEFAULT_BOOKS = [
  {
    id: "echoes-of-the-valley",
    title: "Echoes of the Valley",
    subtitle: "A Novel",
    year: "2024",
    category: "Novel",
    displayPages: "312 pp.",
    language: "English",
    isbn: "978-0-000-10001-4",
    cover: "images/covers/echoes-of-the-valley.svg",
    pdf: "books/echoes-of-the-valley.pdf",
    featured: true,
    summary:
      "Set across three monsoons in a misty foothill town, a retired surveyor returns home to map a river whose course—and whose stories—everyone remembers differently.",
  },
  {
    id: "lanterns-at-dusk",
    title: "Lanterns at Dusk",
    subtitle: "Collected Stories",
    year: "2021",
    category: "Short Stories",
    displayPages: "228 pp.",
    language: "English",
    isbn: "978-0-000-10002-1",
    cover: "images/covers/lanterns-at-dusk.svg",
    pdf: "books/lanterns-at-dusk.pdf",
    featured: false,
    summary:
      "Twelve interlocking short stories set inside rain-slick courtyards, bookshops, and night trains—exploring brief encounters that linger for decades.",
  },
  {
    id: "letters-from-the-ridge",
    title: "Letters from the Ridge",
    subtitle: "Essays & Memoir",
    year: "2019",
    category: "Essays",
    displayPages: "196 pp.",
    language: "English",
    isbn: "978-0-000-10003-8",
    cover: "images/covers/letters-from-the-ridge.svg",
    pdf: "books/letters-from-the-ridge.pdf",
    featured: false,
    summary:
      "Intimate dispatches written over ten winters from a wooden ridge-line desk—reflecting on craft, silence, correspondence, and the places that shape a writer.",
  },
  {
    id: "the-quiet-archivist",
    title: "The Quiet Archivist",
    subtitle: "Historical Fiction",
    year: "2016",
    category: "Novel",
    displayPages: "384 pp.",
    language: "English",
    isbn: "978-0-000-10004-5",
    cover: "images/covers/the-quiet-archivist.svg",
    pdf: "books/the-quiet-archivist.pdf",
    featured: false,
    summary:
      "Inside a timber-lined municipal archive in 1954, a young cataloger uncovers an unindexed folio of unsigned letters that alters the history of the city.",
  },
];

const DEFAULT_ACHIEVEMENTS = [
  {
    id: "himalayan-literary-prize-2024",
    year: "2024",
    category: "Award",
    title: "Himalayan Literary Prize - Fiction",
    organization: "Kathmandu Book Guild",
    description: "Awarded for Echoes of the Valley, praised for its restrained prose and vivid portrait of a changing mountain town.",
  },
  {
    id: "narrative-history-fellowship-2022",
    year: "2022",
    category: "Fellowship",
    title: "Visiting Fellow in Narrative History",
    organization: "South Asian Letters Institute",
    description: "Completed a six-month archival residency researching early 20th-century postal routes and regional diaries.",
  },
];

/* ---------- Safe JSON File Helpers ---------- */
function ensureDirs() {
  [DATA_DIR, UPLOADS_DIR, COVERS_DIR, PDFS_DIR, ACHIEVEMENTS_DIR].forEach((dir) => {
    fs.mkdirSync(dir, { recursive: true });
  });
}

function readJsonFile(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(filePath, value) {
  ensureDirs();
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(value, null, 2), "utf8");
  fs.renameSync(tmpPath, filePath);
}

function initDatabase() {
  ensureDirs();

  if (!fs.existsSync(BOOKS_FILE)) {
    writeJsonAtomic(BOOKS_FILE, DEFAULT_BOOKS);
  }
  if (!fs.existsSync(ACHIEVEMENTS_FILE)) {
    writeJsonAtomic(ACHIEVEMENTS_FILE, DEFAULT_ACHIEVEMENTS);
  }

  let users = readJsonFile(USERS_FILE, []);
  if (!Array.isArray(users)) users = [];
  if (Boolean(OWNER_ADMIN_EMAIL) !== Boolean(OWNER_ADMIN_PASSWORD)) {
    throw new Error("Set both OWNER_ADMIN_EMAIL and OWNER_ADMIN_PASSWORD to seed the admin account.");
  }
  if (OWNER_ADMIN_EMAIL && OWNER_ADMIN_PASSWORD.length < 6) {
    throw new Error("OWNER_ADMIN_PASSWORD must contain at least 6 characters.");
  }
  if (OWNER_ADMIN_EMAIL) {
    const hasOwner = users.some(
      (u) =>
        u &&
        u.role === "admin" &&
        String(u.email).toLowerCase() === OWNER_ADMIN_EMAIL
    );
    if (!hasOwner) {
      const salt = crypto.randomBytes(12).toString("hex");
      users.unshift({
        id: "admin-owner",
        name: "Admin",
        email: OWNER_ADMIN_EMAIL,
        role: "admin",
        salt,
        passwordHash: hashSecret(OWNER_ADMIN_PASSWORD, salt),
        createdAt: new Date().toISOString(),
      });
      writeJsonAtomic(USERS_FILE, users);
    }
  }

  if (!fs.existsSync(SESSIONS_FILE)) {
    writeJsonAtomic(SESSIONS_FILE, {});
  }
}

/* ---------- Hashing & Helpers ---------- */
function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function hashSecret(value, salt) {
  return crypto.createHash("sha256").update(`${salt}:${value}`).digest("hex");
}

function timingSafeHexEqual(hexA, hexB) {
  try {
    const a = Buffer.from(String(hexA || ""), "hex");
    const b = Buffer.from(String(hexB || ""), "hex");
    if (a.length === 0 || a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

function slugify(text) {
  return (
    String(text || "book")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "book"
  );
}

function escapeXml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function generateCoverSvgDataUrl(title, subtitle, category) {
  const safeTitle = escapeXml(String(title || "Untitled").toUpperCase().slice(0, 26));
  const safeSub = escapeXml(String(subtitle || category || "Edition").slice(0, 32));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 900" width="600" height="900">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#19161b"/><stop offset="55%" stop-color="#131317"/><stop offset="100%" stop-color="#221b14"/></linearGradient></defs>
    <rect width="600" height="900" fill="url(#g)"/>
    <rect x="28" y="28" width="544" height="844" fill="none" stroke="#d4a96a" stroke-opacity="0.55" stroke-width="1.2"/>
    <rect x="38" y="38" width="524" height="824" fill="none" stroke="#f3efe6" stroke-opacity="0.14" stroke-width="0.8"/>
    <circle cx="300" cy="480" r="110" fill="none" stroke="#d4a96a" stroke-opacity="0.32" stroke-width="1"/>
    <circle cx="300" cy="480" r="76" fill="none" stroke="#d4a96a" stroke-opacity="0.18" stroke-width="1"/>
    <text x="300" y="92" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="12" letter-spacing="4.5" fill="#d4a96a">THE PUSTAKALAYA</text>
    <line x1="250" y1="112" x2="350" y2="112" stroke="#d4a96a" stroke-opacity="0.45" stroke-width="1"/>
    <text x="300" y="210" text-anchor="middle" font-family="Georgia, serif" font-size="34" letter-spacing="2" fill="#f3efe6">${safeTitle}</text>
    <text x="300" y="252" text-anchor="middle" font-family="Georgia, serif" font-style="italic" font-size="20" fill="#e2be86">${safeSub}</text>
    <line x1="220" y1="798" x2="380" y2="798" stroke="#d4a96a" stroke-opacity="0.4" stroke-width="0.8"/>
    <text x="300" y="828" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="11" letter-spacing="4" fill="#f3efe6" fill-opacity="0.65">ARCHIVAL EDITION</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/* ---------- Users CRUD ---------- */
function getUsers() {
  initDatabase();
  const users = readJsonFile(USERS_FILE, []);
  return Array.isArray(users) ? users : [];
}

function saveUsers(users) {
  writeJsonAtomic(USERS_FILE, users);
}

function findUser(email, role) {
  const cleanEmail = normalizeEmail(email);
  return getUsers().find(
    (u) => u && u.email.toLowerCase() === cleanEmail && (!role || u.role === role)
  );
}

function createReaderUser({ name, email, password }) {
  const cleanName = String(name || "").trim();
  const cleanEmail = normalizeEmail(email);
  const cleanPassword = String(password || "");

  if (cleanName.length < 2) return { ok: false, error: "Please enter your full name." };
  if (!isValidEmail(cleanEmail)) return { ok: false, error: "Please enter a valid email address." };
  if (OWNER_ADMIN_EMAIL && cleanEmail === OWNER_ADMIN_EMAIL) {
    return { ok: false, error: "This email address cannot be registered." };
  }
  if (cleanPassword.length < 6) {
    return { ok: false, error: "Password must be at least 6 characters." };
  }

  const users = getUsers();
  if (users.some((u) => u.email.toLowerCase() === cleanEmail)) {
    return { ok: false, error: "An account with this email already exists." };
  }

  const salt = crypto.randomBytes(12).toString("hex");
  const user = {
    id: `user-${Date.now()}`,
    name: cleanName,
    email: cleanEmail,
    role: "user",
    salt,
    passwordHash: hashSecret(cleanPassword, salt),
    createdAt: new Date().toISOString(),
  };

  users.push(user);
  saveUsers(users);
  return {
    ok: true,
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
  };
}

function verifyUserCredentials({ email, password, role }) {
  const user = findUser(email, role);
  if (!user) return null;
  const candidate = hashSecret(String(password || ""), user.salt);
  if (!timingSafeHexEqual(candidate, user.passwordHash)) return null;
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

function updateUserPassword({ email, role, newPassword }) {
  const cleanPassword = String(newPassword || "");
  if (cleanPassword.length < 6) {
    return { ok: false, error: "New password must be at least 6 characters." };
  }
  const cleanEmail = normalizeEmail(email);
  const users = getUsers();
  const idx = users.findIndex(
    (u) => u.email.toLowerCase() === cleanEmail && u.role === role
  );
  if (idx === -1) return { ok: false, error: "Account not found." };

  const newSalt = crypto.randomBytes(12).toString("hex");
  users[idx] = {
    ...users[idx],
    salt: newSalt,
    passwordHash: hashSecret(cleanPassword, newSalt),
    updatedAt: new Date().toISOString(),
  };
  saveUsers(users);
  return { ok: true };
}

/* ---------- Cookie Sessions ---------- */
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function parseCookies(req) {
  const header = String((req.headers && req.headers.cookie) || "");
  const out = {};
  header.split(";").forEach((part) => {
    const idx = part.indexOf("=");
    if (idx === -1) return;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    out[k] = decodeURIComponent(v);
  });
  return out;
}

function createSession(user) {
  initDatabase();
  const sessions = readJsonFile(SESSIONS_FILE, {});
  const token = crypto.randomBytes(32).toString("hex");
  const now = Date.now();
  // Prune expired sessions occasionally
  for (const [k, s] of Object.entries(sessions)) {
    if (!s || now > s.expiresAt) delete sessions[k];
  }
  sessions[token] = {
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS,
  };
  writeJsonAtomic(SESSIONS_FILE, sessions);
  return token;
}

function getSessionFromReq(req, cookieName, requiredRole) {
  const cookies = parseCookies(req);
  const token = cookies[cookieName];
  if (!token) return null;
  const sessions = readJsonFile(SESSIONS_FILE, {});
  const entry = sessions[token];
  if (!entry || Date.now() > entry.expiresAt) {
    if (entry) {
      delete sessions[token];
      writeJsonAtomic(SESSIONS_FILE, sessions);
    }
    return null;
  }
  if (requiredRole && entry.user.role !== requiredRole) return null;
  return { token, user: entry.user };
}

function destroySession(req, cookieName) {
  const cookies = parseCookies(req);
  const token = cookies[cookieName];
  if (!token) return;
  const sessions = readJsonFile(SESSIONS_FILE, {});
  if (sessions[token]) {
    delete sessions[token];
    writeJsonAtomic(SESSIONS_FILE, sessions);
  }
}

function setSessionCookie(res, cookieName, token) {
  res.setHeader(
    "Set-Cookie",
    `${cookieName}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`
  );
}

function clearSessionCookie(res, cookieName) {
  res.setHeader(
    "Set-Cookie",
    `${cookieName}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`
  );
}

/* ---------- Books CRUD + Disk Uploads ---------- */
function getAchievements() {
  initDatabase();
  const achievements = readJsonFile(ACHIEVEMENTS_FILE, DEFAULT_ACHIEVEMENTS);
  return Array.isArray(achievements) ? achievements : [];
}

function saveAchievements(achievements) {
  writeJsonAtomic(ACHIEVEMENTS_FILE, achievements);
  return achievements;
}

function createAchievement(payload) {
  const year = String(payload.year || "").trim();
  const category = String(payload.category || "").trim();
  const title = String(payload.title || "").trim();
  const organization = String(payload.organization || "").trim();
  const description = String(payload.description || "").trim();
  if (!title || !category) {
    throw new Error("Achievement title and category are required.");
  }
  const achievements = getAchievements();
  let image = String(payload.image || "").trim();
  if (payload.imageDataUrl) {
    image = saveDataUrlFile({
        dataUrl: payload.imageDataUrl,
        targetDir: ACHIEVEMENTS_DIR,
        publicPrefix: "uploads/achievements",
        baseName: title,
        allowedExts: [".png", ".jpg", ".webp", ".gif"],
        maxBytes: 4 * 1024 * 1024,
      });
    if (!image) throw new Error("Invalid achievement photo upload.");
  }
  const achievement = {
    id: `achievement-${Date.now().toString(36)}-${crypto.randomBytes(3).toString("hex")}`,
    year,
    category,
    title,
    organization,
    description,
    image,
  };
  saveAchievements([achievement, ...achievements]);
  return achievement;
}

function updateAchievement(id, payload) {
  const achievements = getAchievements();
  const index = achievements.findIndex((item) => item.id === id);
  if (index === -1) throw new Error("Achievement not found.");
  const year = String(payload.year ?? achievements[index].year ?? "").trim();
  const category = String(payload.category ?? achievements[index].category ?? "").trim();
  const title = String(payload.title ?? achievements[index].title ?? "").trim();
  const organization = String(payload.organization ?? achievements[index].organization ?? "").trim();
  const description = String(payload.description ?? achievements[index].description ?? "").trim();
  if (!title || !category) throw new Error("Achievement title and category are required.");
  let image = String(payload.image ?? achievements[index].image ?? "").trim();
  if (payload.imageDataUrl) {
    const savedImage = saveDataUrlFile({
      dataUrl: payload.imageDataUrl,
      targetDir: ACHIEVEMENTS_DIR,
      publicPrefix: "uploads/achievements",
      baseName: title,
      allowedExts: [".png", ".jpg", ".webp", ".gif"],
      maxBytes: 4 * 1024 * 1024,
    });
    if (!savedImage) throw new Error("Invalid achievement photo upload.");
    removeUploadedFileIfOwned(achievements[index].image);
    image = savedImage;
  } else if (payload.removeImage) {
    removeUploadedFileIfOwned(achievements[index].image);
    image = "";
  }
  achievements[index] = { ...achievements[index], year, category, title, organization, description, image };
  saveAchievements(achievements);
  return achievements[index];
}

function deleteAchievement(id) {
  const achievements = getAchievements();
  const next = achievements.filter((item) => item.id !== id);
  if (next.length === achievements.length) throw new Error("Achievement not found.");
  removeUploadedFileIfOwned(achievements.find((item) => item.id === id).image);
  saveAchievements(next);
  return next;
}

function getBooks() {
  initDatabase();
  const books = readJsonFile(BOOKS_FILE, DEFAULT_BOOKS);
  return Array.isArray(books) ? books : [];
}

function saveBooks(books) {
  writeJsonAtomic(BOOKS_FILE, books);
}

function saveDataUrlFile({ dataUrl, targetDir, publicPrefix, baseName, allowedExts, maxBytes }) {
  const match = String(dataUrl || "").match(/^data:([^;]+);base64,(.+)$/i);
  if (!match) return null;
  const mime = match[1].toLowerCase();
  const base64 = match[2];

  const mimeToExt = {
    "application/pdf": ".pdf",
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/webp": ".webp",
    "image/gif": ".gif",
    "image/svg+xml": ".svg",
  };
  const ext = mimeToExt[mime];
  if (!ext || (allowedExts && !allowedExts.includes(ext))) {
    throw new Error(`Unsupported file type: ${mime}`);
  }

  const buf = Buffer.from(base64, "base64");
  if (maxBytes && buf.length > maxBytes) {
    throw new Error(`File must not exceed ${Math.floor(maxBytes / (1024 * 1024))} MB.`);
  }
  const fileName = `${slugify(baseName)}-${Date.now().toString(36)}${ext}`;
  const dest = path.join(targetDir, fileName);
  fs.mkdirSync(targetDir, { recursive: true });
  fs.writeFileSync(dest, buf);
  return `${publicPrefix}/${fileName}`;
}

function removeUploadedFileIfOwned(relPath) {
  const clean = String(relPath || "").replace(/\\/g, "/");
  if (!clean.startsWith("uploads/") && !clean.startsWith("/uploads/")) return;
  const normalized = clean.replace(/^\/+/, "");
  const abs = path.resolve(ROOT_DIR, normalized);
  if (!abs.startsWith(UPLOADS_DIR)) return;
  try {
    if (fs.existsSync(abs)) fs.unlinkSync(abs);
  } catch {
    // Non-fatal cleanup
  }
}

function createBook(payload) {
  const title = String(payload.title || "").trim();
  const category = String(payload.category || "").trim();
  const summary = String(payload.summary || "").trim();
  if (!title) throw new Error("Book title is required.");
  if (!category) throw new Error("Category is required.");
  if (!summary) throw new Error("Short description is required.");

  let pdfPath = String(payload.pdf || "").trim();
  if (payload.pdfDataUrl) {
    pdfPath = saveDataUrlFile({
      dataUrl: payload.pdfDataUrl,
      targetDir: PDFS_DIR,
      publicPrefix: "uploads/pdfs",
      baseName: title,
      allowedExts: [".pdf"],
    });
  }
  if (!pdfPath) throw new Error("Please upload a PDF file or provide a PDF path/URL.");

  let coverPath = String(payload.cover || "").trim();
  if (payload.coverDataUrl) {
    coverPath = saveDataUrlFile({
      dataUrl: payload.coverDataUrl,
      targetDir: COVERS_DIR,
      publicPrefix: "uploads/covers",
      baseName: title,
      allowedExts: [".png", ".jpg", ".webp", ".gif", ".svg"],
    });
  }
  if (!coverPath) {
    coverPath = generateCoverSvgDataUrl(title, payload.subtitle, category);
  }

  const books = getBooks();
  let id = slugify(title);
  if (books.some((b) => b.id === id)) {
    id = `${id}-${Date.now().toString(36).slice(-4)}`;
  }

  const book = {
    id,
    title,
    subtitle: String(payload.subtitle || "Edition").trim(),
    year: String(payload.year || new Date().getFullYear()).trim(),
    category,
    displayPages: String(payload.displayPages || "PDF").trim(),
    language: String(payload.language || "English").trim(),
    isbn: String(payload.isbn || "").trim(),
    cover: coverPath,
    pdf: pdfPath,
    featured: Boolean(payload.featured),
    summary,
  };

  if (book.featured) {
    books.forEach((b) => {
      b.featured = false;
    });
  }
  books.unshift(book);
  saveBooks(books);
  return book;
}

function updateBook(id, payload) {
  const books = getBooks();
  const idx = books.findIndex((b) => b.id === id);
  if (idx === -1) throw new Error("Book not found.");
  const existing = books[idx];

  let nextPdf =
    payload.pdf !== undefined && String(payload.pdf).trim()
      ? String(payload.pdf).trim()
      : existing.pdf;

  if (payload.pdfDataUrl) {
    const saved = saveDataUrlFile({
      dataUrl: payload.pdfDataUrl,
      targetDir: PDFS_DIR,
      publicPrefix: "uploads/pdfs",
      baseName: payload.title || existing.title,
      allowedExts: [".pdf"],
    });
    removeUploadedFileIfOwned(existing.pdf);
    nextPdf = saved;
  }

  let nextCover =
    payload.cover !== undefined && String(payload.cover).trim()
      ? String(payload.cover).trim()
      : existing.cover;

  if (payload.coverDataUrl) {
    const saved = saveDataUrlFile({
      dataUrl: payload.coverDataUrl,
      targetDir: COVERS_DIR,
      publicPrefix: "uploads/covers",
      baseName: payload.title || existing.title,
      allowedExts: [".png", ".jpg", ".webp", ".gif", ".svg"],
    });
    removeUploadedFileIfOwned(existing.cover);
    nextCover = saved;
  }

  const next = {
    ...existing,
    title: payload.title !== undefined ? String(payload.title).trim() : existing.title,
    subtitle:
      payload.subtitle !== undefined ? String(payload.subtitle).trim() : existing.subtitle,
    year: payload.year !== undefined ? String(payload.year).trim() : existing.year,
    category:
      payload.category !== undefined ? String(payload.category).trim() : existing.category,
    displayPages:
      payload.displayPages !== undefined
        ? String(payload.displayPages).trim()
        : existing.displayPages,
    language:
      payload.language !== undefined ? String(payload.language).trim() : existing.language,
    isbn: payload.isbn !== undefined ? String(payload.isbn).trim() : existing.isbn,
    summary: payload.summary !== undefined ? String(payload.summary).trim() : existing.summary,
    featured: payload.featured !== undefined ? Boolean(payload.featured) : existing.featured,
    cover: nextCover,
    pdf: nextPdf,
  };

  if (next.featured) {
    books.forEach((b) => {
      b.featured = false;
    });
  }

  books[idx] = next;
  saveBooks(books);
  return next;
}

function deleteBook(id) {
  const books = getBooks();
  const target = books.find((b) => b.id === id);
  if (!target) throw new Error("Book not found.");
  const next = books.filter((b) => b.id !== id);
  saveBooks(next);
  removeUploadedFileIfOwned(target.pdf);
  removeUploadedFileIfOwned(target.cover);
  return next;
}

function resetBooksToDefaults() {
  const current = getBooks();
  current.forEach((b) => {
    removeUploadedFileIfOwned(b.pdf);
    removeUploadedFileIfOwned(b.cover);
  });
  saveBooks(DEFAULT_BOOKS.map((b) => ({ ...b })));
  return getBooks();
}

/* ---------- SMTP Email & OTP Store ---------- */
const resetCodes = new Map();
const CODE_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_VERIFY_ATTEMPTS = 5;

function hasSmtpConfig() {
  return Boolean(
    process.env.SMTP_HOST &&
      process.env.SMTP_USER &&
      process.env.SMTP_PASS &&
      process.env.SMTP_PASS !== "your-16-char-app-password"
  );
}

let cachedTransporter = null;
function getTransporter() {
  if (!hasSmtpConfig()) return null;
  if (!cachedTransporter) {
    const port = Number(process.env.SMTP_PORT) || 465;
    const secure =
      process.env.SMTP_SECURE !== undefined
        ? String(process.env.SMTP_SECURE).toLowerCase() === "true"
        : port === 465;
    cachedTransporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  }
  return cachedTransporter;
}

function getEmailMode() {
  if (hasSmtpConfig()) return "smtp";
  if (String(process.env.EMAIL_DEV_CONSOLE).toLowerCase() === "true") return "dev-console";
  return "unconfigured";
}

function buildResetEmailHtml({ code, role }) {
  const title = role === "admin" ? "Owner Admin Password Reset" : "Password Reset Request";
  return `
  <div style="margin:0;padding:32px 16px;background:#0e0e10;font-family:Inter,Arial,sans-serif;color:#f3efe6;">
    <div style="max-width:520px;margin:0 auto;background:#15151a;border:1px solid rgba(212,169,106,0.38);padding:32px;">
      <p style="margin:0 0 8px;font-size:11px;letter-spacing:0.18em;text-transform:uppercase;color:#d4a96a;">The Pustakalaya</p>
      <h1 style="margin:0 0 16px;font-family:Georgia,'Times New Roman',serif;font-weight:400;font-size:28px;color:#f3efe6;">${title}</h1>
      <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#b0a99d;">Use this one-time 6-digit code to reset your password. It expires in <strong>10 minutes</strong>.</p>
      <div style="margin:24px 0;padding:18px;text-align:center;background:#0e0e10;border:1px solid rgba(212,169,106,0.45);">
        <span style="font-family:ui-monospace,Consolas,monospace;font-size:32px;letter-spacing:0.28em;color:#d4a96a;font-weight:600;">${code}</span>
      </div>
      <p style="margin:0;font-size:12px;line-height:1.6;color:#837d72;">If you did not request this reset, you can safely ignore this email.</p>
    </div>
  </div>`;
}

async function issueResetCode({ email, role }) {
  const cleanEmail = normalizeEmail(email);
  if (!isValidEmail(cleanEmail)) {
    return { status: 400, body: { ok: false, error: "Please enter a valid email address." } };
  }

  const user = findUser(cleanEmail, role);
  if (!user) {
    return {
      status: 400,
      body: {
        ok: false,
        error:
          role === "admin"
            ? "Email does not match the registered admin account."
            : "No reader account found with that email address.",
      },
    };
  }

  const key = `${role}:${cleanEmail}`;
  const existing = resetCodes.get(key);
  if (existing && Date.now() - existing.lastSentAt < RESEND_COOLDOWN_MS) {
    const waitSec = Math.ceil((RESEND_COOLDOWN_MS - (Date.now() - existing.lastSentAt)) / 1000);
    return {
      status: 429,
      body: { ok: false, error: `Please wait ${waitSec}s before requesting another code.` },
    };
  }

  const code = String(crypto.randomInt(100000, 1000000));
  const salt = crypto.randomBytes(12).toString("hex");
  const codeHash = hashSecret(code, salt);

  const tx = getTransporter();
  if (tx) {
    try {
      await tx.sendMail({
        from: process.env.EMAIL_FROM || process.env.SMTP_USER,
        to: cleanEmail,
        subject:
          role === "admin"
            ? "The Pustakalaya — Admin Password Reset Code"
            : "The Pustakalaya — Password Reset Code",
        text: `Your The Pustakalaya password reset code is: ${code}\n\nThis code expires in 10 minutes.`,
        html: buildResetEmailHtml({ code, role }),
      });
    } catch (err) {
      console.error("[EMAIL ERROR]", err.message);
      return {
        status: 502,
        body: { ok: false, error: "Failed to send reset email. Check SMTP settings in .env." },
      };
    }
  } else if (String(process.env.EMAIL_DEV_CONSOLE).toLowerCase() === "true") {
    console.log(`\n[DEV EMAIL PREVIEW] To: ${cleanEmail} | Role: ${role} | Reset Code: ${code} (valid 10m)\n`);
  } else {
    return {
      status: 503,
      body: {
        ok: false,
        error: "Email server is not configured yet. Copy .env.example to .env and add SMTP credentials.",
      },
    };
  }

  resetCodes.set(key, {
    codeHash,
    salt,
    expiresAt: Date.now() + CODE_TTL_MS,
    attempts: 0,
    lastSentAt: Date.now(),
  });

  const mode = getEmailMode();
  return {
    status: 200,
    body: {
      ok: true,
      mode,
      expiresInMinutes: 10,
      message:
        mode === "smtp"
          ? "A 6-digit verification code has been emailed to you."
          : "Dev preview mode: check the server terminal for your 6-digit reset code.",
    },
  };
}

function consumeResetCode({ email, role, code }) {
  const cleanEmail = normalizeEmail(email);
  const cleanCode = String(code || "").trim();
  if (!isValidEmail(cleanEmail) || !/^\d{6}$/.test(cleanCode)) {
    return { status: 400, body: { ok: false, error: "Please enter a valid 6-digit verification code." } };
  }

  const key = `${role}:${cleanEmail}`;
  const record = resetCodes.get(key);
  if (!record) {
    return { status: 400, body: { ok: false, error: "No active reset code found. Please request a new one." } };
  }
  if (Date.now() > record.expiresAt) {
    resetCodes.delete(key);
    return { status: 400, body: { ok: false, error: "This reset code has expired. Please request a new one." } };
  }

  record.attempts += 1;
  if (record.attempts > MAX_VERIFY_ATTEMPTS) {
    resetCodes.delete(key);
    return { status: 429, body: { ok: false, error: "Too many invalid attempts. Request a new code." } };
  }

  const candidate = hashSecret(cleanCode, record.salt);
  if (!timingSafeHexEqual(candidate, record.codeHash)) {
    return { status: 400, body: { ok: false, error: "Invalid verification code. Please try again." } };
  }

  resetCodes.delete(key);
  return { status: 200, body: { ok: true } };
}

module.exports = {
  ROOT_DIR,
  UPLOADS_DIR,
  OWNER_ADMIN_EMAIL,
  DEFAULT_BOOKS,
  DEFAULT_ACHIEVEMENTS,
  generateCoverSvgDataUrl,
  initDatabase,
  getUsers,
  findUser,
  createReaderUser,
  verifyUserCredentials,
  updateUserPassword,
  createSession,
  getSessionFromReq,
  destroySession,
  setSessionCookie,
  clearSessionCookie,
  getAchievements,
  createAchievement,
  updateAchievement,
  deleteAchievement,
  getBooks,
  createBook,
  updateBook,
  deleteBook,
  resetBooksToDefaults,
  getEmailMode,
  issueResetCode,
  consumeResetCode,
};
