# 🎃 Grab & Go — the world's simplest stock in/out

Small crews grab parts with no barcode and never log them. Grab & Go has **one screen and one rule: take a photo or say one sentence, then tap Confirm.**

| You say | It does |
|---|---|
| "去阳光小区" / "going to Sunny Estate" + photo | Stock **out** to that site, checked against its material list ("short 1 power adapter") |
| "领三个摄像头 2卷网线 去阳光小区" | Same, from voice alone. No photo, no AI key needed |
| "进货 5个电源" / "restock 5 power adapters" | Stock **in** |
| "阳光小区退回 1个摄像头" | Leftovers **returned** from the site |
| "领三台GX300去海港商场" | Model numbers work too, even when speech writes "gx 300" |
| Scan a barcode (camera or scanner gun) | Each scan counts 1. A new code is linked to an item once |

Unsure photo items (Cat5e vs Cat6) show 2-3 choices. Counts it can't see are left blank for you to type, never guessed. Nothing changes until you tap Confirm. Tap a stock number to correct it after a count.

## Run
```
npm start                          # http://127.0.0.1:3000 (voice, typing, barcodes work; photos use a demo result)
VISION_API_KEY=... npm start       # real photo counting via Gemini (gemini-3.5-flash-lite by default)
npm test                           # unit + property-based tests
```
No dependencies. Demo data in `data/` is synthetic.

## Reuse it
The core is plain modules with no web code, so another system can call it:
- `src/say.js`: sentence → in / out / return, site, items with counts (Chinese numerals too)
- `src/recognize.js`: photo → items, confidence, candidates
- `src/matcher.js`: site material list vs what was taken
- `src/inventory.js`: checkout, receive, giveBack, adjust; one JSON file; bad input changes nothing
- HTTP: `POST /api/scan {image?, say}` → preview, `POST /api/confirm {dir, site, lines}` → commit

Built with Kiro: see `.kiro/` (specs, steering, hook).

License: MIT
