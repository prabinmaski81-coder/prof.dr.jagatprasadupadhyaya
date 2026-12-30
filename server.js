require("dotenv").config();
require("express");

if (process.env.VERCEL === "1") {
  module.exports = require("./lib/vercel-app");
} else {
  require("./lib/local-server");
}
