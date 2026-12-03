# How we used Kiro

Grab & Go was built from an empty folder during Kiroween 2026, with Kiro as the developer at the keyboard and the owner of a small low-voltage installation company as the product lead. He described the pain in one sentence ("parts have no barcode, workers grab them and nobody logs it"); Kiro turned that into specs, code and tests.

## Specs: requirements → design → tasks
`.kiro/specs/grab-and-go/`
- **requirements.md** — 17 numbered requirements (R1–R17) in plain "the system shall" form, plus D1 for the development process. The first build had R1–R11; R12–R17 came one per iteration (below). Two of them carry the product: *R6, never guess a count* and *R8, stock changes only on Confirm, and a bad request changes nothing*.
- **design.md** — one table: each part, its file, its job. It keeps the core (`src/`) free of web code so it can be reused.
- **tasks.md** — checked off as features landed. Every task points back to the requirements it covers.

When the owner changed direction mid-build ("make it the world's simplest in/out", "workers must be able to take things out without naming a site", "add barcodes"), we updated the requirements first, then the code.

## Steering
`.kiro/steering/`
- **product.md** — who the user is (non-technical workers), the core promise (photo or one sentence, then Confirm, never a barcode requirement), and the safety rules: show candidates instead of guessing, stock changes only on Confirm, synthetic demo data only.
- **tech.md** — zero dependencies, ES modules, `node --test`, vision behind one module with a demo fallback, validate every request.

These rules shaped real decisions, for example: unreadable counts come back as `null` and the UI asks the worker. The model never fills them in.

## Hooks
Both hooks use the Kiro v1 hook format (`version: "v1"`, PascalCase triggers).
- `.kiro/hooks/related-tests.json` — `PostFileCreate` and `PostFileSave` on `src/*.js` run `node scripts/related-tests.mjs {{filePath}}`. The script reads the `import` lines in `src/`, walks back from the changed file to every module that depends on it, and runs only the test files that import one of them. Saving `src/csv.js` runs 21 tests in 2 files instead of the whole suite; a new `src/` file that no test imports fails the hook with "No test depends on … Add one", so a module can't land without a test.
- `.kiro/hooks/test-on-save.json` — `PostFileSave` on `test/*.js` or `server.js` runs `npm test`, plus an agent prompt: fix the code, not the test. This file started in the pre-1.0 `when/then` format, which current Kiro does not load; iteration 5 rewrote it in v1 and moved `src/` to the related-tests hook so a save runs tests once.

## Property-based testing
`test/property.test.js`, guided by `.kiro/steering/testing.md`. No library: a seeded random generator (the seed is in the test name, `PBT_SEED=<n> npm test` replays it).
- **P1-P3, the books:** 200 runs × 50 random operations (take out, receive, return, stock count), including bad items, zero, negative and fractional quantities. After every step stock must be a whole number ≥ 0, a failed operation must change nothing and log nothing, and replaying the log from the starting stock must give today's stock.
- **P4, speech:** 500 random sentences mixing item names, model numbers, digits and Chinese numerals in any order must parse back to the same counts.

- **P5, undo:** 200 runs × 40 random changes; after any successful change, undo must put stock *and* per-site totals back exactly as they were, be logged as its own record, and refuse a second undo without changing anything. P3's log replay was extended so the log, undos included, still explains every unit of stock.

P4 caught a real bug on its first run that our example tests missed: in "两台GX300 11交换机" the digits of the model number ran into the next count, so the worker would have taken out **30011** switches. The fix limits the look-back to the end of the previous item; the failing sentence is now a regression test.

P5 also failed on its first run: stock came back right, but site totals kept an `"item": 0` entry after a take-out was undone. Harmless on screen, wrong in an export. `bySite()` now drops items that net to zero.

## Iteration process
After the first build, every change followed the same loop, one change per commit:

1. **Spec first.** Add or change a numbered requirement in `requirements.md`, the how in `design.md`, unchecked tasks in `tasks.md`. Each increment maps to a real behavior change; no placeholder specs.
2. **Code**, then the tests the requirement names (failure branches, properties).
3. **Hooks run tests while editing** (related tests on `src/` saves, the full suite on test saves).
4. **Run the whole suite**, check the tasks off, commit that round alone, push.
5. **Check it for real**: a headless-Chrome run of the screen for UI changes, `curl` for HTTP.

Five rounds after the hackathon build, as an example (`git log --oneline` shows each one):

| # | Commit | Requirement | What changed |
|---|---|---|---|
| 1 | `cb77d48` | R12 | `render.yaml` declares auto-deploy (`autoDeployTrigger: commit`, `autoDeploy: true`). Checking why pushes still did not deploy found the real cause: the repo has no Render webhook (the service was created from a public repo URL), so the design notes the GitHub App install needed. |
| 2 | `b9fa9ab` | R13 | Recognition failures (network, 429, timeout, 5xx, bad reply) no longer fail the preview: spoken items and the material list stay, the screen says "temporarily unavailable, please retry", "nothing recognized" is a separate message, the photo and sentence are kept, Confirm waits. 14 failure-branch tests. |
| 3 | `e67aec0` | R14 | Undo the last stock change, logged as its own record; property test P5. |
| 4 | `ba46e03` | R15 | CSV export of storeroom stock and site holdings: zero dependencies, UTF-8 BOM, quoting, formula-injection guard. |
| 5 | `644c60e` | D1 | The related-tests hook above, both hooks in v1 format, and this section. |

Three more after the five, same loop:

| Commit | Requirement | What changed |
|---|---|---|
| `5299f38` | R16 | The live service never returns the canned demo items; a sentence with no items comes back empty and asks for counts. |
| `df269ef` | R14 fix | Undo froze the page on the live site. P5 passed because the backend was right; a real-click run in headless Chrome showed the cause: `window.confirm()` opened a native dialog that embedded browsers hide or auto-dismiss. The confirm is now in the page, and a browser end-to-end test clicks the whole path and fails on any native dialog. Lesson kept: a property test proves the logic, not the button. |
| `04ba9db` | R17 | Closed the whole class, not just the reported button: a search of the front end for `alert(`, `confirm(`, `prompt(` found two more native dialogs (reset's `confirm`, the count's `prompt`). Reset now asks in the page; a count is typed into the tile with Confirm / Cancel, and a value that is not a whole number 0–99999 is refused before anything is sent. The browser end-to-end test now walks undo, count (four bad values, Cancel, a good value with Enter) and reset (Cancel, Confirm) and fails on a native dialog at any step; run against the old page it fails with `native dialogs opened: prompt: Set count — IP camera`. |

## Tests today
`npm test` runs **50 tests, all passing** (counted from the run, not by hand): `core` 21, `vision-failure` 16, `csv` 5, `related-tests` 4, `property` 3, `e2e-undo` 1. The three property tests cover P1–P3 together, P4 and P5, each over hundreds of random runs. `e2e-undo` drives headless Chrome with real mouse clicks and typing through undo, count and reset, and fails if a native dialog opens at any step; it skips where Chrome is not installed.

## What Kiro did well here
- Turned loose spoken requirements into a numbered spec we could check work against.
- Kept the "AI may misread, but it may not change the books" rule consistent across server, UI and tests.
- Wrote the tests that caught real bugs, for example an old constructor call that broke when the inventory core was extended.
