import { num, productsCount, records, rowsCount, rowsList } from "./format";
import { KIND_LABEL, type Cell, type Kind, type Mapping, type Source } from "./types";

export interface SalesRow {
  n: number;
  key: string;
  id: string | null;
  name: string | null;
  qty: number;
  price: number;
  cost: number | null;
  total: number;
  date: string;
  invoice: string | null;
}

export interface InvRow {
  n: number;
  key: string;
  id: string | null;
  name: string | null;
  qty: number;
  cost: number | null;
  reorder: number | null;
}

export interface Issue {
  id: string;
  level: "error" | "warning";
  dataset: Kind;
  title: string;
  where: string;
  impact: string;
  fix: string;
}

export interface Capabilities {
  byId: boolean;
  invoices: boolean;
  grossProfit: boolean;
  inventoryValue: boolean;
  reorder: boolean;
}

export interface QualityResult {
  errors: Issue[];
  warnings: Issue[];
  notes: string[];
  sales: SalesRow[];
  inventory: InvRow[];
  caps: Capabilities;
  status: Record<Kind, { ok: boolean; rows: number; detail: string }>;
  names: Map<string, string>;
}

const DIGITS: Record<string, string> = {};
"٠١٢٣٤٥٦٧٨٩".split("").forEach((d, i) => (DIGITS[d] = String(i)));
"۰۱۲۳۴۵۶۷۸۹".split("").forEach((d, i) => (DIGITS[d] = String(i)));

function latinDigits(s: string): string {
  return s.replace(/[٠-٩۰-۹]/g, (d) => DIGITS[d] ?? d);
}

/** undefined = empty cell, null = present but not a number. */
export function parseNumber(c: Cell | undefined): number | null | undefined {
  if (c === null || c === undefined) return undefined;
  if (typeof c === "number") return Number.isFinite(c) ? c : null;
  let s = latinDigits(c).trim();
  if (s === "") return undefined;
  s = s
    .replace(/ر\.?\s?س\.?|ريال|ج\.?\s?م\.?|جنيه|د\.?\s?إ\.?|درهم|SAR|EGP|AED|USD|\$/gi, "")
    .replace(/[\s\u00A0\u200E\u200F\u061C]/g, "")
    .replace(/[,٬]/g, "")
    .replace(/٫/g, ".")
    .replace(/−/g, "-");
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  return Number(s);
}

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
  يناير: 1, فبراير: 2, مارس: 3, أبريل: 4, ابريل: 4, مايو: 5, يونيو: 6, يوليو: 7, أغسطس: 8,
  اغسطس: 8, سبتمبر: 9, أكتوبر: 10, اكتوبر: 10, نوفمبر: 11, ديسمبر: 12,
};

type DateShape =
  | { f: "ymd"; y: number; m: number; d: number }
  | { f: "xxy"; a: number; b: number; y: number }
  | { f: "text"; y: number; m: number; d: number }
  | { f: "serial"; y: number; m: number; d: number };

function fullYear(y: number): number {
  return y < 100 ? 2000 + y : y;
}

function shapeOf(c: Cell): DateShape | null {
  if (typeof c === "number") {
    if (c < 20000 || c > 80000) return null;
    const dt = new Date(Date.UTC(1899, 11, 30) + Math.floor(c) * 86400000);
    return { f: "serial", y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
  }
  if (c === null) return null;
  const s = latinDigits(c).trim();
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/.exec(s);
  if (m) return { f: "ymd", y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})(?:\s.*)?$/.exec(s);
  if (m) return { f: "xxy", a: Number(m[1]), b: Number(m[2]), y: fullYear(Number(m[3])) };
  m = /^(\d{1,2})[\s-]+([A-Za-z\u0600-\u06FF]+)\.?,?[\s-]+(\d{2}|\d{4})$/.exec(s);
  if (m) {
    const mo = MONTHS[(m[2] ?? "").toLowerCase().slice(0, /[a-z]/i.test(m[2] ?? "") ? 3 : 20)];
    if (mo) return { f: "text", y: fullYear(Number(m[3])), m: mo, d: Number(m[1]) };
  }
  m = /^([A-Za-z]+)\.?\s+(\d{1,2}),?\s+(\d{4})$/.exec(s);
  if (m) {
    const mo = MONTHS[(m[1] ?? "").toLowerCase().slice(0, 3)];
    if (mo) return { f: "text", y: Number(m[3]), m: mo, d: Number(m[2]) };
  }
  return null;
}

function iso(y: number, m: number, d: number): string | null {
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  if (y < 1990 || y > 2100) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function text(c: Cell | undefined): string | null {
  if (c === null || c === undefined) return null;
  const s = String(c).replace(/\s+/g, " ").trim();
  return s === "" ? null : s;
}

function looseName(s: string): string {
  return latinDigits(s)
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, "");
}

/**
 * Unifies both datasets and checks their quality. Pure arithmetic and rules:
 * no AI is involved here.
 */
export function runQuality(
  salesSrc: Source,
  salesMap: Mapping,
  invSrc: Source,
  invMap: Mapping,
): QualityResult {
  const sCol = (f: string) => salesMap.indexOf(f);
  const iCol = (f: string) => invMap.indexOf(f);
  const byId = sCol("product_id") >= 0 && iCol("product_id") >= 0;
  const errors: Issue[] = [];
  const warnings: Issue[] = [];
  const notes: string[] = [];
  const S = KIND_LABEL.sales;
  const I = KIND_LABEL.inventory;

  // ---------- Sales ----------
  const dateCol = sCol("transaction_date");
  const shapes = salesSrc.rows.map((r) => (dateCol >= 0 ? shapeOf(r.cells[dateCol] ?? null) : null));
  const xxy = shapes.filter((s): s is Extract<DateShape, { f: "xxy" }> => s?.f === "xxy");
  const monthFirst = !xxy.some((s) => s.a > 12) && xxy.some((s) => s.b > 12);
  const ambiguous = xxy.length > 0 && !xxy.some((s) => s.a > 12 || s.b > 12);
  const formats = new Set(shapes.filter((s) => s !== null).map((s) => s.f));

  const sales: SalesRow[] = [];
  const bad = { identity: [] as number[], qty: [] as number[], date: [] as number[], price: [] as number[] };
  const negativeQty: number[] = [];
  const missingCost: number[] = [];
  const seen = new Set<string>();
  const dupRows: number[] = [];
  const hasPrice = sCol("unit_price") >= 0;
  const hasTotal = sCol("line_total") >= 0;
  const usedCols = salesMap.map((f, i) => (f ? i : -1)).filter((i) => i >= 0);

  salesSrc.rows.forEach((r, idx) => {
    const get = (f: string) => (sCol(f) >= 0 ? r.cells[sCol(f)] : undefined);
    const id = text(get("product_id"));
    const name = text(get("product_name"));
    const key = byId ? id : name;
    const qty = parseNumber(get("quantity_sold"));
    const price = parseNumber(get("unit_price"));
    const lineTotal = parseNumber(get("line_total"));
    const cost = parseNumber(get("unit_cost"));
    const shape = shapes[idx] ?? null;
    let date: string | null = null;
    if (shape) {
      date =
        shape.f === "xxy"
          ? monthFirst
            ? iso(shape.y, shape.a, shape.b)
            : iso(shape.y, shape.b, shape.a)
          : iso(shape.y, shape.m, shape.d);
    }
    let ok = true;
    if (!key) (bad.identity.push(r.n), (ok = false));
    if (qty === undefined || qty === null) (bad.qty.push(r.n), (ok = false));
    if (!date) (bad.date.push(r.n), (ok = false));
    const priceOk = hasPrice && typeof price === "number" && price >= 0;
    const totalOk = hasTotal && typeof lineTotal === "number";
    if (!priceOk && !totalOk) (bad.price.push(r.n), (ok = false));
    if (hasPrice && typeof price === "number" && price < 0 && totalOk) (bad.price.push(r.n), (ok = false));

    const sig = JSON.stringify(usedCols.map((c) => r.cells[c] ?? null));
    if (seen.has(sig)) dupRows.push(r.n);
    seen.add(sig);

    if (!ok || !key || typeof qty !== "number" || !date) return;
    if (qty < 0) negativeQty.push(r.n);
    const total = totalOk ? (lineTotal as number) : qty * (price as number);
    const unitPrice = priceOk ? (price as number) : qty !== 0 ? total / qty : 0;
    const unitCost = typeof cost === "number" && cost >= 0 ? cost : null;
    if (unitCost === null) missingCost.push(r.n);
    sales.push({
      n: r.n, key, id, name, qty, price: unitPrice, cost: unitCost, total, date,
      invoice: text(get("invoice_id")),
    });
  });

  const err = (dataset: Kind, id: string, title: string, where: string, impact: string, fix: string) =>
    errors.push({ id, level: "error", dataset, title, where, impact, fix });
  const warn = (dataset: Kind, id: string, title: string, where: string, impact: string, fix: string) =>
    warnings.push({ id, level: "warning", dataset, title, where, impact, fix });

  if (bad.identity.length)
    err("sales", "s-identity", `هوية منتج غير محددة • ${records(bad.identity.length)}`,
      `${S}، ${rowsList(bad.identity)} • ${byId ? "المعرّف" : "اسم المنتج"} فارغ`,
      "لا يمكن ربط هذه المبيعات بمنتج. لن ندمجها بالاسم.",
      "أكمل المعرّف، أو احذف السجل إن كان فارغًا، ثم أعد رفع المبيعات.");
  if (bad.qty.length)
    err("sales", "s-qty", `كمية غير صحيحة • ${records(bad.qty.length)}`,
      `${S}، ${rowsList(bad.qty)} • الكمية المباعة فارغة أو ليست رقمًا`,
      "يمنع احتساب الوحدات المباعة وقيمة المبيعات.",
      "صحّح الكمية في الملف الأصلي، ثم أعد رفع المبيعات.");
  if (bad.date.length)
    err("sales", "s-date", `تاريخ غير صالح • ${records(bad.date.length)}`,
      `${S}، ${rowsList(bad.date)} • تاريخ البيع فارغ أو غير مقروء`,
      "يمنع تحديد فترة التحليل ومتوسط البيع اليومي.",
      "صحّح التاريخ في الملف الأصلي، ثم أعد رفع المبيعات.");
  if (bad.price.length)
    err("sales", "s-price", `سعر غير صحيح • ${records(bad.price.length)}`,
      `${S}، ${rowsList(bad.price)} • السعر فارغ أو سالب أو ليس رقمًا`,
      "يمنع احتساب قيمة المبيعات.",
      "صحّح السعر في الملف الأصلي، ثم أعد رفع المبيعات.");

  // ---------- Inventory ----------
  const invBad = { identity: [] as number[], qty: [] as number[], negative: [] as { n: number; v: number }[] };
  const invAll: InvRow[] = [];
  invSrc.rows.forEach((r) => {
    const get = (f: string) => (iCol(f) >= 0 ? r.cells[iCol(f)] : undefined);
    const id = text(get("product_id"));
    const name = text(get("product_name"));
    const key = byId ? id : name;
    const qty = parseNumber(get("stock_quantity"));
    const cost = parseNumber(get("stock_unit_cost"));
    const reorder = parseNumber(get("reorder_level"));
    let ok = true;
    if (!key) (invBad.identity.push(r.n), (ok = false));
    if (qty === undefined || qty === null) (invBad.qty.push(r.n), (ok = false));
    else if (qty < 0) (invBad.negative.push({ n: r.n, v: qty }), (ok = false));
    if (!ok || !key || typeof qty !== "number") return;
    invAll.push({
      n: r.n, key, id, name, qty,
      cost: typeof cost === "number" && cost >= 0 ? cost : null,
      reorder: typeof reorder === "number" && reorder >= 0 ? reorder : null,
    });
  });

  const inventory: InvRow[] = [];
  const invByKey = new Map<string, InvRow>();
  const conflict: number[] = [];
  const invDup: number[] = [];
  for (const r of invAll) {
    const first = invByKey.get(r.key);
    if (!first) {
      invByKey.set(r.key, r);
      inventory.push(r);
    } else if (first.qty === r.qty && first.cost === r.cost) invDup.push(r.n);
    else conflict.push(r.n);
  }

  if (invBad.negative.length) {
    const first = invBad.negative[0];
    err("inventory", "i-negative", `كمية سالبة • ${records(invBad.negative.length)}`,
      `${I}، ${rowsList(invBad.negative.map((x) => x.n))}${first ? ` • الكمية المتاحة: ${num(first.v)}` : ""}`,
      "يمنع اعتماد رصيد المنتج وحساب تغطيته.",
      "صحّح الكمية في الملف الأصلي، ثم أعد رفع المخزون.");
  }
  if (invBad.identity.length)
    err("inventory", "i-identity", `هوية منتج غير محددة • ${records(invBad.identity.length)}`,
      `${I}، ${rowsList(invBad.identity)} • ${byId ? "المعرّف" : "اسم المنتج"} فارغ`,
      "لا يمكن ربط السجل بالمبيعات. لن ندمجه بالاسم.",
      "أكمل المعرّف، أو احذف السجل إن كان فارغًا، ثم أعد الرفع.");
  if (invBad.qty.length)
    err("inventory", "i-qty", `كمية غير صحيحة • ${records(invBad.qty.length)}`,
      `${I}، ${rowsList(invBad.qty)} • الكمية المتاحة فارغة أو ليست رقمًا`,
      "يمنع اعتماد رصيد المنتج وحساب تغطيته.",
      "صحّح الكمية في الملف الأصلي، ثم أعد رفع المخزون.");
  if (conflict.length)
    err("inventory", "i-conflict", `رصيد متعارض للمنتج نفسه • ${records(conflict.length)}`,
      `${I}، ${rowsList(conflict)} • المنتج مكرر بكمية مختلفة`,
      "لا يمكن تحديد الرصيد الصحيح للمنتج.",
      "أبقِ سجلًا واحدًا لكل منتج في الملف الأصلي، ثم أعد رفع المخزون.");

  // ---------- Warnings ----------
  const invoices = sCol("invoice_id") >= 0 && sales.length > 0 && sales.every((r) => r.invoice !== null);
  if (!invoices)
    warn("sales", "w-invoice", "معرّف الفاتورة غير متوفر", `${rowsCount(salesSrc.rows.length)} مبيعات متأثرة`,
      "لن يظهر عدد الفواتير؛ المبيعات والوحدات لا تتأثر.",
      "يمكن المتابعة دون هذا المؤشر، أو إضافة المعرّف إلى الملف المصدر.");

  const grossProfit = sales.length > 0 && missingCost.length === 0;
  if (!grossProfit)
    warn("sales", "w-cost", "تكلفة المبيعات غير مكتملة",
      sCol("unit_cost") < 0 ? "لا يوجد عمود لتكلفة الوحدة في المبيعات" : `${S}، ${rowsList(missingCost)} • التكلفة فارغة أو غير صحيحة`,
      "لن يظهر الربح الإجمالي في البطاقات والجداول والإجابات. لا تُعرض قيمة صفرية بديلة.",
      "يمكن المتابعة دون الربح الإجمالي، أو استبدال ملف المبيعات بعد إكمال التكلفة.");

  const invNoCost = inventory.filter((r) => r.cost === null);
  const inventoryValue = inventory.length > 0 && invNoCost.length === 0;
  if (!inventoryValue)
    warn("inventory", "w-stock-cost", "تكلفة المخزون غير متوفرة", `${productsCount(invNoCost.length)} متأثرة`,
      `لن تظهر قيمة المخزون.${grossProfit ? " تكلفة المبيعات المكتملة تتيح الربح الإجمالي." : ""}`,
      "يمكن المتابعة دون قيمة المخزون؛ لا تُستخدم تكلفة تاريخية كتقييم حالي.");

  if (negativeQty.length)
    warn("sales", "w-negative", `كميات مبيعات سالبة • ${records(negativeQty.length)}`,
      `${S}، ${rowsList(negativeQty)}`,
      "تُحتسب كمرتجعات وتُطرح من المبيعات والوحدات.",
      "إن لم تكن مرتجعات، صحّح الكمية في الملف المصدر وأعد رفع المبيعات.");

  if (dupRows.length)
    warn("sales", "w-dup", `سجلات مبيعات مكررة محتملة • ${records(dupRows.length)}`,
      `${S}، ${rowsList(dupRows)} • مطابقة تمامًا لصفوف سابقة`,
      "تُحتسب كما وردت؛ ترفع المبيعات والوحدات إن كانت تكرارًا فعليًا.",
      "إن لم تكن عمليات مستقلة، احذف التكرار من الملف المصدر وأعد رفع المبيعات.");
  if (invDup.length)
    warn("inventory", "w-inv-dup", `سجلات مخزون مكررة • ${records(invDup.length)}`,
      `${I}، ${rowsList(invDup)} • مطابقة لسجل سابق للمنتج نفسه`,
      "احتُسب رصيد المنتج مرة واحدة فقط.",
      "احذف التكرار من الملف المصدر إن رغبت.");

  if (formats.size > 1)
    warn("sales", "w-date-format", "اختلاف تنسيقات التواريخ",
      `${num(formats.size)} تنسيقات مختلفة في عمود تاريخ البيع`,
      `وُحّدت التواريخ إلى تنسيق واحد${ambiguous ? "؛ فُسّرت التواريخ الملتبسة على أنها يوم/شهر/سنة" : ""}.`,
      "راجع فترة التحليل في المعاينة؛ وحّد التنسيق في الملف المصدر إن بدت خاطئة.");

  // Product names
  const names = new Map<string, string>();
  const variants = new Map<string, Map<string, number>>();
  const addName = (key: string, name: string | null, weight: number) => {
    if (!name) return;
    const m = variants.get(key) ?? new Map<string, number>();
    m.set(name, (m.get(name) ?? 0) + weight);
    variants.set(key, m);
  };
  inventory.forEach((r) => addName(r.key, r.name, 1e9));
  sales.forEach((r) => addName(r.key, r.name, 1));
  const multi: string[] = [];
  for (const [key, m] of variants) {
    const sorted = [...m.entries()].sort((a, b) => b[1] - a[1]);
    names.set(key, sorted[0]?.[0] ?? key);
    if (byId && m.size > 1) multi.push(`${key}: ${sorted.map(([n]) => `«${n}»`).slice(0, 3).join(" و")}`);
  }
  if (multi.length)
    warn("sales", "w-names", `اختلاف أسماء المنتجات • ${productsCount(multi.length)}`,
      `مثل ${multi[0] ?? ""}`,
      "وُحّد الاسم حسب المعرّف؛ الأرقام لا تتأثر.",
      "وحّد الاسم في الملفات المصدر إن رغبت.");

  const loose = new Map<string, Set<string>>();
  for (const [key, name] of names) {
    const l = looseName(byId ? name : key);
    const set = loose.get(l) ?? new Set<string>();
    set.add(key);
    loose.set(l, set);
  }
  const alike = [...loose.values()].filter((s) => s.size > 1);
  if (alike.length) {
    const sample = [...(alike[0] ?? [])].slice(0, 2).map((k) => `«${byId ? `${names.get(k) ?? ""} (${k})` : k}»`).join(" و");
    warn("inventory", "w-alike", `أسماء متشابهة لمنتجات مختلفة • ${num(alike.length)}`,
      `مثل ${sample}`,
      "تُعامل كمنتجات مستقلة؛ لا ندمجها لمجرد تشابه الاسم.",
      byId ? "راجع المعرّفات في الملف المصدر إن كانت للمنتج نفسه." : "وحّد كتابة الاسم أو أضف معرّفًا للمنتج في الملفين.");
  }
  if (!byId)
    warn("inventory", "w-no-id", "الربط بالاسم دون معرّف", "لا يوجد معرّف منتج مشترك بين الملفين",
      "أي اختلاف في كتابة الاسم يفصل المنتج إلى سجلين.",
      "أضف SKU أو Barcode إلى الملفين لربط أدق.");

  const soldKeys = new Set(sales.map((r) => r.key));
  const notStocked = [...soldKeys].filter((k) => !invByKey.has(k));
  if (notStocked.length && inventory.length)
    warn("inventory", "w-not-stocked", `منتجات مباعة غير موجودة في المخزون • ${productsCount(notStocked.length)}`,
      `مثل ${notStocked.slice(0, 3).map((k) => `«${names.get(k) ?? k}»`).join("، ")}`,
      "تظهر مبيعاتها دون رصيد أو تغطية مخزون.",
      "أضفها إلى ملف المخزون إن كانت ما زالت متوفرة.");

  // ---------- Notes ----------
  const reorder = inventory.length > 0 && inventory.every((r) => r.reorder !== null);
  if (errors.length === 0) {
    if (formats.size <= 1)
      notes.push(
        `تواريخ المبيعات صالحة وبتنسيق واحد${ambiguous ? "؛ فُسّرت على أنها يوم/شهر/سنة" : ""}.` +
          (dupRows.length === 0 && invDup.length === 0 ? " لا توجد سجلات مكررة." : ""),
      );
    else if (dupRows.length === 0 && invDup.length === 0) notes.push("لا توجد سجلات مكررة.");
  }
  if (!reorder) notes.push("لا يتوفر حد إعادة طلب؛ تُعرض أرصدة المخزون دون تصنيف «منخفض».");
  notes.push("نطابق المنتجات بين الملفين بالمعرّف، ولا ندمجها لمجرد تشابه أسمائها.");

  const sErr = errors.filter((e) => e.dataset === "sales");
  const iErr = errors.filter((e) => e.dataset === "inventory");
  const sBadRows = new Set([...bad.identity, ...bad.qty, ...bad.date, ...bad.price]).size;
  const iBadRows = new Set([...invBad.identity, ...invBad.qty, ...invBad.negative.map((x) => x.n), ...conflict]).size;

  return {
    errors, warnings, notes, sales, inventory, names,
    caps: { byId, invoices, grossProfit, inventoryValue, reorder },
    status: {
      sales: {
        ok: sErr.length === 0,
        rows: salesSrc.rows.length,
        detail: sErr.length === 0 ? "المطابقة مؤكدة والقيم صالحة" : `${records(sBadRows)} تحتاج إلى تصحيح`,
      },
      inventory: {
        ok: iErr.length === 0,
        rows: invSrc.rows.length,
        detail: iErr.length === 0 ? "المطابقة مؤكدة والقيم صالحة" : `${records(iBadRows)} تحتاج إلى تصحيح`,
      },
    },
  };
}
