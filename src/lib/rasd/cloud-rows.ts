import type { InvRow, QualityResult, SalesRow } from "./quality";

/** Compact row shapes sent to and read from the cloud database. */
export type ProductTuple = [key: string, sku: string | null, name: string | null, display: string];
export type SalesTuple = [
  n: number,
  key: string,
  id: string | null,
  name: string | null,
  qty: number,
  price: number,
  cost: number | null,
  total: number,
  date: string,
  invoice: string | null,
];
export type InvTuple = [
  n: number,
  key: string,
  id: string | null,
  name: string | null,
  qty: number,
  cost: number | null,
  reorder: number | null,
];

export type UsedAs = "sales" | "inventory" | "workbook";

/** What the browser needs, besides the original files, to reopen an import where it was left. */
export interface SavedState {
  mode: "separate" | "workbook";
  kinds: Record<string, "sales" | "inventory" | "ignore">;
  mappings: { sales: (string | null)[] | null; inventory: (string | null)[] | null };
  mappingConfirmed: boolean;
  rechecked: ("sales" | "inventory")[];
}

export const packSale = (r: SalesRow): SalesTuple => [
  r.n, r.key, r.id, r.name, r.qty, r.price, r.cost, r.total, r.date, r.invoice,
];
export const unpackSale = (t: SalesTuple): SalesRow => ({
  n: t[0], key: t[1], id: t[2], name: t[3], qty: t[4], price: t[5], cost: t[6], total: t[7], date: t[8], invoice: t[9],
});
export const packInv = (r: InvRow): InvTuple => [r.n, r.key, r.id, r.name, r.qty, r.cost, r.reorder];
export const unpackInv = (t: InvTuple): InvRow => ({
  n: t[0], key: t[1], id: t[2], name: t[3], qty: t[4], cost: t[5], reorder: t[6],
});

/** One product per matching key, in first-seen order (sales first, then inventory). */
export function packProducts(q: Pick<QualityResult, "sales" | "inventory" | "names">): ProductTuple[] {
  const seen = new Map<string, ProductTuple>();
  for (const r of [...q.sales, ...q.inventory]) {
    const hit = seen.get(r.key);
    if (hit) {
      hit[1] ??= r.id;
      hit[2] ??= r.name;
    } else {
      seen.set(r.key, [r.key, r.id, r.name, q.names.get(r.key) ?? r.name ?? r.key]);
    }
  }
  return [...seen.values()];
}

export function namesOf(products: ProductTuple[]): Map<string, string> {
  return new Map(products.map((p) => [p[0], p[3]]));
}
