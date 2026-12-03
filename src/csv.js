// R15: stock and site holdings as CSV. No library; runs on the server and in the browser.
const FORMULA = /^[=+\-@\t\r]/;

// One cell: guard against spreadsheet formulas, quote when needed, double inner quotes.
export function csvCell(v) {
  let s = v == null ? "" : String(v);
  if (typeof v !== "number" && FORMULA.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// Rows -> CSV text. CRLF line ends and a UTF-8 BOM, so Excel opens Chinese text correctly.
export const toCSV = rows => "\uFEFF" + rows.map(r => r.map(csvCell).join(",")).join("\r\n") + "\r\n";

const HEAD = { en: ["Name", "Spec", "Quantity", "Unit", "Site"], zh: ["品名", "规格", "数量", "单位", "工地"] };
const STORE = { en: "Storeroom", zh: "仓库" };
const UNIT_ZH = { roll: "卷", pcs: "个", unit: "台", box: "盒", m: "米", set: "套", bag: "袋" };

export function exportRows(inv, lang = "en") {
  const zh = lang === "zh";
  const name = c => (zh && c.aliases?.[0]) || c.name;
  const unit = c => (zh && UNIT_ZH[c.unit]) || c.unit || "";
  const spec = c => c.spec || (c.models || []).join(" / ");
  const siteName = id => { const s = inv.sites.find(x => x.id === id); return s ? (zh && s.aliases?.[0]) || s.name : (zh ? "未指定工地" : "No site"); };
  const rows = [HEAD[zh ? "zh" : "en"]];
  for (const c of inv.catalog) rows.push([name(c), spec(c), inv.stock[c.id] ?? 0, unit(c), STORE[zh ? "zh" : "en"]]);
  const held = inv.bySite();
  for (const [site, items] of Object.entries(held))
    for (const c of inv.catalog) if (items[c.id]) rows.push([name(c), spec(c), items[c.id], unit(c), siteName(site === "null" ? null : site)]);
  return rows;
}
