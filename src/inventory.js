const clean = (s, n = 80) => String(s ?? "").trim().slice(0, n);
const isQty = q => Number.isInteger(q) && q > 0 && q <= 99999;

// Everything the warehouse knows: items, sites, stock, thresholds, history.
// `store` is { load() -> data|null, save(data) }: a JSON file on the server, localStorage in the browser, or null in tests.
// No Node or browser APIs here, so the same core runs in both.
export class Inventory {
  constructor(seed, store) {
    this.store = store || null;
    this.catalog = structuredClone(seed.catalog);
    this.sites = structuredClone(seed.sites);
    this.stock = { ...seed.stock };
    this.min = { ...(seed.min || {}) };
    this.log = [];
    const saved = this.store?.load();
    if (saved) for (const k of ["catalog", "sites", "stock", "min", "log"]) if (saved[k]) this[k] = saved[k];
  }
  // Back to the starting data (demo / video): same stock every time.
  reset(seed) {
    this.catalog = structuredClone(seed.catalog); this.sites = structuredClone(seed.sites);
    this.stock = { ...seed.stock }; this.min = { ...(seed.min || {}) }; this.log = []; this.save();
  }
  save() { this.store?.save({ catalog: this.catalog, sites: this.sites, stock: this.stock, min: this.min, log: this.log }); }
  has(id) { return this.catalog.some(c => c.id === id); }
  _rec(r) { const rec = { at: new Date().toISOString(), ...r }; this.log.push(rec); this.save(); return rec; }

  // Site is optional: a worker can take anything out; it is logged with no site.
  checkout(site, lines, who = "worker") {
    site = site || null;
    if (site && !this.sites.some(s => s.id === site)) throw new Error("unknown site");
    if (!lines?.length) throw new Error("nothing to take");
    for (const l of lines) {
      if (!this.has(l.item)) throw new Error("unknown item: " + l.item);
      if (!isQty(l.qty)) throw new Error("bad qty");
    }
    const need = {};
    for (const l of lines) need[l.item] = (need[l.item] || 0) + l.qty;
    for (const [i, q] of Object.entries(need)) if ((this.stock[i] ?? 0) < q) throw new Error("not enough stock: " + i);
    for (const [i, q] of Object.entries(need)) this.stock[i] -= q;
    return this._rec({ type: "out", site, who, lines: lines.map(l => ({ item: l.item, qty: l.qty })) });
  }
  receive(lines, note = "", who = "keeper") {
    if (!lines?.length) throw new Error("nothing received");
    for (const l of lines) { if (!this.has(l.item)) throw new Error("unknown item: " + l.item); if (!isQty(l.qty)) throw new Error("bad qty"); }
    for (const l of lines) this.stock[l.item] = (this.stock[l.item] || 0) + l.qty;
    return this._rec({ type: "in", who, note: clean(note), lines: lines.map(l => ({ item: l.item, qty: l.qty })) });
  }
  // Leftovers come back from a site: stock goes up, the site's total goes down.
  giveBack(site, lines, who = "worker") {
    if (!this.sites.some(s => s.id === site)) throw new Error("unknown site");
    if (!lines?.length) throw new Error("nothing to return");
    for (const l of lines) { if (!this.has(l.item)) throw new Error("unknown item: " + l.item); if (!isQty(l.qty)) throw new Error("bad qty"); }
    for (const l of lines) this.stock[l.item] = (this.stock[l.item] || 0) + l.qty;
    return this._rec({ type: "return", site, who, lines: lines.map(l => ({ item: l.item, qty: l.qty })) });
  }
  // Stock count: set the true number, keep the difference in the history.
  adjust(item, count, reason = "", who = "keeper") {
    if (!this.has(item)) throw new Error("unknown item");
    if (!Number.isInteger(count) || count < 0 || count > 99999) throw new Error("bad count");
    const before = this.stock[item] || 0;
    this.stock[item] = count;
    return this._rec({ type: "adjust", who, item, before, after: count, note: clean(reason) });
  }
  setMin(item, n) {
    if (!this.has(item)) throw new Error("unknown item");
    if (!Number.isInteger(n) || n < 0 || n > 99999) throw new Error("bad number");
    this.min[item] = n; this.save();
  }
  addItem({ id, name, unit, aliases = [] }) {
    id = clean(id, 30).toLowerCase().replace(/[^a-z0-9_-]/g, "");
    name = clean(name); if (!id || !name) throw new Error("need id and name");
    if (this.has(id)) throw new Error("item exists");
    this.catalog.push({ id, name, unit: clean(unit, 10) || "pcs", aliases: aliases.map(a => clean(a, 30)).filter(Boolean).slice(0, 10) });
    this.stock[id] = 0; this.save(); return id;
  }
  saveSite({ id, name, aliases = [], bom = [] }) {
    id = clean(id, 30).toLowerCase().replace(/[^a-z0-9_-]/g, ""); name = clean(name);
    if (!id || !name) throw new Error("need id and name");
    for (const b of bom) if (!this.has(b.item) || !isQty(b.qty)) throw new Error("bad material list");
    const site = { id, name, aliases: aliases.map(a => clean(a, 30)).filter(Boolean).slice(0, 10), bom: bom.map(b => ({ item: b.item, qty: b.qty })) };
    const i = this.sites.findIndex(s => s.id === id);
    if (i >= 0) this.sites[i] = site; else this.sites.push(site);
    this.save(); return id;
  }
  // Barcodes are optional: items without one still work by photo or voice.
  itemByCode(code) { code = clean(code, 64); return code ? this.catalog.find(c => (c.barcodes || []).includes(code))?.id ?? null : null; }
  bindCode(item, code) {
    code = clean(code, 64);
    if (!this.has(item)) throw new Error("unknown item");
    if (!/^[\w.-]{3,64}$/.test(code)) throw new Error("bad barcode");
    const owner = this.itemByCode(code);
    if (owner && owner !== item) throw new Error("barcode already used by " + owner);
    const c = this.catalog.find(c => c.id === item);
    c.barcodes = [...new Set([...(c.barcodes || []), code])].slice(0, 20);
    this.save();
  }
  // Scanned codes -> item lines (each scan counts 1) and the codes nobody knows yet.
  fromCodes(codes = []) {
    const out = {}, unknown = [];
    for (const raw of codes.slice(0, 500)) {
      const id = this.itemByCode(raw);
      if (id) out[id] = (out[id] || 0) + 1; else if (!unknown.includes(clean(raw, 64))) unknown.push(clean(raw, 64));
    }
    return { seen: Object.entries(out).map(([item, qty]) => ({ item, qty, confidence: 1 })), unknown };
  }
  low() { return this.catalog.filter(c => this.min[c.id] != null && (this.stock[c.id] || 0) <= this.min[c.id]).map(c => c.id); }
  // How much each site has taken so far. An undo counts as the reverse of the record it undid.
  bySite() {
    const out = {};
    for (const r of this.log) {
      const kind = r.type === "undo" ? r.of : r.type;
      if (kind !== "out" && kind !== "return") continue;
      const sign = (kind === "out" ? 1 : -1) * (r.type === "undo" ? -1 : 1);
      for (const l of r.lines) { out[r.site] ??= {}; out[r.site][l.item] = (out[r.site][l.item] || 0) + sign * l.qty; }
    }
    // Items that net to zero (taken then undone or returned) are dropped, and so are sites left empty.
    for (const s of Object.keys(out)) {
      for (const i of Object.keys(out[s])) if (out[s][i] === 0) delete out[s][i];
      if (!Object.keys(out[s]).length) delete out[s];
    }
    return out;
  }

  // R14: only the latest stock change can be undone, once. Returns that record, or null.
  undoable() {
    const i = this.log.length - 1, r = this.log[i];
    return r && ["out", "in", "return", "adjust"].includes(r.type) ? { ...r, ref: i } : null;
  }
  undo(who = "worker") {
    const r = this.undoable();
    if (!r) throw new Error("nothing to undo");
    if (r.type === "adjust") {
      this.stock[r.item] = r.before;
      return this._rec({ type: "undo", ref: r.ref, of: "adjust", who: clean(who, 40) || "worker", item: r.item, before: r.after, after: r.before });
    }
    const sign = r.type === "out" ? 1 : -1; // out: put back; in / return: take away again
    for (const l of r.lines) if ((this.stock[l.item] || 0) + sign * l.qty < 0) throw new Error("cannot undo: not enough stock of " + l.item);
    for (const l of r.lines) this.stock[l.item] = (this.stock[l.item] || 0) + sign * l.qty;
    return this._rec({ type: "undo", ref: r.ref, of: r.type, who: clean(who, 40) || "worker", site: r.site ?? null, lines: r.lines.map(l => ({ ...l })) });
  }
}
