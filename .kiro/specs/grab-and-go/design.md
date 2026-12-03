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

## Recognition failures (R13)
- `recognize` throws a `VisionError` with `kind`: `network`, `timeout`, `rate_limit` (429), `server` (5xx and other HTTP errors), `bad_reply` (no JSON).
- `app.scan` catches it and never fails the whole preview: it returns the spoken/scanned items, the material-list lines, and `vision: { status, kind? }` where status is `ok`, `none` (read, nothing found), `unavailable` (the call failed) or `limit` (our own daily photo cap). No photo means no `vision` field.
- The UI keeps the photo and the sentence in memory, shows the message for the status with "Retry" and "Continue without photo", and disables Confirm while status is `unavailable` or `limit`.

## Deployment (R12)
- `render.yaml` is a Render Blueprint: one free web service, `npm start`, health check `/api/state`.
- Auto-deploy is set in the file: `autoDeployTrigger: commit` (current field) and `autoDeploy: true` (the older name, kept for readers; Render uses `autoDeployTrigger` when both are present).
- Render can only auto-deploy when it receives GitHub push events, which needs the Render GitHub App installed on this repository. A service created from a public repo URL has no webhook and never auto-deploys, whatever the file says.
