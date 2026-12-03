// End to end (R14 fix): the real server, headless Chrome, real mouse clicks from the sentence to the undo.
// Fails if any native dialog (alert/confirm/prompt) opens: one froze the page on the live site.
// Skips, saying why, where Chrome or a global WebSocket (Node 22+) is not available.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import net from "node:net";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const CHROME = [process.env.CHROME_PATH, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(p => p && fs.existsSync(p));
const skip = !CHROME ? "no Chrome found (set CHROME_PATH)" : typeof WebSocket !== "function" ? "needs Node 22+ (global WebSocket)" : false;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const freePort = () => new Promise(ok => { const s = net.createServer().listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => ok(p)); }); });

async function until(fn, ms, what) {
  const t = Date.now();
  while (Date.now() - t < ms) { const v = await fn(); if (v) return v; await sleep(150); }
  throw new Error("timed out waiting for " + what + (globalThis.__dialogs?.length ? " -- native dialogs opened: " + globalThis.__dialogs.join("; ") : ""));
}

test("no native dialogs: undo, count (bad value, cancel, good value) and reset, all by real clicks and typing", { skip, timeout: 60000 }, async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "gg-e2e-"));
  const [appPort, cdpPort] = [await freePort(), await freePort()];
  const server = spawn(process.execPath, ["server.js"], { cwd: ROOT, env: { ...process.env, PORT: String(appPort), HOST: "127.0.0.1", STATE_FILE: path.join(tmp, "state.json"), VISION_API_KEY: "" }, stdio: "ignore" });
  const chrome = spawn(CHROME, ["--headless", "--no-sandbox", "--disable-gpu", "--no-first-run", "--disable-crash-reporter", "--disable-breakpad",
    `--user-data-dir=${path.join(tmp, "chrome")}`, `--remote-debugging-port=${cdpPort}`, "--remote-debugging-address=127.0.0.1", "about:blank"], { stdio: "ignore" });
  let ws;
  const exited = p => p.exitCode !== null ? Promise.resolve() : new Promise(r => p.once("exit", r));
  t.after(async () => {
    try { ws?.close(); } catch {}
    chrome.kill(); server.kill();
    await Promise.race([Promise.all([exited(chrome), exited(server)]), sleep(5000)]); // Chrome writes its profile while it shuts down
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  });

  const base = `http://127.0.0.1:${appPort}`;
  await until(() => fetch(base + "/api/state").then(r => r.ok, () => false), 10000, "server");
  const wsUrl = await until(() => fetch(`http://127.0.0.1:${cdpPort}/json`).then(r => r.json()).then(l => l.find(x => x.type === "page")?.webSocketDebuggerUrl, () => null), 15000, "chrome");
  ws = new WebSocket(wsUrl);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });

  let id = 0; const pending = new Map(); const dialogs = [], errors = []; globalThis.__dialogs = dialogs;
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.no(new Error(m.error.message)) : p.ok(m.result); return; }
    if (m.method === "Page.javascriptDialogOpening") {
      dialogs.push(`${m.params.type}: ${m.params.message}`);
      send("Page.handleJavaScriptDialog", { accept: false }); // unblock the page so the test can fail with a message
    }
    if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description?.split("\n")[0]);
  };
  const send = (method, params = {}) => new Promise((ok, no) => { const n = ++id; pending.set(n, { ok, no }); ws.send(JSON.stringify({ id: n, method, params })); });
  const cdp = (method, params) => Promise.race([send(method, params), sleep(8000).then(() => { throw new Error(`${method} hung (dialogs: ${dialogs.join("; ") || "none"})`); })]);
  const js = async expr => (await cdp("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })).result.value;
  // A real click: find the element, scroll it into view, press and release the mouse at its centre.
  async function click(selector, text) {
    const box = await until(() => js(`(()=>{const e=[...document.querySelectorAll(${JSON.stringify(selector)})].find(x=>!x.disabled&&x.textContent.includes(${JSON.stringify(text)}));
      if(!e)return null;e.scrollIntoView({block:"center"});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`), 8000, `button "${text}"`);
    for (const type of ["mousePressed", "mouseReleased"]) await cdp("Input.dispatchMouseEvent", { type, x: box.x, y: box.y, button: "left", clickCount: 1 });
  }
  const stock = async () => (await (await fetch(base + "/api/state")).json());
  const tileCount = name => js(`(()=>{const t=[...document.querySelectorAll(".tile")].find(x=>x.querySelector(".nm").textContent===${JSON.stringify(name)});return t&&+t.querySelector(".n").textContent})()`);

  await cdp("Page.enable"); await cdp("Runtime.enable");
  await cdp("Emulation.setDeviceMetricsOverride", { width: 420, height: 900, deviceScaleFactor: 1, mobile: true });
  await cdp("Page.navigate", { url: base + "/" });
  await until(() => js(`localStorage.lang="en";!!document.querySelector(".tile")`), 10000, "page");
  await cdp("Page.reload"); await until(() => js(`!!document.querySelector(".tile")`), 10000, "page after reload");

  const start = (await stock()).stock.cam;
  assert.equal(await tileCount("IP camera"), start);

  await js(`document.getElementById("say").value="take 1 camera"; 1`);
  await click("#go", "Check");
  await click(".result button", "Confirm take out");
  await until(async () => (await stock()).stock.cam === start - 1, 8000, "stock to drop by 1");
  assert.equal(await until(async () => (await tileCount("IP camera")) === start - 1 && start - 1, 5000, "tile to show the drop"), start - 1);

  await click("#stock button", "Undo last");      // first tap: asks in the page
  await click("#undoBox button", "Confirm undo"); // second tap: undoes
  await until(async () => (await stock()).stock.cam === start, 8000, "stock to come back");
  assert.equal(await until(async () => (await tileCount("IP camera")) === start && start, 5000, "tile to show the restored count"), start);

  const s = await stock();
  assert.deepEqual(s.log.slice(0, 2).map(r => r.type + (r.of ? ":" + r.of : "")), ["undo:out", "out"], "undo is logged, the original stays");
  assert.equal(s.undoable, null, "nothing left to undo");
  assert.equal(await js(`!!document.getElementById("undoBtn")||!!document.getElementById("undoBox")`), false, "the undo button is gone");
  assert.deepEqual(dialogs, [], "no native dialog during undo");

  // ---- Count (R17): typed into the tile; bad values are refused in the page and change nothing.
  const typeInto = async (selector, text) => {
    await click(selector, "");
    await js(`document.querySelector(${JSON.stringify(selector)}).select(); 1`);
    await cdp("Input.insertText", { text });
  };
  const logLen = async () => (await stock()).log.length;
  const before = { cam: (await stock()).stock.cam, log: await logLen() };
  await click(".tile", "IP camera");
  await until(() => js(`!!document.getElementById("adjIn")`), 5000, "count field");
  for (const bad of ["2.5", "-3", "abc", "100000"]) {
    await typeInto("#adjIn", bad);
    await click("#adjYes", "Confirm");
    await until(() => js(`!!document.getElementById("adjErr")`), 5000, `refusal of "${bad}"`);
    assert.equal((await stock()).stock.cam, before.cam, `"${bad}" must not change stock`);
    assert.equal(await logLen(), before.log, `"${bad}" must not be logged`);
  }
  await click("#adjNo", "Cancel");
  await until(() => js(`!document.getElementById("adjIn")`), 5000, "count field to close on Cancel");
  assert.equal((await stock()).stock.cam, before.cam, "Cancel changes nothing");
  assert.equal(await tileCount("IP camera"), before.cam);

  await click(".tile", "IP camera");
  await until(() => js(`!!document.getElementById("adjIn")`), 5000, "count field again");
  await typeInto("#adjIn", "37");
  for (const type of ["keyDown", "keyUp"]) await cdp("Input.dispatchKeyEvent", { type, key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  await until(async () => (await stock()).stock.cam === 37, 8000, "count of 37 to land");
  assert.equal(await until(async () => (await tileCount("IP camera")) === 37 && 37, 5000, "tile to show 37"), 37);
  const adjRec = (await stock()).log[0];
  assert.deepEqual([adjRec.type, adjRec.item, adjRec.before, adjRec.after], ["adjust", "cam", before.cam, 37]);
  assert.deepEqual(dialogs, [], "no native dialog during the count");

  // ---- Reset (R17): asks in the page; Cancel changes nothing, Confirm restores the demo start.
  await click("details summary", "Setup");
  await click("#resetBtn", "Reset demo data");
  await click("#resetNo", "Cancel");
  await until(() => js(`!!document.getElementById("resetBtn")`), 5000, "reset button back after Cancel");
  assert.equal((await stock()).stock.cam, 37, "Cancel keeps the counted stock");
  await click("#resetBtn", "Reset demo data");
  await click("#resetYes", "Confirm reset");
  await until(async () => { const x = await stock(); return x.stock.cam === start && x.log.length === 0; }, 8000, "reset to the demo start");
  assert.equal(await until(async () => (await tileCount("IP camera")) === start && start, 5000, "tile after reset"), start);

  assert.deepEqual(dialogs, [], "no native dialog may open at any step");
  assert.deepEqual(errors, [], "no JavaScript errors");
});
