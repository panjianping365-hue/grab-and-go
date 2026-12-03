# Requirements

Goal: the simplest stock in/out a non-technical worker can use with no training and no barcode.

**R1.** The app shall have one main screen: photo, voice, one sentence, Confirm.
**R2.** From one sentence the system shall decide direction (out to a site, in, return from a site) and the site.
**R3.** When the sentence names items with counts (digits or Chinese numerals), the system shall use them with no photo and no AI.
**R4.** When a photo is given, the system shall recognize items and counts; what the worker said wins over the photo.
**R5.** If an item has 2-3 candidates and confidence below 0.95, the worker shall pick one before Confirm.
**R6.** If a count cannot be read, it shall be left blank for the worker; the system shall never guess.
**R7.** For stock out, the system shall compare with the site's material list and show short / extra.
**R8.** Stock shall change only on Confirm, and a bad or overdrawn request shall change nothing.
**R9.** Every change shall be logged with time, person, site and lines; a stock count keeps before/after.
**R10.** The core shall be plain modules plus a two-call HTTP API so other systems can reuse it.
**R11.** No keys or company data in the repo; demo data is synthetic.
**R12.** Every push to `main` shall deploy the live demo automatically; the deploy setting lives in `render.yaml`, not only in the Render dashboard.
**R13.** When photo recognition fails (no network, HTTP 429 or 5xx, timeout, unreadable reply), the preview shall still return the spoken and scanned items and the material-list check, marked `vision: unavailable`, and the screen shall say "Recognition is temporarily unavailable, please retry". This is distinct from `vision: none` (the photo was read but nothing was recognized). The photo and the typed sentence shall be kept for the retry, and Confirm shall stay disabled until the retry succeeds or the worker drops the photo.
**R14.** After a stock change is confirmed (out, in, return or count), the worker shall be able to undo the most recent one. Undo shall put stock and the site's totals back exactly as they were before that change, shall be logged as its own record pointing to the change it reverses, and shall leave the original record in the log. Only the latest change can be undone, once; anything else is refused and changes nothing.
**R15.** The stock card shall have an Export button that downloads a CSV with the columns name, spec, quantity, unit, site: one row per item for the storeroom stock, plus one row per item per site for what that site currently holds (taken minus returned). Headers and names follow the screen language. It shall open correctly in Excel (UTF-8 with BOM, quoted fields), and no cell may start a spreadsheet formula. No library.

## Development process
**D1.** When the agent creates or saves a file in `src/`, Kiro shall run only the tests that depend on that file (directly or through other `src/` modules) and report failures back to the agent; a new `src/` file that no test depends on shall be reported as missing a test. Saving a test file or `server.js` shall run the whole suite. Hooks use the Kiro v1 hook format (`.kiro/hooks/*.json`, `version: "v1"`).
**R16.** When a vision key is configured (the live service), the preview shall never return canned demo items: a sentence that names no items, with no photo and no barcode, shall come back empty and the screen shall ask for counts. The demo result is only for running with no key.
**R17.** The app shall not use native browser dialogs (`alert`, `confirm`, `prompt`) anywhere: every confirmation and every typed value happens inside the page, with Confirm and Cancel. Resetting the demo data asks in the page first. A stock count is typed into the tile itself; a value that is not a whole number from 0 to 99999 is refused with a message and changes nothing, and Cancel changes nothing.
