#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const template = path.join(root, "templates", "vite-basic");
const target = path.resolve(process.argv[2] || ".");

copyDir(template, target);
rewriteLocalPackage(target);
console.log(target);

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const from = path.join(src, entry.name);
    const to = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(from, to);
    else fs.copyFileSync(from, to);
  }
}

function rewriteLocalPackage(dest) {
  const packageFile = path.join(dest, "package.json");
  const pkg = JSON.parse(fs.readFileSync(packageFile, "utf8"));
  delete pkg.dependencies["@alex-kuma/three-game-starter"];
  pkg.dependencies["@aldegad/three-game-starter"] = `file:${root}`;
  fs.writeFileSync(packageFile, `${JSON.stringify(pkg, null, 2)}\n`);
}
