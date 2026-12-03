// R15: CSV export, no library.
import test from "node:test";
import assert from "node:assert/strict";
import { csvCell, toCSV, exportRows } from "../src/csv.js";
import { Inventory } from "../src/inventory.js";

test("cells: plain, commas, quotes, newlines", () => {
  assert.equal(csvCell("Cat6"), "Cat6");
  assert.equal(csvCell(12), "12");
  assert.equal(csvCell(null), "");
  assert.equal(csvCell("Cat6, 100/box"), '"Cat6, 100/box"');
  assert.equal(csvCell('12" rack'), '"12"" rack"');
  assert.equal(csvCell("line1\nline2"), '"line1\nline2"');
});

test("cells: no spreadsheet formulas, but negative numbers stay numbers", () => {
  for (const bad of ["=1+1", "+cmd", "-2+3", "@SUM(A1)", "\t=x"]) assert.ok(csvCell(bad).replace(/^"/, "").startsWith("'"), bad);
  assert.equal(csvCell('=HYPERLINK("x")'), `"'=HYPERLINK(""x"")"`);
  assert.equal(csvCell(-2), "-2");
});

test("file: UTF-8 BOM, CRLF line ends", () => {
  const s = toCSV([["a", "b"], ["c", "d"]]);
  assert.equal(s, "\uFEFFa,b\r\nc,d\r\n");
});

const seed = () => ({
  catalog: [
    { id: "cam", name: "IP camera", aliases: ["摄像头"], spec: "4MP dome PoE", unit: "pcs" },
    { id: "gx", name: "GPU server GX300", aliases: ["算力服务器"], models: ["GX300", "GX-300"], unit: "unit" },
  ],
  sites: [{ id: "s", name: "Sunny Estate", aliases: ["阳光小区"], bom: [] }],
  stock: { cam: 10, gx: 4 },
});

test("rows: storeroom stock plus what each site holds, in English", () => {
  const inv = new Inventory(seed(), null);
  inv.checkout("s", [{ item: "cam", qty: 3 }]);
  inv.giveBack("s", [{ item: "cam", qty: 1 }]);
  inv.checkout(null, [{ item: "gx", qty: 1 }]);
  assert.deepEqual(exportRows(inv, "en"), [
    ["Name", "Spec", "Quantity", "Unit", "Site"],
    ["IP camera", "4MP dome PoE", 8, "pcs", "Storeroom"],
    ["GPU server GX300", "GX300 / GX-300", 3, "unit", "Storeroom"],
    ["IP camera", "4MP dome PoE", 2, "pcs", "Sunny Estate"],
    ["GPU server GX300", "GX300 / GX-300", 1, "unit", "No site"],
  ]);
});

test("rows: Chinese headers, names and units; undone take-outs leave no site row", () => {
  const inv = new Inventory(seed(), null);
  inv.checkout("s", [{ item: "cam", qty: 3 }]);
  inv.undo();
  assert.deepEqual(exportRows(inv, "zh"), [
    ["品名", "规格", "数量", "单位", "工地"],
    ["摄像头", "4MP dome PoE", 10, "个", "仓库"],
    ["算力服务器", "GX300 / GX-300", 4, "台", "仓库"],
  ]);
});
