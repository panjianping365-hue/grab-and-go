// R13: when photo recognition fails, the preview still works and says why.
import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/app.js";
import { recognize, VisionError } from "../src/recognize.js";

const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0]).toString("base64");
const seed = () => ({
  catalog: [{ id: "cam", name: "IP camera", aliases: ["摄像头"] }, { id: "psu", name: "Power adapter", aliases: ["电源"] }],
  sites: [{ id: "sunny", name: "Sunny Estate", aliases: ["阳光小区"], bom: [{ item: "cam", qty: 3 }, { item: "psu", qty: 1 }] }],
  stock: { cam: 10, psu: 10 },
});
const live = { VISION_API_KEY: "k", VISION_BASE_URL: "https://x/v1", VISION_TIMEOUT_MS: "50" };

async function withFetch(fake, fn) {
  const real = globalThis.fetch; globalThis.fetch = fake;
  try { return await fn(); } finally { globalThis.fetch = real; }
}
const reply = text => async () => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: text } }] }) });
const status = code => async () => ({ ok: false, status: code, json: async () => ({}) });

const failures = {
  network: async () => { throw new TypeError("fetch failed"); },
  // Never answers; the caller's timeout aborts it. The extra timer keeps Node's event loop alive until then.
  timeout: (url, init) => new Promise((_, no) => {
    const keep = setTimeout(() => {}, 5000);
    init.signal.addEventListener("abort", () => { clearTimeout(keep); no(init.signal.reason); });
  }),
  rate_limit: status(429),
  server: status(503),
  bad_reply: reply("sorry, I cannot help with that"),
};

for (const [kind, fake] of Object.entries(failures)) {
  test(`recognize: ${kind} becomes VisionError("${kind}")`, async () => {
    await withFetch(fake, async () => {
      await assert.rejects(recognize(JPG, "image/jpeg", seed().catalog, live), e => e instanceof VisionError && e.kind === kind);
    });
  });

  test(`scan on ${kind}: says unavailable, keeps spoken items and material list, changes nothing`, async () => {
    const app = createApp({ seed, store: null, env: live });
    const r = await withFetch(fake, () => app.scan({ image: JPG, say: "去阳光小区 3个摄像头" }));
    assert.deepEqual(r.vision, { status: "unavailable", kind });
    assert.deepEqual(r.seen.map(x => [x.item, x.qty]), [["cam", 3]], "spoken items survive");
    assert.equal(r.lines.find(l => l.item === "psu").status, "short", "material list still checked");
    assert.equal(app.state().stock.cam, 10);
  });
}

test("scan: photo read but nothing recognized is 'none', not 'unavailable'", async () => {
  const app = createApp({ seed, store: null, env: live });
  const r = await withFetch(reply('{"items":[]}'), () => app.scan({ image: JPG, say: "进货" }));
  assert.deepEqual(r.vision, { status: "none" });
  assert.deepEqual(r.seen, []);
});

test("scan: recognized photo is 'ok' and merges with what was said", async () => {
  const app = createApp({ seed, store: null, env: live });
  const r = await withFetch(reply('{"items":[{"item":"psu","qty":2,"confidence":0.9}]}'), () => app.scan({ image: JPG, say: "去阳光小区 3个摄像头" }));
  assert.deepEqual(r.vision, { status: "ok" });
  assert.deepEqual(r.seen.map(x => [x.item, x.qty]), [["cam", 3], ["psu", 2]]);
});

test("scan: daily cap is 'limit'; failed calls do not use it up", async () => {
  const app = createApp({ seed, store: null, env: { ...live, DAILY_AI_LIMIT: "1" } });
  await withFetch(failures.network, () => app.scan({ image: JPG, say: "进货" }));
  const ok = await withFetch(reply('{"items":[]}'), () => app.scan({ image: JPG, say: "进货" }));
  assert.equal(ok.vision.status, "none", "the failed call did not count");
  const capped = await withFetch(reply('{"items":[]}'), () => app.scan({ image: JPG, say: "进货" }));
  assert.deepEqual(capped.vision, { status: "limit" });
});

test("R16: with a key, a sentence with no items returns no items (no canned demo)", async () => {
  const app = createApp({ seed, store: null, env: live });
  const r = await app.scan({ say: "going to Sunny Estate" });
  assert.equal(r.site, "sunny");
  assert.deepEqual(r.seen, []);
  assert.equal(r.lines.find(l => l.item === "cam").status, "short", "the material list still shows what is needed");
});

test("R16: with no key, the same sentence still gets the demo result (local try-out)", async () => {
  const app = createApp({ seed, store: null, env: {} });
  const r = await app.scan({ say: "going to Sunny Estate" });
  assert.ok(r.seen.length > 0);
  const off = createApp({ seed, store: null, env: { DEMO: "0" } });
  assert.deepEqual((await off.scan({ say: "going to Sunny Estate" })).seen, []);
});

test("scan without a photo has no vision field", async () => {
  const app = createApp({ seed, store: null, env: live });
  const r = await app.scan({ say: "进货 2个电源" });
  assert.equal(r.vision, undefined);
});
