const nf = new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 2 });
const nf1 = new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 1 });

export function num(n: number): string {
  return nf.format(n);
}

/** Arabic count phrase: one / two / 3-10 / 11+. */
export function plural(
  n: number,
  f: { one: string; two: string; few: string; many: string },
): string {
  if (!Number.isInteger(n) || n < 0) return `${nf1.format(n)} ${f.many}`;
  if (n === 0) return `${num(0)} ${f.many}`;
  if (n === 1) return f.one;
  if (n === 2) return f.two;
  const mod = n % 100;
  if (mod >= 3 && mod <= 10) return `${num(n)} ${f.few}`;
  return `${num(n)} ${f.many}`;
}

export const units = (n: number) =>
  plural(n, { one: "وحدة واحدة", two: "وحدتان", few: "وحدات", many: "وحدة" });
export const days = (n: number) =>
  plural(n, { one: "يوم واحد", two: "يومان", few: "أيام", many: "يومًا" });
export const records = (n: number) =>
  plural(n, { one: "سجل واحد", two: "سجلان", few: "سجلات", many: "سجلًا" });
export const rowsCount = (n: number) =>
  plural(n, { one: "صف واحد", two: "صفان", few: "صفوف", many: "صفًا" });
export const productsCount = (n: number) =>
  plural(n, { one: "منتج واحد", two: "منتجان", few: "منتجات", many: "منتجًا" });
export const errorsCount = (n: number) =>
  plural(n, { one: "خطأ مانع واحد", two: "خطآن مانعان", few: "أخطاء مانعة", many: "خطأً مانعًا" });
export const warningsCount = (n: number) =>
  plural(n, { one: "تحذير واحد", two: "تحذيران", few: "تحذيرات", many: "تحذيرًا" });
export const columnsCount = (n: number) =>
  plural(n, { one: "عمود واحد", two: "عمودان", few: "أعمدة", many: "عمودًا" });

function toDate(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`);
}

const dfFull = new Intl.DateTimeFormat("ar-EG", {
  day: "2-digit",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const dfMonthYear = new Intl.DateTimeFormat("ar-EG", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export function dateLabel(iso: string): string {
  return dfFull.format(toDate(iso));
}

export function periodLabel(from: string, to: string): string {
  if (from === to) return dateLabel(from);
  if (from.slice(0, 7) === to.slice(0, 7)) {
    const d1 = num(Number(from.slice(8, 10)));
    const d2 = num(Number(to.slice(8, 10)));
    return `${d1}–${d2} ${dfMonthYear.format(toDate(from))}`;
  }
  return `${dateLabel(from)} – ${dateLabel(to)}`;
}

export function fileSize(bytes: number): string {
  if (bytes < 1024) return `${num(bytes)} بايت`;
  if (bytes < 1024 * 1024) return `${nf1.format(bytes / 1024)} ك.ب`;
  return `${nf1.format(bytes / (1024 * 1024))} م.ب`;
}

export function rowsList(ns: number[]): string {
  const shown = ns.slice(0, 5).map((n) => num(n));
  const more = ns.length > 5 ? " وغيرها" : "";
  if (ns.length === 1) return `الصف ${shown[0] ?? ""}`;
  return `الصفوف ${shown.join("، ")}${more}`;
}

export function coverageLabel(d: number | null): string {
  if (d === null) return "لا مبيعات";
  if (d < 1) return "أقل من يوم";
  return days(Math.round(d));
}

const tf = new Intl.DateTimeFormat("ar-EG", { hour: "2-digit", minute: "2-digit" });

export function timeLabel(d: Date): string {
  return tf.format(d);
}

export const recsCount = (n: number) =>
  plural(n, { one: "توصية واحدة مفسّرة", two: "توصيتان مفسّرتان", few: "توصيات مفسّرة", many: "توصية مفسّرة" });
