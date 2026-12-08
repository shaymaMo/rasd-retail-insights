import { describe, expect, it } from "vitest";
import { computeAnalytics } from "@/lib/rasd/analytics";
import type { InvRow, SalesRow } from "@/lib/rasd/quality";
import { buildCandidates } from "@/lib/rasd/recommendations";

// The approved design example: 3 products over 1–30 January 2026.
const day = (d: number) => `2026-01-${String(d).padStart(2, "0")}`;
function sale(n: number, id: string, qty: number, price: number, cost: number | null, d: number): SalesRow {
  return { n, key: id, id, name: null, qty, price, cost, total: qty * price, date: day(d), invoice: null };
}
const sales: SalesRow[] = [
  sale(1, "P001", 60, 6, 4, 1),
  sale(2, "P001", 60, 6, 4, 30),
  sale(3, "P002", 30, 20, 15, 10),
  sale(4, "P003", 2, 10, 7, 20),
];
const inventory: InvRow[] = [
  { n: 1, key: "P001", id: "P001", name: null, qty: 8, cost: null, reorder: null },
  { n: 2, key: "P002", id: "P002", name: null, qty: 45, cost: null, reorder: null },
  { n: 3, key: "P003", id: "P003", name: null, qty: 40, cost: null, reorder: null },
];
const names = new Map([["P001", "حليب ١ لتر"], ["P002", "أرز ١ كغ"], ["P003", "شاي ٢٥ كيسًا"]]);
const caps = { byId: true, invoices: false, grossProfit: true, inventoryValue: false, reorder: false };

describe("analytics from approved rows", () => {
  const a = computeAnalytics(sales, inventory, caps, names);

  it("totals sales, gross profit and units over the period", () => {
    expect(a.period.days).toBe(30);
    expect(a.totalSales).toBe(1340);
    expect(a.grossProfit).toBe(396);
    expect(a.units).toBe(152);
  });

  it("reports unavailable figures as null, never zero", () => {
    expect(a.invoiceCount).toBeNull();
    expect(a.inventoryValue).toBeNull();
    const noCost = computeAnalytics(sales, inventory, { ...caps, grossProfit: false }, names);
    expect(noCost.grossProfit).toBeNull();
  });

  it("computes coverage as stock divided by average daily units", () => {
    const cover = Object.fromEntries(a.products.map((p) => [p.id, Math.round(p.coverageDays ?? -1)]));
    expect(cover).toEqual({ P001: 2, P002: 45, P003: 600 });
  });

  it("ranks review priorities: short cover high, least moving medium, the rest low", () => {
    const recs = buildCandidates(a).map((c) => [c.product.id, c.priority]);
    expect(recs).toEqual([
      ["P001", "high"],
      ["P003", "medium"],
      ["P002", "low"],
    ]);
  });
});
