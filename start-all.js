/**
 * Starts BOTH servers together:
 *  - Public Website:      http://localhost:3000
 *  - Private Admin App:   http://127.0.0.1:4000
 */
const { spawn } = require("child_process");
const path = require("path");

const procs = [
  spawn(process.execPath, [path.join(__dirname, "server.js")], { stdio: "inherit" }),
  spawn(process.execPath, [path.join(__dirname, "admin-server.js")], { stdio: "inherit" }),
];

function shutdown() {
  procs.forEach((p) => {
    try {
      p.kill("SIGTERM");
    } catch {}
  });
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
procs.forEach((p) => {
  p.on("exit", (code) => {
    if (code && code !== 0) shutdown();
  });
});
