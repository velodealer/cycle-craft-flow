import { assertEquals } from "jsr:@std/assert";
import { parseQuoteSheet } from "../../../src/lib/quoteExcelImport.ts";

const rows = [
  ["COLNAGO Y1RS BIKE BUILD"], [],
  ["S/N", "ITEM", "SPECIFICATION", "QUANTITY"],
  [1, "Bike", "2027 Colnago Y1Rs", 1],
  [2, "Frame Size", "Large", null],
  [10, "Tyres", "Continental GP5000S TR", 2],
  [15, "Disc Size", "Sram E1 Rotor (160mm)", 2],
];

Deno.test("parses parts with quantities and categories", () => {
  const s = parseQuoteSheet(rows)!;
  assertEquals(s.title, "COLNAGO Y1RS BIKE BUILD");
  assertEquals(s.lines.map((l) => [l.category, l.qty]), [["Bike", 1], ["Tyres", 2], ["Brakes", 2]]);
});
Deno.test("rows without quantity become notes, not parts", () => {
  assertEquals(parseQuoteSheet(rows)!.notes, ["Frame Size: Large"]);
});
Deno.test("no spec header returns null", () => {
  assertEquals(parseQuoteSheet([["a", "b"]]), null);
});
