import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Inventory } from "./src/inventory.js";
import { compare } from "./src/matcher.js";
import { intent, spokenItems } from "./src/say.js";
import { decodeImage } from "./src/image.js";
import { recognize, demo, visionMode } from "./src/recognize.js";

const root = path.dirname(fileURLToPath(import.meta.url));
const pub = path.join(root, "public");
const J = f => JSON.parse(fs.readFileSync(path.join(root, "data", f), "utf8"));
const seed = () => ({ catalog: J("catalog.json"), sites: J("sites.json"), stock: J("seed-stock.json"), min: { cam: 10, psu: 8, switch: 3, rj45: 5, nvr: 2, gpu: 2 } });
const inv = new Inventory(seed(), process.env.STATE_FILE || path.join(root, "data/state.json"));
const aiCalls = { n: 0 };
setInterval(() => { aiCalls.n = 0; }, 864e5).unref();
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png" };

const clean = x => String(x ?? "").trim().slice(0, 40);
const send = (res, code, obj) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(obj)); };
const body = req => new Promise((ok, no) => {
  let b = ""; req.on("data", c => { b += c; if (b.length > 12e6) req.destroy(); });
  req.on("end", () => { try { ok(JSON.parse(b || "{}")); } catch (e) { no(e); } });
});
const state = () => ({ vision: visionMode(), catalog: inv.catalog, sites: inv.sites, stock: inv.stock, min: inv.min, low: inv.low(), bySite: inv.bySite(), log: inv.log.slice(-200).reverse() });

http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, "http://x");
    if (req.method === "GET" && u.pathname === "/api/state") return send(res, 200, state());

    // Photo and/or one sentence -> direction, site, items. Nothing changes until /api/confirm.
    if (req.method === "POST" && u.pathname === "/api/scan") {
      const { image, say, codes } = await body(req);
      const it = intent(say, inv.sites);
      const scanned = inv.fromCodes(Array.isArray(codes) ? codes : []);
      let seen = spokenItems(say, inv.catalog);
      const said0 = new Set(seen.map(x => x.item)); // spoken counts beat scan counts
      seen = [...seen, ...scanned.seen.filter(x => !said0.has(x.item))];
      if (image) {
        const img = decodeImage(image);
        if (++aiCalls.n > (+process.env.DAILY_AI_LIMIT || 100)) return send(res, 429, { error: "daily photo limit reached" });
        const fromPhoto = await recognize(image, img.mime, inv.catalog);
        const said = new Set(seen.map(x => x.item)); // what the worker said beats what the photo guessed
        seen = [...seen, ...fromPhoto.filter(x => !said.has(x.item))];
      } else if (!seen.length && !codes?.length && process.env.DEMO !== "0") seen = demo();
      seen = seen.filter(x => inv.has(x.item));
      const site = inv.sites.find(s => s.id === it.site);
      return send(res, 200, { ...it, seen, unknown: scanned.unknown, lines: it.dir === "out" && site ? compare(site.bom, seen) : [] });
    }

    if (req.method === "POST") {
      const b = await body(req);
      const who = clean(b.who);
      const act = {
        "/api/confirm": () => b.dir === "in" ? inv.receive(b.lines, b.note, who || "keeper")
          : b.dir === "return" ? inv.giveBack(b.site, b.lines, who || "worker")
          : inv.checkout(b.site, b.lines, who || "worker"),
        "/api/adjust": () => inv.adjust(b.item, b.count, b.reason, who || "keeper"),
        "/api/min": () => inv.setMin(b.item, b.min),
        "/api/item": () => inv.addItem(b),
        "/api/site": () => inv.saveSite(b),
        "/api/barcode": () => inv.bindCode(b.item, b.code),
        "/api/reset": () => { if (process.env.ALLOW_RESET === "0") throw new Error("reset is off"); inv.reset(seed()); },
      }[u.pathname];
      if (act) { act(); return send(res, 200, state()); }
    }

    const f = path.normalize(path.join(pub, u.pathname === "/" ? "index.html" : decodeURIComponent(u.pathname)));
    if (f.startsWith(pub + path.sep) && fs.existsSync(f) && fs.statSync(f).isFile()) {
      res.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream" });
      return res.end(fs.readFileSync(f));
    }
    send(res, 404, { error: "not found" });
  } catch (e) { send(res, 400, { error: e.message }); }
}).listen(+process.env.PORT || 3000, process.env.HOST || "127.0.0.1",
  () => console.log(`Grab & Go on http://${process.env.HOST || "127.0.0.1"}:${process.env.PORT || 3000}`));
