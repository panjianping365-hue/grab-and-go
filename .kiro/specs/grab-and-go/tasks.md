# Tasks
- [x] Inventory core: checkout, receive, giveBack, adjust, low stock, per-site totals (R8, R9)
- [x] Sentence parser: direction, site, spoken items, Chinese numerals (R2, R3)
- [x] Photo recognizer with candidates, blank counts, demo fallback (R4, R5, R6)
- [x] Material list check (R7)
- [x] One-screen UI, Chinese/English (R1)
- [x] Reusable modules + `/api/scan`, `/api/confirm` (R10)
- [x] Try with a real photo and API key
- [x] Deploy to a public URL
- [ ] Demo video, English write-up

## No native dialogs anywhere (R17)
- [x] Search the front end for `alert(`, `confirm(`, `prompt(`: two left (reset `confirm`, count `prompt`)
- [x] Reset: in-page Confirm reset / Cancel
- [x] Count: in-tile number field with Confirm / Cancel; bad values refused in the page, stock unchanged
- [x] End-to-end: reset and count paths (bad value, cancel, good value) with real clicks and typing; no native dialog at any step

## Fix: undo button froze the page (R14)
- [x] Reproduced with real clicks in headless Chrome: a native `confirm()` dialog opened and blocked the page
- [x] In-page confirm (Confirm undo / Cancel) instead of `window.confirm()`
- [x] End-to-end test: click "Check" → "Confirm take out" → "Undo last" → "Confirm undo", stock back, undo record logged, no native dialog

## Iteration 6: no demo result on the live service (R16)
- [x] `app.scan`: demo fallback only when `visionMode(env)` is `demo` (and `DEMO` is not `0`)
- [x] Tests: with a key, "going to Sunny Estate" returns no items; without a key it still returns the demo

## Iteration 5: related-tests hook and the iteration process (D1)
- [x] `scripts/related-tests.mjs` with an exported `relatedTests(file)` and a test for it
- [x] `.kiro/hooks/related-tests.json` (v1), `test-on-save.json` rewritten in v1 without `src/`
- [x] KIRO.md: "Iteration process" section with the five commits

## Iteration 4: CSV export (R15)
- [x] `spec` field in `data/catalog.json`
- [x] `src/csv.js`: cell quoting, formula guard, BOM, rows for storeroom + sites in zh / en
- [x] `GET /api/export.csv`, Export button (server and no-server mode)
- [x] Tests: quoting, commas/quotes/newlines, formula guard, BOM, row content after out/return/undo, language

## Iteration 3: undo the last change (R14)
- [x] `Inventory.undo` / `undoable`, undo records, `bySite` aware of undo
- [x] `POST /api/undo`, "Undo last" button
- [x] Property test P5: after any successful change, undo returns stock and site totals to the state before it; a second undo is refused and changes nothing. P3 replay includes undo records.

## Iteration 2: recognition failures in plain words (R13)
- [x] `VisionError` with kinds from fetch errors, timeouts, HTTP status and bad replies
- [x] `app.scan` returns items + material list + `vision.status` instead of failing
- [x] UI: message per status, Retry, Continue without photo, Confirm disabled while unavailable; photo and sentence kept
- [x] Tests: network, 429, timeout, 500, bad reply, empty result, daily limit

## Iteration 1: auto-deploy (R12)
- [x] `render.yaml`: `autoDeployTrigger: commit` + `autoDeploy: true`
- [ ] Render GitHub App installed on the repo (owner action), then a push deploys by itself
