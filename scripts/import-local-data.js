require("dotenv").config({ path: ".env.local" });

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { put } = require("@vercel/blob");
const db = require("../lib/vercel-db");

const root = path.resolve(__dirname, "..");
const uploadsRoot = path.join(root, "uploads");
const booksRoot = path.join(root, "books");

function readJson(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`${path.basename(filePath)} is required for import.`);
  }
  const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
  if (!Array.isArray(parsed)) throw new Error(`${path.basename(filePath)} must contain a JSON array.`);
  return parsed;
}

function mediaDetails(value) {
  const normalized = String(value || "").replace(/\\/g, "/").replace(/^\/+/, "");
  if (normalized.startsWith("uploads/")) {
    const relative = path.resolve(root, normalized);
    if (!relative.startsWith(`${uploadsRoot}${path.sep}`)) throw new Error("Invalid local upload path.");
    const file = path.resolve(relative);
    const folder = normalized.startsWith("uploads/pdfs/")
      ? "pdfs"
      : normalized.startsWith("uploads/covers/")
        ? "covers"
        : normalized.startsWith("uploads/achievements/")
          ? "achievements"
          : "";
    if (!folder) throw new Error(`Unsupported upload location: ${normalized}`);
    return { file, folder };
  }
  if (normalized.startsWith("books/")) {
    const file = path.resolve(root, normalized);
    if (!file.startsWith(`${booksRoot}${path.sep}`)) throw new Error("Invalid local book path.");
    return { file, folder: "pdfs" };
  }
  return null;
}

function contentTypeForFile(filePath) {
  const extension = path.extname(filePath).toLowerCase();
  return {
    ".pdf": "application/pdf",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".svg": "image/svg+xml",
  }[extension] || "";
}

async function uploadLocalReference(value) {
  const details = mediaDetails(value);
  if (!details) return value;
  if (!fs.existsSync(details.file)) {
    throw new Error(`Referenced local media file is missing: ${path.relative(root, details.file)}`);
  }
  const contentType = contentTypeForFile(details.file);
  if (!contentType) throw new Error(`Unsupported media extension: ${path.extname(details.file)}`);
  const allowedTypes = details.folder === "pdfs"
    ? ["application/pdf"]
    : details.folder === "covers"
      ? ["image/png", "image/jpeg", "image/webp", "image/gif", "image/svg+xml"]
      : ["image/png", "image/jpeg", "image/webp", "image/gif"];
  if (!allowedTypes.includes(contentType)) {
    throw new Error(`Unsupported ${details.folder} file type: ${contentType}`);
  }
  const maxBytes = details.folder === "pdfs" ? 100 * 1024 * 1024 : 4 * 1024 * 1024;
  if (fs.statSync(details.file).size > maxBytes) {
    throw new Error(`Referenced media exceeds the ${Math.floor(maxBytes / (1024 * 1024))} MB limit.`);
  }
  const blob = await put(
    `pustakalaya/${details.folder}/${crypto.randomUUID()}-${path.basename(details.file)}`,
    fs.readFileSync(details.file),
    { access: "private", contentType, addRandomSuffix: false }
  );
  return `blob:${blob.pathname}`;
}

async function migrateRecordMedia(records, fields) {
  const migrated = [];
  for (const record of records) {
    const next = { ...record };
    for (const field of fields) {
      if (next[field]) next[field] = await uploadLocalReference(next[field]);
    }
    migrated.push(next);
  }
  return migrated;
}

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL in .env.local.");
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    throw new Error("Set BLOB_READ_WRITE_TOKEN in .env.local for private Blob uploads.");
  }

  const books = readJson(path.join(root, "data", "books.json"));
  const achievements = readJson(path.join(root, "data", "achievements.json"));
  const users = readJson(path.join(root, "data", "users.json"));
  const migratedBooks = await migrateRecordMedia(books, ["cover", "pdf"]);
  const migratedAchievements = await migrateRecordMedia(achievements, ["image"]);
  const result = await db.importLocalData({
    books: migratedBooks,
    achievements: migratedAchievements,
    users,
  });
  console.log(
    `Imported ${result.books} books, ${result.achievements} achievements, and ${result.readerAccounts} reader accounts. Admin account comes from OWNER_ADMIN_EMAIL and OWNER_ADMIN_PASSWORD.`
  );
}

main().catch((error) => {
  console.error("[LOCAL DATA IMPORT FAILED]", error.message);
  process.exitCode = 1;
});
