// Compare what was seen on the table with the site's material list.
export function compare(bom, seen) {
  const have = {};
  for (const s of seen) have[s.item] = (have[s.item] || 0) + (s.qty || 0);
  const lines = [];
  for (const b of bom) {
    const got = have[b.item] || 0;
    const diff = got - b.qty;
    lines.push({ item: b.item, need: b.qty, got, status: diff === 0 ? "ok" : diff < 0 ? "short" : "extra", diff });
    delete have[b.item];
  }
  for (const [item, got] of Object.entries(have))
    lines.push({ item, need: 0, got, status: "extra", diff: got });
  return lines;
}
