import test from "node:test";
import assert from "node:assert/strict";
import { compare } from "../src/matcher.js";
import { findSite, intent, spokenItems, cnNum } from "../src/say.js";
import { Inventory } from "../src/inventory.js";
import { parseItems } from "../src/recognize.js";

const bom = [{ item: "cam", qty: 3 }, { item: "psu", qty: 1 }];
test("short and extra", () => {
  const l = compare(bom, [{ item: "cam", qty: 3 }, { item: "switch", qty: 1 }]);
  assert.equal(l.find(x => x.item === "psu").status, "short");
  assert.equal(l.find(x => x.item === "switch").status, "extra");
  assert.equal(l.find(x => x.item === "cam").status, "ok");
});
test("site from speech", () => {
  const s = [{ id: "p", name: "Sunny", aliases: ["阳光小区"] }];
  assert.equal(findSite("去阳光小区", s).id, "p");
  assert.equal(findSite("hello", s), null);
});
test("checkout lowers stock, refuses overdraw", () => {
  const inv = new Inventory({ catalog: [{ id: "cam", name: "C" }], sites: [{ id: "p", name: "P", aliases: [], bom: [] }], stock: { cam: 5 } }, null);
  inv.checkout("p", [{ item: "cam", qty: 3 }]);
  assert.equal(inv.stock.cam, 2);
  assert.throws(() => inv.checkout("p", [{ item: "cam", qty: 9 }]));
  assert.equal(inv.stock.cam, 2);
});
test("parse drops unknown ids", () => {
  const r = parseItems('x {"items":[{"item":"cam","qty":2,"confidence":0.9},{"item":"zzz","qty":1}]}', [{ id: "cam" }]);
  assert.equal(r.length, 1);
});
import { qtyOf } from "../src/recognize.js";
import { decodeImage } from "../src/image.js";
test("qty with unit, null when unsure", () => {
  assert.equal(qtyOf("2箱"), 2); assert.equal(qtyOf(4), 4);
  assert.equal(qtyOf(null), null); assert.equal(qtyOf("abc"), null); assert.equal(qtyOf(0), null);
});
test("image must be a real photo", () => {
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]).toString("base64");
  assert.equal(decodeImage(jpg).mime, "image/jpeg");
  assert.throws(() => decodeImage(Buffer.from("not an image at all").toString("base64")));
});
const seed = () => ({ catalog: [{ id: "cam", name: "Cam" }], sites: [{ id: "p", name: "P", aliases: [], bom: [] }], stock: { cam: 5 }, min: { cam: 3 } });
test("receive, adjust, low, by site", () => {
  const i = new Inventory(seed(), null);
  i.receive([{ item: "cam", qty: 10 }], "PO-1");
  assert.equal(i.stock.cam, 15);
  i.checkout("p", [{ item: "cam", qty: 13 }]);
  assert.deepEqual(i.low(), ["cam"]);
  assert.equal(i.bySite().p.cam, 13);
  i.adjust("cam", 7, "count");
  assert.equal(i.stock.cam, 7);
  assert.equal(i.log.at(-1).before, 2);
});
test("bad input changes nothing", () => {
  const i = new Inventory(seed(), null);
  assert.throws(() => i.checkout("p", [{ item: "cam", qty: 2 }, { item: "nope", qty: 1 }]));
  assert.throws(() => i.checkout("p", [{ item: "cam", qty: 3 }, { item: "cam", qty: 3 }]));
  assert.throws(() => i.receive([{ item: "cam", qty: -1 }]));
  assert.equal(i.stock.cam, 5);
});
test("add item and site", () => {
  const i = new Inventory(seed(), null);
  i.addItem({ id: "Cat6!", name: "Cat6" }); assert.equal(i.stock.cat6, 0);
  i.saveSite({ id: "h", name: "H", bom: [{ item: "cat6", qty: 2 }] });
  assert.equal(i.sites.length, 2);
  assert.throws(() => i.saveSite({ id: "x", name: "X", bom: [{ item: "zz", qty: 1 }] }));
});
const cat = [{ id: "cam", name: "IP camera", aliases: ["摄像头"] }, { id: "cat5e", name: "Cat5e", aliases: ["五类线", "网线"] }, { id: "cat6", name: "Cat6", aliases: ["六类线"] }];
const sts = [{ id: "pl", name: "Sunny", aliases: ["阳光小区"] }];
test("sentence decides in / out / return", () => {
  assert.deepEqual(intent("去阳光小区", sts), { dir: "out", site: "pl" });
  assert.deepEqual(intent("进货", sts), { dir: "in", site: null });
  assert.deepEqual(intent("阳光小区退回", sts), { dir: "return", site: "pl" });
});
test("voice alone gives items", () => {
  const r = spokenItems("领三个摄像头 2卷网线 一卷六类线 去阳光小区", cat);
  assert.deepEqual(Object.fromEntries(r.map(x => [x.item, x.qty])), { cam: 3, cat5e: 2, cat6: 1 });
  assert.equal(cnNum("十二"), 12); assert.equal(cnNum("两"), 2);
});
test("return lowers site total", () => {
  const i = new Inventory(seed(), null);
  i.checkout("p", [{ item: "cam", qty: 3 }]); i.giveBack("p", [{ item: "cam", qty: 1 }]);
  assert.equal(i.stock.cam, 3); assert.equal(i.bySite().p.cam, 2);
});
test("take out with no site", () => {
  const i = new Inventory(seed(), null);
  i.checkout(null, [{ item: "cam", qty: 2 }]);
  assert.equal(i.stock.cam, 3); assert.equal(i.log.at(-1).site, null);
  assert.throws(() => i.checkout("nope", [{ item: "cam", qty: 1 }]));
});
test("barcodes: bind once, each scan counts 1, unknown codes reported", () => {
  const i = new Inventory({ ...seed(), catalog: [{ id: "cam", name: "C" }, { id: "psu", name: "P" }] }, null);
  i.bindCode("cam", "6901234567892");
  const r = i.fromCodes(["6901234567892", "6901234567892", "999000"]);
  assert.deepEqual(r.seen, [{ item: "cam", qty: 2, confidence: 1 }]);
  assert.deepEqual(r.unknown, ["999000"]);
  assert.throws(() => i.bindCode("psu", "6901234567892"));
  assert.throws(() => i.bindCode("cam", "a b"));
});
import { recognize } from "../src/recognize.js";
test("OpenAI-compatible backend sends image and parses reply", async () => {
  const real = globalThis.fetch; let sent;
  globalThis.fetch = async (url, opt) => { sent = { url, body: JSON.parse(opt.body) };
    return { ok: true, json: async () => ({ choices: [{ message: { content: '```json\n{"items":[{"item":"cam","qty":"3台","confidence":0.9}]}\n```' } }] }) }; };
  try {
    const r = await recognize("AAAA", "image/jpeg", [{ id: "cam", name: "Cam" }], { VISION_API_KEY: "k", VISION_BASE_URL: "https://x/v1/" });
    assert.equal(sent.url, "https://x/v1/chat/completions");
    assert.match(sent.body.messages[0].content[1].image_url.url, /^data:image\/jpeg;base64,AAAA/);
    assert.deepEqual(r, [{ item: "cam", qty: 3, confidence: 0.9 }]);
  } finally { globalThis.fetch = real; }
});
test("reset brings back the starting data", () => {
  const i = new Inventory(seed(), null);
  i.checkout("p", [{ item: "cam", qty: 4 }]);
  i.reset(seed());
  assert.equal(i.stock.cam, 5); assert.equal(i.log.length, 0);
});
test("candidates: keep only real alternatives", () => {
  const cat = [{ id: "cat5e" }, { id: "cat6" }, { id: "switch" }];
  const r = parseItems('{"items":[{"item":"cat6","qty":1,"confidence":0.5,"candidates":["cat6","cat5e","zzz"]},{"item":"switch","qty":1,"confidence":0.9,"candidates":["switch"]}]}', cat);
  assert.deepEqual(r[0].candidates, ["cat6", "cat5e"]);
  assert.equal(r[1].candidates, undefined);
});
test("model numbers by voice: 领三台HB300", () => {
  const c = [{ id: "dev", name: "Device", aliases: [], models: ["HB300"] }, { id: "cam", name: "Cam", aliases: ["摄像头"] }];
  const q = s => Object.fromEntries(spokenItems(s, c).map(x => [x.item, x.qty]));
  assert.deepEqual(q("领三台HB300"), { dev: 3 });
  assert.deepEqual(q("领 3 台 hb 300 两个摄像头"), { dev: 3, cam: 2 });
  assert.deepEqual(q("领三台ＨＢ３００"), { dev: 3 });
});
test("regression (found by PBT): model digits do not leak into the next count", () => {
  const c = [{ id: "gx", name: "Gx", aliases: [], models: ["GX300"] }, { id: "sw", name: "Sw", aliases: ["交换机"] }];
  assert.deepEqual(Object.fromEntries(spokenItems("两台gx300 11交换机", c).map(x => [x.item, x.qty])), { gx: 2, sw: 11 });
});
test("English number words", () => {
  const c = [{ id: "gx", name: "Gx", aliases: [], models: ["GX300"] }, { id: "psu", name: "Power adapter", aliases: ["power"] }, { id: "ph", name: "Phone", aliases: [] }];
  const q = s => Object.fromEntries(spokenItems(s, c).map(x => [x.item, x.qty]));
  assert.deepEqual(q("going to Harbor Mall, three GX300s"), { gx: 3 });
  assert.deepEqual(q("restock twelve power adapters"), { psu: 12 });
  assert.deepEqual(q("take a phone"), { ph: 1 });
});
test("undo: last change only, logged, original kept", () => {
  const i = new Inventory(seed(), null);
  assert.equal(i.undoable(), null);
  assert.throws(() => i.undo(), /nothing to undo/);
  i.checkout("p", [{ item: "cam", qty: 2 }]);
  assert.equal(i.undoable().type, "out");
  const u = i.undo("Lao Pan");
  assert.equal(i.stock.cam, 5);
  assert.deepEqual([u.type, u.of, u.ref, u.who], ["undo", "out", 0, "Lao Pan"]);
  assert.equal(i.log[0].type, "out", "the original record stays");
  assert.equal(i.bySite().p, undefined, "site total back to nothing");
  i.adjust("cam", 9); i.undo();
  assert.equal(i.stock.cam, 5);
});
