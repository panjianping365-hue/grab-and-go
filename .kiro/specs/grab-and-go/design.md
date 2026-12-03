# Design

Browser (photo, barcode, voice via Web Speech, confirm) -> `server.js` -> `src/app.js`: `say` (direction, site, spoken items) + barcodes + `recognize` (photo) -> `compare` -> worker confirms -> `Inventory`.

| Part | File | Job |
|---|---|---|
| App | `src/app.js` | the two calls: `scan` (preview, changes nothing) and `post` (confirm, setup) |
| Recognizer | `src/recognize.js` | photo to items, with confidence and candidates |
| Sentence | `src/say.js` | sentence to in/out/return, site, items |
| Matcher | `src/matcher.js` | site list vs photo: ok / short / extra |
| Inventory | `src/inventory.js` | atomic checkout / receive / return / count, barcodes, log; storage is pluggable |
| UI | `public/index.html` | one page, big buttons |

## Hooks (D1)
| Hook file | Trigger | Matcher | Action |
|---|---|---|---|
| `related-tests.json` | `PostFileCreate`, `PostFileSave` | `src/*.js` | `node scripts/related-tests.mjs {{filePath}}` |
| `test-on-save.json` | `PostFileSave` | `test/*.js`, `server.js` | `npm test` |

- `scripts/related-tests.mjs` reads `import ... from "./x.js"` lines in `src/` to build who-imports-whom, walks it backwards from the changed file, then picks the `test/*.test.js` files that import any module in that set, and runs them with `node --test`. Exit 1 on a failing test, or when a `src/` file has no test at all, so the agent sees it.
- `test-on-save.json` was in the pre-1.0 `when/then` format, which IDE 1.0 and CLI V3 do not load; it is rewritten in v1. Its old `src/**` pattern moves to the new hook so a src save runs tests once, not twice.

## CSV export (R15)
- `src/csv.js`, no Node or browser APIs: `csvCell` quotes when needed, doubles quotes, and prefixes `'` to a value starting with `= + - @` or a tab/CR (formula injection); `toCSV(rows)` joins with CRLF and starts with a UTF-8 BOM; `exportRows(inv, lang)` builds the rows.
- Spec column: the item's `spec` from `catalog.json`, else its model numbers. Site column: "Storeroom / 仓库" for stock, the site name for site holdings (`bySite`, zero rows already dropped).
- Server: `GET /api/export.csv?lang=zh|en` as an attachment. No-server mode: the page builds the same CSV with the same module and downloads a Blob.

## Undo (R14)
- The log stays append-only. `Inventory.undo(who)` looks at the last record only. If it is an `out`, `in`, `return` or `adjust` that has not been undone, it applies the exact reverse (out → add back, in/return → take away, adjust → set back to `before`) and appends `{type:"undo", ref, of, site, lines | item, before, after}`.
- Because only the latest record can be undone, nothing has touched stock since, so the reverse always lands on the "before" state; the in/return reverse is still checked so stock can never go negative.
- `undoable()` tells the UI what the next undo would reverse; `bySite()` and log replay treat `undo` as the reverse of `of`.
- HTTP / app route: `POST /api/undo`. UI: an "Undo last" button on the stock card, naming what it reverses.
- The confirmation is in the page, not `window.confirm()`: the first tap turns the button into "Confirm undo" / "Cancel". A native dialog blocks the page until it is answered, and embedded or automated browsers either hide it (the page looks frozen) or auto-dismiss it (`confirm()` returns false, so no request is sent). Both happened on the live site.
- End-to-end test `test/e2e-undo.test.js`: starts the real server, drives headless Chrome with real mouse clicks from the sentence to the undo, and fails if any native dialog opens. It skips (with the reason) where Chrome or `WebSocket` is not available.

## No native dialogs (R17)
- A native dialog blocks the page until answered; embedded and automated browsers hide or auto-dismiss it (this froze Undo on the live site, see R14). So all three confirmations are in-page state + one re-render:
  - Undo: `undoAsk` (the ref being undone) → "Confirm undo / Cancel".
  - Reset: `resetAsk` → "Confirm reset / Cancel" in Setup.
  - Count: `adjAsk` (item id) → the tile turns into a number field with Confirm / Cancel; Enter confirms, Esc cancels. The page checks the value (whole number 0–99999) before calling `/api/adjust`; a bad value shows a message in the tile and sends nothing. The server checks again.
- `test/e2e-undo.test.js` (now covering undo, reset and count) records every `Page.javascriptDialogOpening` and fails if there is one at any step.

## Demo result (R16)
- `demo()` returns a fixed set of items. `app.scan` uses it only when nothing was said, scanned or photographed **and** `visionMode(env)` is `demo` (no key) and `DEMO` is not `0`. The live service has a key, so it never shows canned items; an empty preview shows "Nothing seen. Say the counts."

## Recognition failures (R13)
- `recognize` throws a `VisionError` with `kind`: `network`, `timeout`, `rate_limit` (429), `server` (5xx and other HTTP errors), `bad_reply` (no JSON).
- `app.scan` catches it and never fails the whole preview: it returns the spoken/scanned items, the material-list lines, and `vision: { status, kind? }` where status is `ok`, `none` (read, nothing found), `unavailable` (the call failed) or `limit` (our own daily photo cap). No photo means no `vision` field.
- The UI keeps the photo and the sentence in memory, shows the message for the status with "Retry" and "Continue without photo", and disables Confirm while status is `unavailable` or `limit`.

## Deployment (R12)
- `render.yaml` is a Render Blueprint: one free web service, `npm start`, health check `/api/state`.
- Auto-deploy is set in the file: `autoDeployTrigger: commit` (current field) and `autoDeploy: true` (the older name, kept for readers; Render uses `autoDeployTrigger` when both are present).
- Render can only auto-deploy when it receives GitHub push events, which needs the Render GitHub App installed on this repository. A service created from a public repo URL has no webhook and never auto-deploys, whatever the file says.
