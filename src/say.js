// One sentence -> what to do. Works offline, no AI.
// "去阳光小区" -> out to site. "进货" / "到货" -> in. "阳光小区退回" -> return from site.
// "领3个摄像头 2卷网线" -> items with counts, so voice alone works with no photo.
const IN = /进货|到货|入库|收货|买回|receive|deliver|stock in|restock/i;
const BACK = /退回|还回|退库|剩下|拿回|return|bring back/i;
const CN = { 零: 0, 一: 1, 两: 2, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };

export function cnNum(s) {
  if (/^\d+$/.test(s)) return +s;
  if (!s || [...s].some(c => !(c in CN))) return null;
  if (!s.includes("十")) return s.length === 1 ? CN[s] : null;
  const [a, b] = s.split("十");
  return (a ? CN[a] : 1) * 10 + (b ? CN[b] : 0);
}

export function findSite(text, sites) {
  const t = (text || "").toLowerCase();
  let best = null, len = 0;
  for (const s of sites)
    for (const a of [s.name, ...s.aliases]) {
      const k = a.toLowerCase();
      if (k && t.includes(k) && k.length > len) { best = s; len = k.length; }
    }
  return best;
}

export function intent(text, sites) {
  const t = text || "";
  const site = findSite(t, sites);
  const dir = BACK.test(t) ? "return" : IN.test(t) ? "in" : "out";
  return { dir, site: site?.id ?? null };
}

// Items said out loud: a number (digits or 一二三) just before an item name.
// Speech often writes "HB 300" or full-width "ＨＢ３００": compare without spaces, NFKC, lower case.
const norm = s => String(s || "").normalize("NFKC").toLowerCase().replace(/\s+/g, "");

// English number words -> digits ("three GX300s" -> "3 GX300s"). Whole words only, so "phone" stays "phone".
const EN = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve",
  "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];
const EN_RE = new RegExp(`\\b(${EN.join("|")})\\b`, "gi");
export const enNums = s => String(s || "").replace(EN_RE, w => String(EN.indexOf(w.toLowerCase())));

export function spokenItems(text, catalog) {
  const t = norm(enNums(text));
  const hits = [];
  for (const c of catalog)
    for (const a of [c.name, ...(c.aliases || []), ...(c.models || [])]) {
      const k = norm(a);
      let i = k ? t.indexOf(k) : -1;
      while (i >= 0) { hits.push({ item: c.id, at: i, end: i + k.length }); i = t.indexOf(k, i + 1); }
    }
  // Where names overlap, keep the longest one.
  hits.sort((a, b) => a.at - b.at || b.end - a.end);
  const kept = [];
  for (const h of hits) if (!kept.some(k => h.at < k.end && h.end > k.at)) kept.push(h);
  const out = {};
  let prevEnd = 0;
  for (const h of kept) {
    // Look back only to the end of the previous item, so "GX300 11交换机" is 11, not 30011.
    const before = t.slice(Math.max(prevEnd, h.at - 8), h.at);
    prevEnd = h.end;
    const m = before.match(/(\d+|[零一两二三四五六七八九十]+)\s*[^\d\s零一两二三四五六七八九十]{0,2}\s*$/);
    const q = m ? cnNum(m[1]) : null;
    out[h.item] = (out[h.item] || 0) + (q || 1);
  }
  return Object.entries(out).map(([item, qty]) => ({ item, qty, confidence: 1 }));
}
