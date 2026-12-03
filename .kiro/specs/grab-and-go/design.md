# Design

Browser (photo, voice via Web Speech, confirm) -> `server.js` -> `say` (direction, site, spoken items) + `recognize` (photo) -> `compare` -> worker confirms -> `Inventory.checkout`.

| Part | File | Job |
|---|---|---|
| Recognizer | `src/recognize.js` | photo to items, with confidence and candidates |
| Sentence | `src/say.js` | sentence to in/out/return, site, items |
| Matcher | `src/matcher.js` | site list vs photo: ok / short / extra |
| Inventory | `src/inventory.js` | atomic checkout, log, JSON file |
| UI | `public/index.html` | one page, big buttons |
