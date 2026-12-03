# How we used Kiro

Grab & Go was built from an empty folder during Kiroween 2026, with Kiro as the developer at the keyboard and the owner of a small low-voltage installation company as the product lead. He described the pain in one sentence ("parts have no barcode, workers grab them and nobody logs it"); Kiro turned that into specs, code and tests.

## Specs: requirements → design → tasks
`.kiro/specs/grab-and-go/`
- **requirements.md** — 11 numbered requirements (R1–R11) in plain "the system shall" form. Two of them carry the product: *R6, never guess a count* and *R8, stock changes only on Confirm, and a bad request changes nothing*.
- **design.md** — one table: each part, its file, its job. It keeps the core (`src/`) free of web code so it can be reused.
- **tasks.md** — checked off as features landed. Every task points back to the requirements it covers.

When the owner changed direction mid-build ("make it the world's simplest in/out", "workers must be able to take things out without naming a site", "add barcodes"), we updated the requirements first, then the code.

## Steering
`.kiro/steering/`
- **product.md** — who the user is (non-technical workers), the core promise (photo or one sentence, then Confirm, never a barcode requirement), and the safety rules: show candidates instead of guessing, stock changes only on Confirm, synthetic demo data only.
- **tech.md** — zero dependencies, ES modules, `node --test`, vision behind one module with a demo fallback, validate every request.

These rules shaped real decisions, for example: unreadable counts come back as `null` and the UI asks the worker. The model never fills them in.

## Hooks
`.kiro/hooks/test-on-save.json` — when a file in `src/`, `test/` or `server.js` is saved, Kiro runs `npm test` and fixes the code, not the test. The suite grew from 4 to 21 tests as features were added (inventory rules, sentence parsing with Chinese numerals, barcodes, the vision API contract, reset).

## Property-based testing
`test/property.test.js`, guided by `.kiro/steering/testing.md`. No library: a seeded random generator (the seed is in the test name, `PBT_SEED=<n> npm test` replays it).
- **P1-P3, the books:** 200 runs × 50 random operations (take out, receive, return, stock count), including bad items, zero, negative and fractional quantities. After every step stock must be a whole number ≥ 0, a failed operation must change nothing and log nothing, and replaying the log from the starting stock must give today's stock.
- **P4, speech:** 500 random sentences mixing item names, model numbers, digits and Chinese numerals in any order must parse back to the same counts.

P4 caught a real bug on its first run that our example tests missed: in "两台GX300 11交换机" the digits of the model number ran into the next count, so the worker would have taken out **30011** switches. The fix limits the look-back to the end of the previous item; the failing sentence is now a regression test.

## What Kiro did well here
- Turned loose spoken requirements into a numbered spec we could check work against.
- Kept the "AI may misread, but it may not change the books" rule consistent across server, UI and tests.
- Wrote the tests that caught real bugs, for example an old constructor call that broke when the inventory core was extended.
