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

## Deployment (R12)
- `render.yaml` is a Render Blueprint: one free web service, `npm start`, health check `/api/state`.
- Auto-deploy is set in the file: `autoDeployTrigger: commit` (current field) and `autoDeploy: true` (the older name, kept for readers; Render uses `autoDeployTrigger` when both are present).
- Render can only auto-deploy when it receives GitHub push events, which needs the Render GitHub App installed on this repository. A service created from a public repo URL has no webhook and never auto-deploys, whatever the file says.
