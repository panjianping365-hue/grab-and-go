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
  throw new Error("timed out waiting for " + what);
}

test("undo: click Check → Confirm take out → Undo last → Confirm undo; stock comes back, no native dialog", { skip, timeout: 60000 }, async (t) => {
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

  let id = 0; const pending = new Map(); const dialogs = [], errors = [];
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
  assert.deepEqual(dialogs, [], "no native dialog may open");
  assert.deepEqual(errors, [], "no JavaScript errors");
});
