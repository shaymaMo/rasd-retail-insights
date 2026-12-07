import type { Analytics } from "./analytics";
import type { RecCandidate } from "./recommendations";

const MAX_PRODUCTS = 300;
const MAX_DAYS = 400;

/** Compact, computed summary of the approved data sent to the AI as its only source. */
export function buildAiContext(a: Analytics, warnings: string[], recs: RecCandidate[]): string {
  const r1 = (n: number | null) => (n === null ? null : Math.round(n * 10) / 10);
  return JSON.stringify({
    period: a.period,
    monetary_unit: "وحدة الملف (غير محددة)",
    totals: {
      total_sales: a.totalSales,
      cost_of_goods_sold: a.cogs,
      gross_profit: a.grossProfit,
      units_sold: a.units,
      invoice_count: a.invoiceCount,
      inventory_value: a.inventoryValue,
      product_count: a.products.length,
    },
    not_available: {
      net_profit: "المصدر لا يتضمن المصروفات التشغيلية",
      gross_profit: a.grossProfit === null ? "تكلفة المبيعات غير مكتملة" : null,
      invoice_count: a.invoiceCount === null ? "معرّف الفاتورة غير متوفر" : null,
      inventory_value: a.inventoryValue === null ? "تكلفة المخزون غير متوفرة" : null,
      reorder_level: a.hasReorder ? null : "لا يتوفر حد إعادة طلب أو مدة توريد",
    },
    coverage_definition: "coverage_days = stock ÷ daily_avg_units خلال الفترة؛ قيمة حسابية وليست توقعًا للنفاد",
    products_sorted_by_units_sold: a.products.slice(0, MAX_PRODUCTS).map((p) => ({
      id: p.id, name: p.name, units_sold: p.units, sales: p.sales, gross_profit: p.profit,
      stock: p.stock, reorder_level: p.reorder, daily_avg_units: Math.round(p.dailyAvg * 100) / 100,
      coverage_days: r1(p.coverageDays),
    })),
    products_truncated: a.products.length > MAX_PRODUCTS,
    daily_sales: a.daily.slice(-MAX_DAYS),
    data_quality_warnings: warnings,
    recommendations: recs.map((c) => ({
      priority: c.priority, type: c.type, product: c.product.name, product_id: c.product.id, facts: c.facts,
    })),
  });
}
