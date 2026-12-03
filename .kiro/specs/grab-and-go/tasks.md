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

## Iteration 1: auto-deploy (R12)
- [x] `render.yaml`: `autoDeployTrigger: commit` + `autoDeploy: true`
- [ ] Render GitHub App installed on the repo (owner action), then a push deploys by itself
