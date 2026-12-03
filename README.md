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

- **Undo last:** the latest confirmed change can be undone once; the undo is logged and the original stays in the history.
- **Export CSV:** storeroom stock and what each site holds (name, spec, quantity, unit, site), Excel-ready.
- **When recognition is down** (no network, rate limit, timeout), the screen says so plainly, keeps your photo and sentence, and offers Retry or Continue without photo. "Nothing recognized" is a different message.

## Run
```
npm start                          # http://127.0.0.1:3000 (voice, typing, barcodes work; photos use a demo result)
VISION_API_KEY=... npm start       # real photo counting via Gemini (gemini-3.5-flash-lite by default)
npm test                           # 50 tests: unit, failure-branch, property-based and one browser end-to-end (all passing)
```
No dependencies. Demo data in `data/` is synthetic.

## Reuse it
The core is plain modules with no web code, so another system can call it:
- `src/say.js`: sentence → in / out / return, site, items with counts (Chinese numerals too)
- `src/recognize.js`: photo → items, confidence, candidates
- `src/matcher.js`: site material list vs what was taken
- `src/inventory.js`: checkout, receive, giveBack, adjust, undo; pluggable storage; bad input changes nothing
- `src/csv.js`: CSV export, no library
- `src/app.js`: everything behind two calls, the same on the server and in the browser
- HTTP: `POST /api/scan {image?, say, codes?}` → preview, `POST /api/confirm {dir, site, lines}` → commit, `POST /api/undo`, `GET /api/export.csv?lang=en|zh`

Built with Kiro: see `KIRO.md` and `.kiro/` (specs, steering, two hooks).

License: MIT
