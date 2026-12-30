const crypto = require("crypto");
const nodemailer = require("nodemailer");
const { neon } = require("@neondatabase/serverless");
const { del, get, put } = require("@vercel/blob");
const localDb = require("./library-db");

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const CODE_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_VERIFY_ATTEMPTS = 5;

let sql;
let initPromise;
let cachedTransporter;

function getSql() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required for the Vercel deployment.");
  }
  if (!sql) sql = neon(process.env.DATABASE_URL);
  return sql;
}

function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function inputError(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function hashLegacyPassword(password, salt) {
  return crypto.createHash("sha256").update(`${salt}:${password}`).digest("hex");
}

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}

function verifyPassword(password, user) {
  const expected = String(user.password_hash || "");
  const candidate =
    user.hash_algorithm === "sha256"
      ? hashLegacyPassword(password, user.salt)
      : hashPassword(password, user.salt);
  const expectedBuffer = Buffer.from(expected, "hex");
  const candidateBuffer = Buffer.from(candidate, "hex");
  return (
    expectedBuffer.length > 0 &&
    expectedBuffer.length === candidateBuffer.length &&
    crypto.timingSafeEqual(expectedBuffer, candidateBuffer)
  );
}

function newPasswordCredentials(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  return {
    salt,
    hash_algorithm: "scrypt",
    password_hash: hashPassword(password, salt),
  };
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  };
}

function parseCookies(req) {
  const header = String((req.headers && req.headers.cookie) || "");
  const out = {};
  header.split(";").forEach((part) => {
    const idx = part.indexOf("=");
    if (idx === -1) return;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(value);
    } catch {
      out[key] = "";
    }
  });
  return out;
}

function getBlobPath(value) {
  if (typeof value !== "string") return "";
  if (value.startsWith("blob:")) return value.slice(5);
  if (value.startsWith("/api/media?")) {
    try {
      return new URL(value, "https://local.invalid").searchParams.get("path") || "";
    } catch {
      return "";
    }
  }
  return "";
}

function fromStoredRecord(record) {
  const result = { ...record };
  ["cover", "pdf", "image"].forEach((field) => {
    if (typeof result[field] === "string" && result[field].startsWith("blob:")) {
      result[field] = `/api/media?path=${encodeURIComponent(result[field].slice(5))}`;
    }
  });
  return result;
}

function safeBlobPath(pathname, expectedFolder) {
  const path = String(pathname || "").replace(/^\/+/, "");
  if (
    !path.startsWith(`pustakalaya/${expectedFolder}/`) ||
    path.includes("..") ||
    path.includes("\\")
  ) {
    throw inputError("Invalid uploaded file reference.");
  }
  return path;
}

async function initialize() {
  if (!initPromise) {
    initPromise = (async () => {
      const database = getSql();
      await database`CREATE TABLE IF NOT EXISTS library_users (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        role TEXT NOT NULL CHECK (role IN ('admin', 'user')),
        salt TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        hash_algorithm TEXT NOT NULL DEFAULT 'scrypt',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ
      )`;
      await database`CREATE TABLE IF NOT EXISTS library_sessions (
        token_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES library_users(id) ON DELETE CASCADE,
        role TEXT NOT NULL,
        expires_at TIMESTAMPTZ NOT NULL
      )`;
      await database`CREATE INDEX IF NOT EXISTS library_sessions_expiry_idx
        ON library_sessions (expires_at)`;
      await database`CREATE TABLE IF NOT EXISTS library_reset_codes (
        email TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('admin', 'user')),
        code_hash TEXT NOT NULL,
        salt TEXT NOT NULL,
        expires_at TIMESTAMPTZ NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        last_sent_at TIMESTAMPTZ NOT NULL,
        PRIMARY KEY (email, role)
      )`;
      await database`CREATE TABLE IF NOT EXISTS library_books (
        id TEXT PRIMARY KEY,
        position INTEGER NOT NULL,
        data JSONB NOT NULL
      )`;
      await database`CREATE TABLE IF NOT EXISTS library_achievements (
        id TEXT PRIMARY KEY,
        position INTEGER NOT NULL,
        data JSONB NOT NULL
      )`;

      const ownerEmail = normalizeEmail(process.env.OWNER_ADMIN_EMAIL);
      const ownerPassword = String(process.env.OWNER_ADMIN_PASSWORD || "");
      if (!ownerEmail || !ownerPassword) {
        throw new Error("Set OWNER_ADMIN_EMAIL and OWNER_ADMIN_PASSWORD in Vercel project settings.");
      }
      if (!isValidEmail(ownerEmail) || ownerPassword.length < 12) {
        throw new Error("Use a valid OWNER_ADMIN_EMAIL and a unique OWNER_ADMIN_PASSWORD of at least 12 characters.");
      }

      const owner = await database`SELECT id, role FROM library_users WHERE email = ${ownerEmail} LIMIT 1`;
      if (owner.length === 0) {
        const credentials = newPasswordCredentials(ownerPassword);
        await database`INSERT INTO library_users
          (id, name, email, role, salt, password_hash, hash_algorithm)
          VALUES (${"admin-" + crypto.randomUUID()}, 'Admin', ${ownerEmail}, 'admin', ${credentials.salt},
            ${credentials.password_hash}, ${credentials.hash_algorithm})
          ON CONFLICT (email) DO NOTHING`;
      } else if (owner[0].role !== "admin") {
        throw new Error("OWNER_ADMIN_EMAIL already belongs to a reader account.");
      }

      await seedRecords(database, "library_books", localDb.DEFAULT_BOOKS);
      await seedRecords(database, "library_achievements", localDb.DEFAULT_ACHIEVEMENTS);
    })().catch((error) => {
      initPromise = null;
      throw error;
    });
  }
  return initPromise;
}

async function seedRecords(database, table, records) {
  for (let index = 0; index < records.length; index += 1) {
    const record = records[index];
    await database`INSERT INTO ${database.unsafe(table)} (id, position, data)
      VALUES (${record.id}, ${index}, ${JSON.stringify(record)}::jsonb)
      ON CONFLICT (id) DO NOTHING`;
  }
}

async function getRecords(table) {
  await initialize();
  const rows = await getSql()`SELECT data FROM ${getSql().unsafe(table)} ORDER BY position ASC`;
  return rows.map((row) => (typeof row.data === "string" ? JSON.parse(row.data) : row.data));
}

async function saveRecords(table, records) {
  const database = getSql();
  for (let index = 0; index < records.length; index += 1) {
    const record = records[index];
    await database`INSERT INTO ${database.unsafe(table)} (id, position, data)
      VALUES (${record.id}, ${index}, ${JSON.stringify(record)}::jsonb)
      ON CONFLICT (id) DO UPDATE SET position = EXCLUDED.position, data = EXCLUDED.data`;
  }
  const savedIds = new Set(records.map((record) => record.id));
  const existingRows = await database`SELECT id FROM ${database.unsafe(table)}`;
  for (const row of existingRows) {
    if (!savedIds.has(row.id)) {
      await database`DELETE FROM ${database.unsafe(table)} WHERE id = ${row.id}`;
    }
  }
}

async function getBooks() {
  return (await getRecords("library_books")).map(fromStoredRecord);
}

async function getAchievements() {
  return (await getRecords("library_achievements")).map(fromStoredRecord);
}

async function getUsers() {
  await initialize();
  return getSql()`SELECT id, name, email, role, salt, password_hash, hash_algorithm,
    created_at, updated_at FROM library_users ORDER BY created_at ASC`;
}

async function countUsers() {
  await initialize();
  const rows = await getSql()`SELECT COUNT(*)::int AS count FROM library_users`;
  return rows[0].count;
}

async function findUser(email, role) {
  await initialize();
  const normalized = normalizeEmail(email);
  const rows = role
    ? await getSql()`SELECT * FROM library_users WHERE email = ${normalized} AND role = ${role} LIMIT 1`
    : await getSql()`SELECT * FROM library_users WHERE email = ${normalized} LIMIT 1`;
  return rows[0] || null;
}

async function createReaderUser({ name, email, password }) {
  await initialize();
  const cleanName = String(name || "").trim();
  const cleanEmail = normalizeEmail(email);
  const cleanPassword = String(password || "");
  if (cleanName.length < 2) return { ok: false, error: "Please enter your full name." };
  if (!isValidEmail(cleanEmail)) return { ok: false, error: "Please enter a valid email address." };
  if (cleanEmail === normalizeEmail(process.env.OWNER_ADMIN_EMAIL)) {
    return { ok: false, error: "This email address cannot be registered." };
  }
  if (cleanPassword.length < 6) return { ok: false, error: "Password must be at least 6 characters." };
  const credentials = newPasswordCredentials(cleanPassword);
  const id = `user-${crypto.randomUUID()}`;
  try {
    const rows = await getSql()`INSERT INTO library_users
      (id, name, email, role, salt, password_hash, hash_algorithm)
      VALUES (${id}, ${cleanName}, ${cleanEmail}, 'user', ${credentials.salt},
        ${credentials.password_hash}, ${credentials.hash_algorithm})
      RETURNING id, name, email, role`;
    return { ok: true, user: publicUser(rows[0]) };
  } catch (error) {
    if (error.code === "23505") {
      return { ok: false, error: "An account with this email already exists." };
    }
    throw error;
  }
}

async function verifyUserCredentials({ email, password, role }) {
  const user = await findUser(email, role);
  if (!user || !verifyPassword(String(password || ""), user)) return null;
  return publicUser(user);
}

async function updateUserPassword({ email, role, newPassword }) {
  await initialize();
  const cleanPassword = String(newPassword || "");
  if (cleanPassword.length < 6) return { ok: false, error: "New password must be at least 6 characters." };
  const normalized = normalizeEmail(email);
  const credentials = newPasswordCredentials(cleanPassword);
  const rows = await getSql()`UPDATE library_users
    SET salt = ${credentials.salt}, password_hash = ${credentials.password_hash},
        hash_algorithm = ${credentials.hash_algorithm}, updated_at = NOW()
    WHERE email = ${normalized} AND role = ${role}
    RETURNING id`;
  if (rows.length === 0) return { ok: false, error: "Account not found." };
  await getSql()`DELETE FROM library_sessions WHERE user_id = ${rows[0].id}`;
  return { ok: true };
}

async function createSession(user) {
  await initialize();
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  await getSql()`DELETE FROM library_sessions WHERE expires_at < NOW()`;
  await getSql()`INSERT INTO library_sessions (token_hash, user_id, role, expires_at)
    VALUES (${tokenHash}, ${user.id}, ${user.role}, ${new Date(Date.now() + SESSION_TTL_MS).toISOString()})`;
  return token;
}

async function getSessionFromReq(req, cookieName, requiredRole) {
  await initialize();
  const token = parseCookies(req)[cookieName];
  if (!token || token.length > 256) return null;
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  const rows = requiredRole
    ? await getSql()`SELECT s.token_hash, s.expires_at, u.id, u.name, u.email, u.role
      FROM library_sessions s JOIN library_users u ON u.id = s.user_id
      WHERE s.token_hash = ${tokenHash} AND s.role = ${requiredRole} AND s.expires_at > NOW() LIMIT 1`
    : await getSql()`SELECT s.token_hash, s.expires_at, u.id, u.name, u.email, u.role
      FROM library_sessions s JOIN library_users u ON u.id = s.user_id
      WHERE s.token_hash = ${tokenHash} AND s.expires_at > NOW() LIMIT 1`;
  if (rows.length === 0) return null;
  return { token, user: publicUser(rows[0]) };
}

async function destroySession(req, cookieName) {
  await initialize();
  const token = parseCookies(req)[cookieName];
  if (!token || token.length > 256) return;
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  await getSql()`DELETE FROM library_sessions WHERE token_hash = ${tokenHash}`;
}

function setSessionCookie(res, cookieName, token) {
  res.setHeader(
    "Set-Cookie",
    `${cookieName}=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`
  );
}

function clearSessionCookie(res, cookieName) {
  res.setHeader("Set-Cookie", `${cookieName}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`);
}

function parseDataUrl(dataUrl, allowedMimeTypes, maxBytes) {
  const match = String(dataUrl || "").match(/^data:([^;]+);base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) throw inputError("Invalid file upload.");
  const contentType = match[1].toLowerCase();
  if (!allowedMimeTypes.includes(contentType)) throw inputError(`Unsupported file type: ${contentType}`);
  const buffer = Buffer.from(match[2], "base64");
  if (buffer.length > maxBytes) {
    throw inputError(`File must not exceed ${Math.floor(maxBytes / (1024 * 1024))} MB.`);
  }
  return { contentType, buffer };
}

async function storeDataUrl(dataUrl, folder, baseName, allowedMimeTypes, maxBytes) {
  const { contentType, buffer } = parseDataUrl(dataUrl, allowedMimeTypes, maxBytes);
  const extension = {
    "application/pdf": ".pdf",
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/webp": ".webp",
    "image/gif": ".gif",
    "image/svg+xml": ".svg",
  }[contentType];
  const safeName = String(baseName || "file")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48) || "file";
  const blob = await put(`pustakalaya/${folder}/${safeName}-${crypto.randomUUID()}${extension}`, buffer, {
    access: "private",
    contentType,
    addRandomSuffix: false,
  });
  return blob.pathname;
}

async function deleteBlobIfOwned(value) {
  const pathname = getBlobPath(value);
  if (!pathname || !pathname.startsWith("pustakalaya/")) return;
  await del(pathname, { access: "private" });
}

async function getMediaReference(pathname) {
  await initialize();
  const marker = `blob:${pathname}`;
  const database = getSql();
  const bookRows = await database`SELECT data FROM library_books
    WHERE data->>'pdf' = ${marker} OR data->>'cover' = ${marker} LIMIT 1`;
  if (bookRows.length) {
    const record = typeof bookRows[0].data === "string" ? JSON.parse(bookRows[0].data) : bookRows[0].data;
    return { protected: record.pdf === marker, type: record.pdf === marker ? "application/pdf" : "" };
  }
  const achievementRows = await database`SELECT id FROM library_achievements
    WHERE data->>'image' = ${marker} LIMIT 1`;
  return achievementRows.length ? { protected: false, type: "" } : null;
}

async function resolvePrivateMedia(pathname) {
  return get(pathname, { access: "private" });
}

async function saveBook(payload, existing, index) {
  const title = String(payload.title ?? existing?.title ?? "").trim();
  const category = String(payload.category ?? existing?.category ?? "").trim();
  const summary = String(payload.summary ?? existing?.summary ?? "").trim();
  if (!title) throw inputError("Book title is required.");
  if (!category) throw inputError("Category is required.");
  if (!summary) throw inputError("Short description is required.");

  const pdfBlobPath = payload.pdfBlobPath
    ? safeBlobPath(payload.pdfBlobPath, "pdfs")
    : "";
  const coverBlobPath = payload.coverBlobPath
    ? safeBlobPath(payload.coverBlobPath, "covers")
    : "";
  let pdf = pdfBlobPath ? `blob:${pdfBlobPath}` : getBlobPath(payload.pdf) ? `blob:${getBlobPath(payload.pdf)}` : String(payload.pdf ?? existing?.pdf ?? "").trim();
  if (payload.pdfDataUrl) {
    const path = await storeDataUrl(payload.pdfDataUrl, "pdfs", title, ["application/pdf"], 2 * 1024 * 1024);
    pdf = `blob:${path}`;
  }
  if (!pdf) throw inputError("Please upload a PDF file or provide a PDF path/URL.");

  let cover = coverBlobPath
    ? `blob:${coverBlobPath}`
    : getBlobPath(payload.cover)
      ? `blob:${getBlobPath(payload.cover)}`
      : String(payload.cover ?? existing?.cover ?? "").trim();
  if (payload.coverDataUrl) {
    const path = await storeDataUrl(
      payload.coverDataUrl,
      "covers",
      title,
      ["image/png", "image/jpeg", "image/webp", "image/gif", "image/svg+xml"],
      2 * 1024 * 1024
    );
    cover = `blob:${path}`;
  }
  if (!cover) cover = localDb.generateCoverSvgDataUrl(title, payload.subtitle ?? existing?.subtitle, category);

  return {
    ...(existing || {}),
    id: existing?.id || String(title).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) || `book-${crypto.randomUUID()}`,
    title,
    subtitle: String(payload.subtitle ?? existing?.subtitle ?? "Edition").trim(),
    year: String(payload.year ?? existing?.year ?? new Date().getFullYear()).trim(),
    category,
    displayPages: String(payload.displayPages ?? existing?.displayPages ?? "PDF").trim(),
    language: String(payload.language ?? existing?.language ?? "English").trim(),
    isbn: String(payload.isbn ?? existing?.isbn ?? "").trim(),
    cover,
    pdf,
    featured: Boolean(payload.featured ?? existing?.featured),
    summary,
    _position: index,
  };
}

async function createBook(payload) {
  const books = await getRecords("library_books");
  const record = await saveBook(payload, null, 0);
  if (books.some((book) => book.id === record.id)) record.id = `${record.id}-${crypto.randomUUID().slice(0, 6)}`;
  if (record.featured) {
    books.forEach((book) => { book.featured = false; });
  }
  delete record._position;
  books.unshift(record);
  await saveRecords("library_books", books);
  return fromStoredRecord(record);
}

async function updateBook(id, payload) {
  const books = await getRecords("library_books");
  const index = books.findIndex((book) => book.id === id);
  if (index < 0) throw inputError("Book not found.");
  const old = books[index];
  const updated = await saveBook(payload, old, index);
  if (updated.featured) books.forEach((book) => { book.featured = false; });
  delete updated._position;
  books[index] = updated;
  await saveRecords("library_books", books);
  if (payload.pdfBlobPath || payload.pdfDataUrl) await deleteBlobIfOwned(old.pdf);
  if (payload.coverBlobPath || payload.coverDataUrl) await deleteBlobIfOwned(old.cover);
  return fromStoredRecord(updated);
}

async function deleteBook(id) {
  const books = await getRecords("library_books");
  const target = books.find((book) => book.id === id);
  if (!target) throw inputError("Book not found.");
  await saveRecords("library_books", books.filter((book) => book.id !== id));
  await Promise.all([deleteBlobIfOwned(target.pdf), deleteBlobIfOwned(target.cover)]);
  return (await getBooks());
}

async function resetBooksToDefaults() {
  const books = await getRecords("library_books");
  await Promise.all(books.flatMap((book) => [deleteBlobIfOwned(book.pdf), deleteBlobIfOwned(book.cover)]));
  const defaults = localDb.DEFAULT_BOOKS.map((book) => ({ ...book }));
  await saveRecords("library_books", defaults);
  return defaults.map(fromStoredRecord);
}

async function saveAchievement(payload, existing) {
  const year = String(payload.year ?? existing?.year ?? "").trim();
  const category = String(payload.category ?? existing?.category ?? "").trim();
  const title = String(payload.title ?? existing?.title ?? "").trim();
  if (!title || !category) throw inputError("Achievement title and category are required.");
  let image = payload.imageBlobPath
    ? `blob:${safeBlobPath(payload.imageBlobPath, "achievements")}`
    : getBlobPath(payload.image)
      ? `blob:${getBlobPath(payload.image)}`
      : String(payload.image ?? existing?.image ?? "").trim();
  if (payload.imageDataUrl) {
    image = `blob:${await storeDataUrl(
      payload.imageDataUrl,
      "achievements",
      title,
      ["image/png", "image/jpeg", "image/webp", "image/gif"],
      2 * 1024 * 1024
    )}`;
  }
  if (payload.removeImage) image = "";
  return {
    ...(existing || {}),
    id: existing?.id || `achievement-${Date.now().toString(36)}-${crypto.randomBytes(3).toString("hex")}`,
    year,
    category,
    title,
    organization: String(payload.organization ?? existing?.organization ?? "").trim(),
    description: String(payload.description ?? existing?.description ?? "").trim(),
    image,
  };
}

async function createAchievement(payload) {
  const records = await getRecords("library_achievements");
  const achievement = await saveAchievement(payload, null);
  await saveRecords("library_achievements", [achievement, ...records]);
  return fromStoredRecord(achievement);
}

async function updateAchievement(id, payload) {
  const records = await getRecords("library_achievements");
  const index = records.findIndex((record) => record.id === id);
  if (index < 0) throw inputError("Achievement not found.");
  const old = records[index];
  const updated = await saveAchievement(payload, old);
  records[index] = updated;
  await saveRecords("library_achievements", records);
  if (payload.imageBlobPath || payload.imageDataUrl || payload.removeImage) await deleteBlobIfOwned(old.image);
  return fromStoredRecord(updated);
}

async function deleteAchievement(id) {
  const records = await getRecords("library_achievements");
  const target = records.find((record) => record.id === id);
  if (!target) throw inputError("Achievement not found.");
  const next = records.filter((record) => record.id !== id);
  await saveRecords("library_achievements", next);
  await deleteBlobIfOwned(target.image);
  return next.map(fromStoredRecord);
}

async function importLocalData({ books, achievements, users }) {
  await initialize();
  await saveRecords("library_books", books);
  await saveRecords("library_achievements", achievements);

  const ownerEmail = normalizeEmail(process.env.OWNER_ADMIN_EMAIL);
  let importedUsers = 0;
  for (const user of users) {
    const email = normalizeEmail(user.email);
    if (
      user.role !== "user" ||
      !email ||
      email === ownerEmail ||
      !user.id ||
      !user.salt ||
      !/^[a-f0-9]{64}$/i.test(String(user.passwordHash || ""))
    ) {
      continue;
    }
    const imported = await getSql()`INSERT INTO library_users
      (id, name, email, role, salt, password_hash, hash_algorithm, created_at)
      VALUES (${String(user.id)}, ${String(user.name || "Reader")}, ${email}, 'user',
        ${String(user.salt)}, ${String(user.passwordHash)}, 'sha256',
        ${user.createdAt ? new Date(user.createdAt).toISOString() : new Date().toISOString()})
      ON CONFLICT (email) DO UPDATE SET
        name = EXCLUDED.name, salt = EXCLUDED.salt, password_hash = EXCLUDED.password_hash,
        hash_algorithm = 'sha256', updated_at = NOW()
      WHERE library_users.role = 'user'
      RETURNING id`;
    importedUsers += imported.length ? 1 : 0;
  }
  return {
    books: books.length,
    achievements: achievements.length,
    readerAccounts: importedUsers,
  };
}

function hasSmtpConfig() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

function getEmailMode() {
  return hasSmtpConfig() ? "smtp" : "unconfigured";
}

function getTransporter() {
  if (!hasSmtpConfig()) return null;
  if (!cachedTransporter) {
    const port = Number(process.env.SMTP_PORT) || 465;
    const secure = process.env.SMTP_SECURE !== undefined
      ? String(process.env.SMTP_SECURE).toLowerCase() === "true"
      : port === 465;
    cachedTransporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  return cachedTransporter;
}

async function issueResetCode({ email, role }) {
  await initialize();
  const cleanEmail = normalizeEmail(email);
  if (!isValidEmail(cleanEmail)) {
    return { status: 400, body: { ok: false, error: "Please enter a valid email address." } };
  }
  const user = await findUser(cleanEmail, role);
  if (!user) {
    return {
      status: 400,
      body: { ok: false, error: role === "admin" ? "Email does not match the registered admin account." : "No reader account found with that email address." },
    };
  }
  const database = getSql();
  const current = await database`SELECT last_sent_at FROM library_reset_codes
    WHERE email = ${cleanEmail} AND role = ${role} LIMIT 1`;
  if (current.length && Date.now() - new Date(current[0].last_sent_at).getTime() < RESEND_COOLDOWN_MS) {
    const waitSec = Math.ceil((RESEND_COOLDOWN_MS - (Date.now() - new Date(current[0].last_sent_at).getTime())) / 1000);
    return { status: 429, body: { ok: false, error: `Please wait ${waitSec}s before requesting another code.` } };
  }
  const transporter = getTransporter();
  if (!transporter) {
    return { status: 503, body: { ok: false, error: "Email server is not configured. Add SMTP settings in Vercel." } };
  }

  const code = String(crypto.randomInt(100000, 1000000));
  const salt = crypto.randomBytes(12).toString("hex");
  const codeHash = hashLegacyPassword(code, salt);
  const title = role === "admin" ? "Owner Admin Password Reset" : "Password Reset Request";
  const html = `<div style="font-family:Arial,sans-serif"><h1>The Pustakalaya</h1><p>${title}</p><p>Your one-time reset code is <strong>${code}</strong>. It expires in 10 minutes.</p></div>`;
  try {
    await transporter.sendMail({
      from: process.env.EMAIL_FROM || process.env.SMTP_USER,
      to: cleanEmail,
      subject: `The Pustakalaya — ${role === "admin" ? "Admin " : ""}Password Reset Code`,
      text: `Your password reset code is: ${code}\n\nIt expires in 10 minutes.`,
      html,
    });
  } catch (error) {
    console.error("[EMAIL ERROR]", error.message);
    return { status: 502, body: { ok: false, error: "Failed to send reset email. Check SMTP settings." } };
  }

  await database`INSERT INTO library_reset_codes
    (email, role, code_hash, salt, expires_at, attempts, last_sent_at)
    VALUES (${cleanEmail}, ${role}, ${codeHash}, ${salt},
      ${new Date(Date.now() + CODE_TTL_MS).toISOString()}, 0, NOW())
    ON CONFLICT (email, role) DO UPDATE SET
      code_hash = EXCLUDED.code_hash, salt = EXCLUDED.salt,
      expires_at = EXCLUDED.expires_at, attempts = 0, last_sent_at = NOW()`;
  return { status: 200, body: { ok: true, mode: "smtp", expiresInMinutes: 10, message: "A 6-digit verification code has been emailed to you." } };
}

async function consumeResetCode({ email, role, code }) {
  await initialize();
  const cleanEmail = normalizeEmail(email);
  const cleanCode = String(code || "").trim();
  if (!isValidEmail(cleanEmail) || !/^\d{6}$/.test(cleanCode)) {
    return { status: 400, body: { ok: false, error: "Please enter a valid 6-digit verification code." } };
  }
  const rows = await getSql()`UPDATE library_reset_codes SET attempts = attempts + 1
    WHERE email = ${cleanEmail} AND role = ${role} AND expires_at > NOW()
    RETURNING code_hash, salt, expires_at, attempts`;
  if (rows.length === 0) {
    await getSql()`DELETE FROM library_reset_codes WHERE email = ${cleanEmail} AND role = ${role} AND expires_at <= NOW()`;
    return { status: 400, body: { ok: false, error: "No active reset code found. Please request a new one." } };
  }
  const record = rows[0];
  if (record.attempts > MAX_VERIFY_ATTEMPTS) {
    await getSql()`DELETE FROM library_reset_codes WHERE email = ${cleanEmail} AND role = ${role}`;
    return { status: 429, body: { ok: false, error: "Too many invalid attempts. Request a new code." } };
  }
  const candidate = Buffer.from(hashLegacyPassword(cleanCode, record.salt), "hex");
  const expected = Buffer.from(record.code_hash, "hex");
  if (candidate.length !== expected.length || !crypto.timingSafeEqual(candidate, expected)) {
    return { status: 400, body: { ok: false, error: "Invalid verification code. Please try again." } };
  }
  await getSql()`DELETE FROM library_reset_codes WHERE email = ${cleanEmail} AND role = ${role}`;
  return { status: 200, body: { ok: true } };
}

async function getBooksStats() {
  const books = await getBooks();
  return {
    totalBooks: books.length,
    categories: new Set(books.map((book) => book.category)).size,
    uploadedPdfs: books.filter((book) => String(book.pdf || "").startsWith("/api/media?")).length,
    accounts: await countUsers(),
  };
}

module.exports = {
  initialize,
  getBooks,
  getAchievements,
  getUsers,
  countUsers,
  createReaderUser,
  verifyUserCredentials,
  updateUserPassword,
  createSession,
  getSessionFromReq,
  destroySession,
  setSessionCookie,
  clearSessionCookie,
  createBook,
  updateBook,
  deleteBook,
  resetBooksToDefaults,
  createAchievement,
  updateAchievement,
  deleteAchievement,
  importLocalData,
  getBooksStats,
  getEmailMode,
  issueResetCode,
  consumeResetCode,
  getMediaReference,
  resolvePrivateMedia,
  storeDataUrl,
};
