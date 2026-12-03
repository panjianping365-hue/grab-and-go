import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createApp } from "./src/app.js";

const root = path.dirname(fileURLToPath(import.meta.url));
const pub = path.join(root, "public");
const J = f => JSON.parse(fs.readFileSync(path.join(root, "data", f), "utf8"));
const seed = () => ({ catalog: J("catalog.json"), sites: J("sites.json"), stock: J("seed-stock.json"), min: J("min-stock.json") });
const file = process.env.STATE_FILE || path.join(root, "data/state.json");
const store = { load: () => fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null, save: d => fs.writeFileSync(file, JSON.stringify(d, null, 1)) };
const app = createApp({ seed, store, env: process.env });

// Static files: the page, plus src/ and data/ so the same page can also run with no server (GitHub Pages).
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png" };
const dirs = { "/src/": path.join(root, "src"), "/data/": path.join(root, "data") };
function staticFile(p) {
  for (const [prefix, dir] of Object.entries(dirs)) if (p.startsWith(prefix)) return safe(dir, p.slice(prefix.length));
  return safe(pub, p === "/" ? "index.html" : p.slice(1));
}
function safe(dir, rel) {
  const f = path.normalize(path.join(dir, decodeURIComponent(rel)));
  return f.startsWith(dir + path.sep) && !f.endsWith("state.json") && fs.existsSync(f) && fs.statSync(f).isFile() ? f : null;
}

const send = (res, code, obj) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(obj)); };
const body = req => new Promise((ok, no) => {
  let b = ""; req.on("data", c => { b += c; if (b.length > 12e6) req.destroy(); });
  req.on("end", () => { try { ok(JSON.parse(b || "{}")); } catch (e) { no(e); } });
});

http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, "http://x");
    if (req.method === "GET" && u.pathname === "/api/state") return send(res, 200, app.state());
    if (req.method === "GET" && u.pathname === "/api/export.csv") {
      const day = new Date().toISOString().slice(0, 10);
      res.writeHead(200, { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="grab-and-go-stock-${day}.csv"` });
      return res.end(app.exportCSV(u.searchParams.get("lang")));
    }
    if (req.method === "POST" && u.pathname === "/api/scan") return send(res, 200, await app.scan(await body(req)));
    if (req.method === "POST" && app.has(u.pathname)) return send(res, 200, app.post(u.pathname, await body(req)));
    const f = req.method === "GET" && staticFile(u.pathname);
    if (f) { res.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream" }); return res.end(fs.readFileSync(f)); }
    send(res, 404, { error: "not found" });
  } catch (e) { send(res, e.code === 429 ? 429 : e.code === 404 ? 404 : 400, { error: e.message }); }
}).listen(+process.env.PORT || 3000, process.env.HOST || "127.0.0.1",
  () => console.log(`Grab & Go on http://${process.env.HOST || "127.0.0.1"}:${process.env.PORT || 3000}`));
