// The whole app behind two calls, the same on the server and in the browser:
//   scan({image?, say?, codes?})  -> preview: direction, site, items. Changes nothing.
//   post(path, body)              -> confirm / adjust / setup. Returns the new state.
import { Inventory } from "./inventory.js";
import { compare } from "./matcher.js";
import { intent, spokenItems } from "./say.js";
import { decodeImage } from "./image.js";
import { toCSV, exportRows } from "./csv.js";
import { recognize, demo, visionMode, VisionError } from "./recognize.js";

const clean = x => String(x ?? "").trim().slice(0, 40);

export function createApp({ seed, store, env = {} }) {
  const inv = new Inventory(seed(), store);
  const ai = { n: 0, day: new Date().toDateString() };
  const limit = +env.DAILY_AI_LIMIT || 100;

  const state = () => ({ vision: visionMode(env), catalog: inv.catalog, sites: inv.sites, stock: inv.stock, min: inv.min,
    low: inv.low(), bySite: inv.bySite(), undoable: inv.undoable(), log: inv.log.slice(-200).reverse() });

  async function scan({ image, say, codes } = {}) {
    const it = intent(say, inv.sites);
    const scanned = inv.fromCodes(Array.isArray(codes) ? codes : []);
    let seen = spokenItems(say, inv.catalog);
    const said = new Set(seen.map(x => x.item)); // what the worker said beats scans and photos
    seen = [...seen, ...scanned.seen.filter(x => !said.has(x.item))];
    let vision; // R13: ok | none | unavailable | limit; absent when there is no photo
    if (image) {
      const img = decodeImage(image); // a broken upload is the caller's error, not the service's
      const today = new Date().toDateString();
      if (ai.day !== today) Object.assign(ai, { n: 0, day: today });
      if (ai.n >= limit) vision = { status: "limit" };
      else {
        ai.n++;
        try {
          const fromPhoto = (await recognize(image, img.mime, inv.catalog, env)).filter(x => inv.has(x.item));
          const have = new Set(seen.map(x => x.item));
          seen = [...seen, ...fromPhoto.filter(x => !have.has(x.item))];
          vision = { status: fromPhoto.length ? "ok" : "none" };
        } catch (e) {
          if (!(e instanceof VisionError)) throw e;
          ai.n--; // a failed call does not use up the daily cap
          vision = { status: "unavailable", kind: e.kind };
        }
      }
    } else if (!seen.length && !codes?.length && visionMode(env) === "demo" && env.DEMO !== "0") seen = demo(); // R16: never on the live service
    seen = seen.filter(x => inv.has(x.item));
    const site = inv.sites.find(s => s.id === it.site);
    return { ...it, seen, unknown: scanned.unknown, lines: it.dir === "out" && site ? compare(site.bom, seen) : [], ...(vision ? { vision } : {}) };
  }

  const routes = {
    "/api/confirm": b => b.dir === "in" ? inv.receive(b.lines, b.note, clean(b.who) || "keeper")
      : b.dir === "return" ? inv.giveBack(b.site, b.lines, clean(b.who) || "worker")
      : inv.checkout(b.site, b.lines, clean(b.who) || "worker"),
    "/api/adjust": b => inv.adjust(b.item, b.count, b.reason, clean(b.who) || "keeper"),
    "/api/min": b => inv.setMin(b.item, b.min),
    "/api/item": b => inv.addItem(b),
    "/api/site": b => inv.saveSite(b),
    "/api/barcode": b => inv.bindCode(b.item, b.code),
    "/api/undo": b => inv.undo(clean(b.who) || "worker"),
    "/api/reset": () => { if (env.ALLOW_RESET === "0") throw new Error("reset is off"); inv.reset(seed()); },
  };

  function post(path, body = {}) {
    const fn = routes[path];
    if (!fn) throw Object.assign(new Error("not found"), { code: 404 });
    fn(body);
    return state();
  }

  const exportCSV = lang => toCSV(exportRows(inv, lang === "zh" ? "zh" : "en"));

  return { inv, state, scan, post, exportCSV, has: p => p === "/api/scan" || p in routes };
}
