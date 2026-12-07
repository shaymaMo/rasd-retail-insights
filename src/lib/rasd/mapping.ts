import { FIELDS, type Kind, type Mapping } from "./types";

export function normalizeHeader(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[^a-z0-9\u0600-\u06FF]/g, "");
}

const ID = [
  "sku", "barcode", "product id", "item id", "item code", "product code", "code", "id", "upc",
  "معرف المنتج", "الباركود", "باركود", "رمز المنتج", "كود المنتج", "كود الصنف", "رقم الصنف",
  "رقم المنتج", "رمز الصنف", "الكود", "الرمز",
];
const NAME = [
  "product name", "item name", "product", "item", "name", "description",
  "اسم المنتج", "اسم الصنف", "المنتج", "الصنف", "الوصف", "البيان",
];
const COST = [
  "unit cost", "cost", "cost price", "purchase price", "cogs",
  "تكلفة الوحدة", "التكلفة", "سعر التكلفة", "سعر الشراء", "تكلفة",
];

const SYNONYMS: Record<Kind, Record<string, string[]>> = {
  sales: {
    product_id: ID,
    product_name: NAME,
    quantity_sold: [
      "quantity sold", "qty sold", "units sold", "quantity", "qty", "units",
      "الكمية المباعة", "الكمية", "كمية", "العدد", "الوحدات المباعة",
    ],
    unit_price: [
      "unit price", "price", "sale price", "selling price",
      "سعر الوحدة", "سعر البيع", "السعر", "سعر",
    ],
    unit_cost: COST,
    line_total: [
      "total", "line total", "amount", "total amount", "sales amount", "net amount", "revenue",
      "الإجمالي", "المبلغ", "إجمالي البيع", "القيمة", "اجمالي المبيعات",
    ],
    transaction_date: [
      "date", "transaction date", "sale date", "sales date", "invoice date", "order date",
      "تاريخ البيع", "التاريخ", "تاريخ الفاتورة", "تاريخ العملية", "تاريخ",
    ],
    invoice_id: [
      "invoice id", "invoice no", "invoice number", "invoice", "receipt", "receipt no",
      "order id", "transaction id", "رقم الفاتورة", "الفاتورة", "معرف الفاتورة", "رقم الإيصال",
    ],
  },
  inventory: {
    product_id: ID,
    product_name: NAME,
    stock_quantity: [
      "stock quantity", "stock", "on hand", "quantity on hand", "balance", "available",
      "available quantity", "quantity", "qty", "الرصيد", "الكمية المتاحة", "المخزون",
      "الكمية الحالية", "المتاح", "الكمية", "كمية",
    ],
    stock_unit_cost: COST,
    reorder_level: [
      "reorder level", "reorder point", "min stock", "minimum", "min quantity",
      "حد إعادة الطلب", "الحد الأدنى", "نقطة إعادة الطلب", "حد الطلب",
    ],
  },
};

const NORMALIZED: Record<Kind, Record<string, string[]>> = {
  sales: norm(SYNONYMS.sales),
  inventory: norm(SYNONYMS.inventory),
};

function norm(table: Record<string, string[]>): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [k, list] of Object.entries(table)) out[k] = list.map(normalizeHeader);
  return out;
}

function score(header: string, synonyms: string[]): number {
  const exact = synonyms.indexOf(header);
  if (exact >= 0) return 1000 - exact;
  let best = 0;
  for (const s of synonyms) {
    if (s.length >= 4 && header.includes(s)) best = Math.max(best, 100 + s.length);
  }
  return best;
}

/** Suggests a unified field for each column from its name; each field is used once. */
export function autoMap(kind: Kind, headers: string[]): Mapping {
  const table = NORMALIZED[kind];
  const candidates: { col: number; field: string; s: number }[] = [];
  headers.forEach((h, col) => {
    const n = normalizeHeader(h);
    for (const [field, synonyms] of Object.entries(table)) {
      const s = score(n, synonyms);
      if (s > 0) candidates.push({ col, field, s });
    }
  });
  candidates.sort((a, b) => b.s - a.s);
  const mapping: Mapping = headers.map(() => null);
  const used = new Set<string>();
  for (const c of candidates) {
    if (mapping[c.col] !== null || used.has(c.field)) continue;
    mapping[c.col] = c.field;
    used.add(c.field);
  }
  return mapping;
}

const SALES_HINT = /sale|مبيع|invoice|فاتور/i;
const STOCK_HINT = /stock|inventor|مخزون|رصيد|مستودع/i;

/** Guesses whether a sheet holds sales or inventory, from its name and columns. */
export function guessKind(name: string, headers: string[]): Kind | null {
  let sales = SALES_HINT.test(name) ? 2 : 0;
  let stock = STOCK_HINT.test(name) ? 2 : 0;
  const s = autoMap("sales", headers);
  if (s.includes("transaction_date")) sales += 2;
  if (s.includes("unit_price") || s.includes("line_total")) sales += 1;
  if (s.includes("invoice_id")) sales += 1;
  const stockOnly = ["stock", "onhand", "balance", "available", "reorder", "الرصيد", "المخزون", "المتاح"].map(normalizeHeader);
  if (headers.some((h) => stockOnly.some((k) => normalizeHeader(h).includes(k)))) stock += 2;
  if (autoMap("inventory", headers).includes("reorder_level")) stock += 1;
  if (sales === stock) return null;
  return sales > stock ? "sales" : "inventory";
}

export function fieldLabel(kind: Kind, key: string): string {
  return FIELDS[kind].find((f) => f.key === key)?.label ?? key;
}

/** Required fields that are still unmapped; any entry blocks the next step. */
export function missingRequired(sales: Mapping, inventory: Mapping): Record<Kind, string[]> {
  const out: Record<Kind, string[]> = { sales: [], inventory: [] };
  const sId = sales.includes("product_id");
  const sName = sales.includes("product_name");
  const iId = inventory.includes("product_id");
  const iName = inventory.includes("product_name");
  if (!sId && !sName) out.sales.push("معرّف المنتج أو اسم المنتج");
  if (!sales.includes("quantity_sold")) out.sales.push("الكمية المباعة");
  if (!sales.includes("unit_price") && !sales.includes("line_total"))
    out.sales.push("سعر البيع للوحدة أو إجمالي قيمة البيع");
  if (!sales.includes("transaction_date")) out.sales.push("تاريخ البيع");
  if (!iId && !iName) out.inventory.push("معرّف المنتج أو اسم المنتج");
  if (!inventory.includes("stock_quantity")) out.inventory.push("الكمية المتاحة");
  if ((sId || sName) && (iId || iName) && !(sId && iId) && !(sName && iName))
    out.inventory.push("حقل مشترك مع المبيعات لتعريف المنتج (المعرّف أو الاسم)");
  return out;
}
