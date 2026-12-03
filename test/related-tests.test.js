// D1: the related-tests hook picks the tests that depend on a changed src/ file.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { relatedTests, dependents } from "../scripts/related-tests.mjs";

function fixture(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gg-related-"));
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.join(root, path.dirname(rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), text);
  }
  return root;
}

test("follows imports through other src modules", (t) => {
  const root = fixture({
    "src/base.js": "export const x = 1;\n",
    "src/mid.js": 'import { x } from "./base.js";\nexport const y = x;\n',
    "src/top.js": 'import { y } from "./mid.js";\nexport const z = y;\n',
    "src/alone.js": "export const q = 0;\n",
    "test/top.test.js": 'import { z } from "../src/top.js";\n',
    "test/alone.test.js": 'import { q } from "../src/alone.js";\n',
    "test/helper.js": 'import { x } from "../src/base.js";\n', // not a *.test.js file
  });
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  assert.deepEqual([...dependents("src/base.js", root)].sort(), ["src/base.js", "src/mid.js", "src/top.js"]);
  assert.deepEqual(relatedTests("src/base.js", root), ["test/top.test.js"]);
  assert.deepEqual(relatedTests("src/alone.js", root), ["test/alone.test.js"]);
  assert.deepEqual(relatedTests(path.join(root, "src/mid.js"), root), ["test/top.test.js"], "absolute paths work too");
});

test("a src file no test depends on gets no tests (the hook reports it)", (t) => {
  const root = fixture({ "src/new.js": "export {};\n", "test/x.test.js": "import assert from \"node:assert\";\n" });
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  assert.deepEqual(relatedTests("src/new.js", root), []);
});

test("this repo: csv.js reaches its own test and the app-level tests", () => {
  const got = relatedTests("src/csv.js");
  assert.ok(got.includes("test/csv.test.js"));
  assert.ok(got.includes("test/vision-failure.test.js"), "csv.js is imported by app.js, which vision-failure tests use");
  assert.ok(!got.includes("test/related-tests.test.js"));
});

test("hook files are valid v1 JSON and point at the script", () => {
  for (const f of ["related-tests.json", "test-on-save.json"]) {
    const h = JSON.parse(fs.readFileSync(new URL(`../.kiro/hooks/${f}`, import.meta.url), "utf8"));
    assert.equal(h.version, "v1");
    for (const k of h.hooks) {
      assert.ok(k.name && k.trigger && k.action?.type, f);
      assert.doesNotThrow(() => new RegExp(k.matcher), f);
    }
  }
  const rel = JSON.parse(fs.readFileSync(new URL("../.kiro/hooks/related-tests.json", import.meta.url), "utf8"));
  assert.deepEqual(rel.hooks.map(h => h.trigger), ["PostFileCreate", "PostFileSave"]);
  const m = new RegExp(rel.hooks[1].matcher);
  assert.ok(m.test("src/say.js") && m.test("/abs/repo/src/app.js"));
  assert.ok(!m.test("test/core.test.js") && !m.test("src/sub/x.js") && !m.test("public/index.html"));
});
