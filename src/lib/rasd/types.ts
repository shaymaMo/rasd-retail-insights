export type Cell = string | number | null;
export type Kind = "sales" | "inventory";

export interface RawRow {
  /** Row number in the original file (the header is row 1). */
  n: number;
  cells: Cell[];
}

export interface Sheet {
  name: string;
  headers: string[];
  rows: RawRow[];
}

export interface ParsedFile {
  id: string;
  fileName: string;
  size: number;
  fileType: "CSV" | "Excel";
  sheets: Sheet[];
  /** The original file as chosen by the user, kept so it can be stored in the cloud. */
  raw?: File | undefined;
}

export interface Source {
  id: string;
  fileName: string;
  size: number;
  fileType: "CSV" | "Excel";
  sheetName: string | null;
  headers: string[];
  rows: RawRow[];
}

export interface FieldDef {
  key: string;
  label: string;
}

export const SALES_FIELDS: FieldDef[] = [
  { key: "product_id", label: "معرّف المنتج" },
  { key: "product_name", label: "اسم المنتج" },
  { key: "quantity_sold", label: "الكمية المباعة" },
  { key: "unit_price", label: "سعر البيع للوحدة" },
  { key: "unit_cost", label: "تكلفة البيع للوحدة" },
  { key: "line_total", label: "إجمالي قيمة البيع" },
  { key: "transaction_date", label: "تاريخ البيع" },
  { key: "invoice_id", label: "معرّف الفاتورة" },
];

export const INVENTORY_FIELDS: FieldDef[] = [
  { key: "product_id", label: "معرّف المنتج" },
  { key: "product_name", label: "اسم المنتج" },
  { key: "stock_quantity", label: "الكمية المتاحة" },
  { key: "stock_unit_cost", label: "تكلفة المخزون للوحدة" },
  { key: "reorder_level", label: "حد إعادة الطلب" },
];

export const FIELDS: Record<Kind, FieldDef[]> = { sales: SALES_FIELDS, inventory: INVENTORY_FIELDS };

/** One entry per source column: the unified field key, or null when unused. */
export type Mapping = (string | null)[];

export const KIND_LABEL: Record<Kind, string> = { sales: "المبيعات", inventory: "المخزون" };
