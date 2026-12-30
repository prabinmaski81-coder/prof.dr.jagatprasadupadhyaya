const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const root = path.resolve(__dirname, "..");
const publicDir = path.join(root, "public");
const pages = [
  "index.html",
  "achievements.html",
  "login.html",
  "signup.html",
  "logout.html",
  "recover.html",
];

execFileSync(process.execPath, [path.join(root, "scripts", "build-client-assets.js")], {
  cwd: root,
  stdio: "inherit",
});

fs.mkdirSync(publicDir, { recursive: true });
for (const page of pages) {
  fs.copyFileSync(path.join(root, page), path.join(publicDir, page));
}
for (const directory of ["css", "js", "images", "admin-app"]) {
  fs.cpSync(path.join(root, directory), path.join(publicDir, directory), { recursive: true });
}
fs.rmSync(path.join(publicDir, "admin-app", "dashboard.html"));
