#!/usr/bin/env node
// D1: run only the tests that depend on a changed src/ file. Used by .kiro/hooks/related-tests.json.
// Usage: node scripts/related-tests.mjs src/say.js        (prints the plan and runs node --test)
//        node scripts/related-tests.mjs --list src/say.js (prints the test files only)
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const IMPORT = /^\s*import\s[^"']*["'](\.{1,2}\/[^"']+)["']/gm;

// Relative imports of one JS file, as repo-relative paths.
function importsOf(rel, root) {
  const text = fs.readFileSync(path.join(root, rel), "utf8");
  return [...text.matchAll(IMPORT)].map(m => path.posix.normalize(path.posix.join(path.posix.dirname(rel), m[1])));
}
const jsIn = (dir, root, suffix = ".js") =>
  fs.existsSync(path.join(root, dir)) ? fs.readdirSync(path.join(root, dir)).filter(f => f.endsWith(suffix)).map(f => `${dir}/${f}`) : [];

// The changed file plus every src/ module that imports it, directly or through others.
export function dependents(file, root = ROOT) {
  const src = jsIn("src", root);
  const users = new Map(src.map(f => [f, []]));
  for (const f of src) for (const dep of importsOf(f, root)) users.get(dep)?.push(f);
  const seen = new Set([file]), queue = [file];
  while (queue.length) for (const u of users.get(queue.shift()) || []) if (!seen.has(u)) { seen.add(u); queue.push(u); }
  return seen;
}

// Test files that import the changed file or anything that depends on it.
export function relatedTests(file, root = ROOT) {
  const rel = path.posix.normalize(path.relative(root, path.resolve(root, file)).split(path.sep).join("/"));
  const affected = dependents(rel, root);
  return jsIn("test", root, ".test.js").filter(t => importsOf(t, root).some(d => affected.has(d))).sort();
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const args = process.argv.slice(2), list = args[0] === "--list";
  const file = list ? args[1] : args[0];
  if (!file) { console.error("usage: related-tests.mjs [--list] src/<file>.js"); process.exit(2); }
  if (!fs.existsSync(path.resolve(ROOT, file))) { console.log(`${file} was removed; nothing to run.`); process.exit(0); }
  const tests = relatedTests(file);
  if (list) { console.log(tests.join("\n")); process.exit(0); }
  if (!tests.length) { console.error(`No test depends on ${file}. Add one in test/ that imports it.`); process.exit(1); }
  console.log(`${file} -> ${tests.join(" ")}`);
  const r = spawnSync(process.execPath, ["--test", ...tests], { cwd: ROOT, stdio: "inherit" });
  process.exit(r.status ?? 1);
}
