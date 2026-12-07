import type { Analytics, ProductStat } from "./analytics";
import { coverageLabel, days, num, units } from "./format";

export type Priority = "high" | "medium" | "low";
export type RecType = "low_cover" | "below_reorder" | "out_of_stock" | "negative_margin" | "no_sales" | "least_moving" | "cover_check";

export interface RecCandidate {
  id: string;
  type: RecType;
  priority: Priority;
  product: { key: string; id: string | null; name: string };
  /** Figures computed from the approved data; shown as-is, never rewritten by AI. */
  evidence: string[];
  facts: Record<string, number | string | null>;
}

export interface RecText {
  title: string;
  reason: string;
  decision: string;
}

/** Coverage at or below this many days flags a product for a stock review. */
export const LOW_COVER_DAYS = 7;
const MAX = 5;

function unitsFloat(n: number): string {
  return Number.isInteger(n) ? units(n) : `${num(n)} وحدة`;
}

function evidence(p: ProductStat, a: Analytics): string[] {
  const lines: string[] = [];
  const stock = p.stock === null ? "المتاح: غير موجود في المخزون" : `المتاح: ${units(p.stock)}`;
  lines.push(`${stock} • المباع: ${units(p.units)}`);
  if (p.units > 0) lines.push(`المتوسط اليومي: ${unitsFloat(p.dailyAvg)} خلال ${days(a.period.days)}`);
  else lines.push(`مدة التحليل: ${days(a.period.days)}`);
  if (p.coverageDays !== null) lines.push(`التغطية الحسابية: ${coverageLabel(p.coverageDays)}`);
  if (p.reorder !== null) lines.push(`حد إعادة الطلب: ${units(p.reorder)}`);
  return lines;
}

/**
 * Picks which products deserve a review and why, from the numbers alone.
 * The AI later only words these candidates; it never chooses or changes them.
 */
export function buildCandidates(a: Analytics): RecCandidate[] {
  const out: RecCandidate[] = [];
  const used = new Set<string>();
  const add = (p: ProductStat, type: RecType, priority: Priority, extra: string[] = []) => {
    if (used.has(p.key) || out.length >= MAX) return;
    used.add(p.key);
    out.push({
      id: `r${out.length + 1}`,
      type,
      priority,
      product: { key: p.key, id: p.id, name: p.name },
      evidence: [...evidence(p, a), ...extra],
      facts: {
        stock: p.stock, units_sold: p.units, sales_value: p.sales, gross_profit: p.profit,
        daily_average_units: Math.round(p.dailyAvg * 100) / 100,
        coverage_days: p.coverageDays === null ? null : Math.round(p.coverageDays * 10) / 10,
        reorder_level: p.reorder, avg_unit_price: p.avgPrice, avg_unit_cost: p.avgCost,
        period_days: a.period.days,
      },
    });
  };

  const sold = a.products.filter((p) => p.units > 0);
  const stocked = sold.filter((p) => p.stock !== null);

  stocked.filter((p) => p.stock === 0).slice(0, 1).forEach((p) => add(p, "out_of_stock", "high"));
  if (a.hasReorder)
    stocked
      .filter((p) => p.reorder !== null && (p.stock ?? 0) <= p.reorder)
      .slice(0, 2)
      .forEach((p) => add(p, "below_reorder", "high"));
  stocked
    .filter((p) => p.coverageDays !== null && p.coverageDays <= LOW_COVER_DAYS)
    .slice(0, 2)
    .forEach((p) => add(p, "low_cover", "high"));

  const losing = sold.find((p) => p.profit !== null && p.profit < 0);
  if (losing)
    add(losing, "negative_margin", "high", [
      `متوسط السعر: ${num(losing.avgPrice ?? 0)} • متوسط التكلفة: ${num(losing.avgCost ?? 0)}`,
    ]);

  const idle = a.products
    .filter((p) => p.units <= 0 && (p.stock ?? 0) > 0)
    .sort((x, y) => (y.stock ?? 0) - (x.stock ?? 0))[0];
  if (idle) add(idle, "no_sales", "medium");

  if (sold.length > 1) {
    const least = [...sold].reverse().find((p) => !used.has(p.key));
    if (least) add(least, "least_moving", "medium");
  }

  const rest = stocked
    .filter((p) => !used.has(p.key) && p.coverageDays !== null)
    .sort((x, y) => (x.coverageDays ?? 0) - (y.coverageDays ?? 0));
  for (const p of rest) {
    if (out.length >= 3) break;
    add(p, "cover_check", "low");
  }
  return out;
}

/** Plain wording used when the AI explanation is unavailable. */
export function fallbackText(c: RecCandidate): RecText {
  const n = c.product.name;
  const stock = typeof c.facts["stock"] === "number" ? units(c.facts["stock"]) : "غير مسجّل";
  const sold = units(Number(c.facts["units_sold"] ?? 0));
  const cover = typeof c.facts["coverage_days"] === "number" ? coverageLabel(c.facts["coverage_days"]) : null;
  switch (c.type) {
    case "out_of_stock":
      return {
        title: `راجع رصيد ${n} الفعلي`,
        reason: `بيع ${sold} خلال الفترة، والمتاح المسجّل صفر.`,
        decision: "تحقّق من الرصيد الفعلي قبل أي قرار؛ البيانات لا تحدد كمية أو موعد شراء.",
      };
    case "below_reorder":
      return {
        title: `راجع رصيد ${n}`,
        reason: `المتاح ${stock}، وهو عند حد إعادة الطلب المسجّل أو دونه.`,
        decision: "راجع الرصيد الفعلي ومدة التوريد لتحديد حاجة الطلب.",
      };
    case "low_cover":
      return {
        title: `راجع رصيد ${n} الفعلي`,
        reason: `بيع ${sold}، والمتاح المسجّل ${stock}${cover ? `؛ التغطية الحسابية ${cover}` : ""}.`,
        decision: "تحقّق من الرصيد ومدة التوريد؛ لا يكفي ذلك لتأكيد انخفاض المخزون أو تحديد طلب.",
      };
    case "negative_margin":
      return {
        title: `راجع تسعير ${n}`,
        reason: "متوسط سعر البيع أقل من متوسط التكلفة المسجّلة خلال الفترة.",
        decision: "راجع السعر والتكلفة في المصدر قبل تعديل التسعير.",
      };
    case "no_sales":
      return {
        title: `راجع ${n}: لا مبيعات خلال الفترة`,
        reason: `المتاح ${stock} دون أي بيع مسجّل خلال الفترة.`,
        decision: "راجع عرض المنتج وحركته قبل زيادة مخزونه؛ سبب غياب البيع غير معلوم.",
      };
    case "least_moving":
      return {
        title: "راجع الأقل حركة خلال الفترة",
        reason: `بيع ${sold} فقط، وهي أقل كمية بين المنتجات المباعة. لا نحكم عليه بالركود.`,
        decision: "راجع حركة المنتج وعرضه قبل زيادة المخزون؛ سبب ضعف البيع غير معلوم.",
      };
    case "cover_check":
      return {
        title: `راجع الحاجة لزيادة مخزون ${n}`,
        reason: `المتاح ${stock} مقابل بيع ${sold} خلال الفترة.`,
        decision: "تحقّق من الكمية المتاحة قبل زيادتها، دون افتراض كمية شراء أو موعد محدد.",
      };
  }
}

export const PRIORITY_LABEL: Record<Priority, string> = {
  high: "أولوية مرتفعة",
  medium: "أولوية متوسطة",
  low: "أولوية منخفضة",
};
