// Property-based tests: thousands of random operations, a few rules that must always hold.
// No library: a small seeded random generator keeps failures reproducible (seed is printed).
import test from "node:test";
import assert from "node:assert/strict";
import { Inventory } from "../src/inventory.js";
import { spokenItems, cnNum } from "../src/say.js";

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }
const SEED = +process.env.PBT_SEED || Date.now() % 1e6;
const R = rng(SEED);
const int = (a, b) => a + Math.floor(R() * (b - a + 1));
const pick = a => a[int(0, a.length - 1)];

const items = ["a", "b", "c"];
const seed = () => ({ catalog: items.map(id => ({ id, name: id })), sites: [{ id: "s", name: "S", aliases: [], bom: [] }], stock: { a: 5, b: 0, c: 20 } });
const randomLines = () => Array.from({ length: int(0, 3) }, () => ({ item: R() < 0.9 ? pick(items) : "zz", qty: R() < 0.9 ? int(1, 15) : pick([0, -1, 1.5, "2", null]) }));

test(`P1-P3: stock never negative, failed ops change nothing, stock = start + log (seed ${SEED})`, () => {
  for (let run = 0; run < 200; run++) {
    const inv = new Inventory(seed(), null);
    for (let step = 0; step < 50; step++) {
      const before = JSON.stringify(inv.stock), logLen = inv.log.length;
      const op = pick(["out", "in", "back", "adjust"]);
      try {
        if (op === "out") inv.checkout(R() < 0.5 ? "s" : null, randomLines());
        else if (op === "in") inv.receive(randomLines());
        else if (op === "back") inv.giveBack("s", randomLines());
        else inv.adjust(pick(items), pick([int(0, 30), -3, 2.5]));
      } catch {
        assert.equal(JSON.stringify(inv.stock), before, "a failed op must change nothing");
        assert.equal(inv.log.length, logLen, "a failed op must not be logged");
      }
      for (const i of items) assert.ok(inv.stock[i] >= 0 && Number.isInteger(inv.stock[i]), "stock is a whole number >= 0");
    }
    // Replaying the log from the start must give the same stock.
    const replay = { ...seed().stock };
    for (const r of inv.log) {
      if (r.type === "adjust") replay[r.item] = r.after;
      else for (const l of r.lines) replay[l.item] += r.type === "out" ? -l.qty : l.qty;
    }
    assert.deepEqual(replay, inv.stock, "the log explains every unit of stock");
  }
});

test(`P4: spoken counts round-trip for any item order and number style (seed ${SEED})`, () => {
  const cat = [{ id: "cam", name: "Cam", aliases: ["摄像头"] }, { id: "sw", name: "Sw", aliases: ["交换机"] }, { id: "gx", name: "Gx", aliases: [], models: ["GX300"] }];
  const CN = ["", "一", "两", "三", "四", "五", "六", "七", "八", "九"];
  const say = n => R() < 0.5 ? String(n) : n < 10 ? CN[n] : n === 10 ? "十" : "十" + CN[n - 10].replace("两", "二");
  for (let run = 0; run < 500; run++) {
    const want = {};
    const parts = [...cat].sort(() => R() - 0.5).filter(() => R() < 0.7).map(c => {
      const n = int(1, 19); want[c.id] = n;
      return `${say(n)}${pick(["个", "台", ""])}${pick([c.aliases[0] || c.models[0], (c.models?.[0] || "").toLowerCase()].filter(Boolean))}`;
    });
    const text = pick(["领", "拿", ""]) + parts.join(pick([" ", ",", "和"])) + pick(["去海港商场", ""]);
    const got = Object.fromEntries(spokenItems(text, cat).map(x => [x.item, x.qty]));
    assert.deepEqual(got, want, text);
  }
  for (let n = 1; n <= 99; n++) assert.equal(cnNum(String(n)), n);
});
