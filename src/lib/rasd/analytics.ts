import type { Capabilities, InvRow, SalesRow } from "./quality";

export interface ProductStat {
  key: string;
  id: string | null;
  name: string;
  units: number;
  sales: number;
  profit: number | null;
  avgPrice: number | null;
  avgCost: number | null;
  stock: number | null;
  reorder: number | null;
  dailyAvg: number;
  /** Stock divided by average daily units sold; null when nothing was sold. */
  coverageDays: number | null;
}

export interface Analytics {
  period: { from: string; to: string; days: number };
  totalSales: number;
  cogs: number | null;
  grossProfit: number | null;
  units: number;
  invoiceCount: number | null;
  inventoryValue: number | null;
  hasReorder: boolean;
  byId: boolean;
  products: ProductStat[];
  daily: { date: string; sales: number; units: number }[];
  rows: { sales: number; inventory: number };
}

const DAY = 86400000;

/** Computes every indicator from the approved rows. Arithmetic only, no AI. */
export function computeAnalytics(
  sales: SalesRow[],
  inventory: InvRow[],
  caps: Capabilities,
  names: Map<string, string>,
): Analytics {
  let from = sales[0]?.date ?? "";
  let to = from;
  for (const r of sales) {
    if (r.date < from) from = r.date;
    if (r.date > to) to = r.date;
  }
  const periodDays = from ? Math.round((Date.parse(to) - Date.parse(from)) / DAY) + 1 : 0;

  const stats = new Map<string, ProductStat & { cost: number }>();
  const ensure = (key: string, id: string | null) => {
    let s = stats.get(key);
    if (!s) {
      s = {
        key, id, name: names.get(key) ?? key, units: 0, sales: 0, profit: null, avgPrice: null,
        avgCost: null, stock: null, reorder: null, dailyAvg: 0, coverageDays: null, cost: 0,
      };
      stats.set(key, s);
    }
    return s;
  };

  const daily = new Map<string, { sales: number; units: number }>();
  const invoices = new Set<string>();
  let totalSales = 0;
  let units = 0;
  let cogs = 0;
  for (const r of sales) {
    const s = ensure(r.key, r.id);
    s.units += r.qty;
    s.sales += r.total;
    s.cost += r.qty * (r.cost ?? 0);
    totalSales += r.total;
    units += r.qty;
    cogs += r.qty * (r.cost ?? 0);
    const d = daily.get(r.date) ?? { sales: 0, units: 0 };
    d.sales += r.total;
    d.units += r.qty;
    daily.set(r.date, d);
    if (r.invoice) invoices.add(r.invoice);
  }

  let inventoryValue = 0;
  for (const r of inventory) {
    const s = ensure(r.key, r.id);
    s.stock = r.qty;
    s.reorder = r.reorder;
    inventoryValue += r.qty * (r.cost ?? 0);
  }

  const products: ProductStat[] = [...stats.values()].map(({ cost, ...s }) => {
    const dailyAvg = periodDays > 0 ? s.units / periodDays : 0;
    return {
      ...s,
      profit: caps.grossProfit ? round(s.sales - cost) : null,
      avgPrice: s.units > 0 ? round(s.sales / s.units) : null,
      avgCost: caps.grossProfit && s.units > 0 ? round(cost / s.units) : null,
      sales: round(s.sales),
      dailyAvg,
      coverageDays: s.stock !== null && dailyAvg > 0 ? s.stock / dailyAvg : null,
    };
  });
  products.sort((a, b) => b.units - a.units || b.sales - a.sales);

  return {
    period: { from, to, days: periodDays },
    totalSales: round(totalSales),
    cogs: caps.grossProfit ? round(cogs) : null,
    grossProfit: caps.grossProfit ? round(totalSales - cogs) : null,
    units,
    invoiceCount: caps.invoices ? invoices.size : null,
    inventoryValue: caps.inventoryValue ? round(inventoryValue) : null,
    hasReorder: caps.reorder,
    byId: caps.byId,
    products,
    daily: [...daily.entries()]
      .sort((a, b) => (a[0] < b[0] ? -1 : 1))
      .map(([date, d]) => ({ date, sales: round(d.sales), units: d.units })),
    rows: { sales: sales.length, inventory: inventory.length },
  };
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}
