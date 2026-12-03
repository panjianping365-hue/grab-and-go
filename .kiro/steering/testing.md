# Testing steering
- Every rule in the spec that protects the books gets a property test in `test/property.test.js`, not just examples:
  - P1 stock is always a whole number >= 0
  - P2 a failed operation changes nothing and is not logged
  - P3 replaying the log from the starting stock gives today's stock
  - P4 any sentence built from item names and counts (digits or Chinese numerals, any order) parses back to the same counts
- Property tests use a seeded generator; the seed is in the test name. Reproduce with `PBT_SEED=<seed> npm test`.
- When a property test finds a bug, fix the code and add the failing case as a plain regression test in `test/core.test.js`.
