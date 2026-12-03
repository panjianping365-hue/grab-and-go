// Try real photo recognition from the command line.
// Usage: VISION_API_KEY=... node scripts/try-photo.mjs photo1.jpg [photo2.jpg ...]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { recognize } from "../src/recognize.js";
import { decodeImage } from "../src/image.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const catalog = JSON.parse(fs.readFileSync(path.join(root, "data/catalog.json"), "utf8"));
if (!process.env.VISION_API_KEY && !process.env.ANTHROPIC_API_KEY) { console.error("Set VISION_API_KEY first."); process.exit(1); }
for (const f of process.argv.slice(2)) {
  const b64 = fs.readFileSync(f).toString("base64");
  const t = Date.now(); // includes the API call
  try {
    const { mime } = decodeImage(b64);
    const r = await recognize(b64, mime, catalog);
    console.log(path.basename(f), `${Date.now() - t}ms`, JSON.stringify(r));
  } catch (e) { console.log(path.basename(f), "ERROR", e.message); }
}
