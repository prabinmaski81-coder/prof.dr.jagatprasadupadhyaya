const path = require("path");
const esbuild = require("esbuild");

const root = path.resolve(__dirname, "..");

esbuild.buildSync({
  entryPoints: [path.join(root, "admin-app", "blob-upload.mjs")],
  bundle: true,
  format: "iife",
  target: ["es2020"],
  outfile: path.join(root, "admin-app", "blob-upload.bundle.js"),
});
