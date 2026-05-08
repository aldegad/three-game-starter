#!/usr/bin/env node
import fs from "node:fs";

const gate = process.argv.includes("--gate") ? process.argv[process.argv.indexOf("--gate") + 1] : "all";
const required = [
  "src/main.js",
  "package.json"
];

const missing = required.filter((file) => !fs.existsSync(file));
if (missing.length) {
  console.error(`[three-game-starter] artifact gate failed: ${missing.join(", ")}`);
  process.exit(1);
}

console.log(`[three-game-starter] artifact gate PASS (${gate})`);
