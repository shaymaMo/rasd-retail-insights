import type { Cell, ParsedFile, RawRow, Sheet } from "./types";

let counter = 0;

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/**
 * Reads a CSV or Excel file in the browser. Date cells become ISO strings so no
 * timezone can shift them; everything else keeps its raw value.
 */
export async function parseFile(file: File): Promise<ParsedFile> {
  const lower = file.name.toLowerCase();
  const isCsv = lower.endsWith(".csv");
  const isExcel = lower.endsWith(".xlsx") || lower.endsWith(".xls");
  if (!isCsv && !isExcel) throw new Error("unsupported");

  const XLSX = await import("xlsx");
  const wb = isCsv
    ? XLSX.read((await file.text()).replace(/^\uFEFF/, ""), { type: "string", raw: true })
    : XLSX.read(await file.arrayBuffer(), { type: "array", cellNF: true });

  const sheets: Sheet[] = [];
  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name];
    const ref = ws?.["!ref"];
    if (!ws || !ref) continue;
    const range = XLSX.utils.decode_range(ref);
    const grid: Cell[][] = [];
    for (let r = range.s.r; r <= range.e.r; r++) {
      const row: Cell[] = [];
      for (let c = range.s.c; c <= range.e.c; c++) {
        const cell = ws[XLSX.utils.encode_cell({ r, c })] as
          | { t?: string; v?: unknown; z?: unknown; w?: string }
          | undefined;
        if (!cell || cell.v === undefined || cell.v === null) {
          row.push(null);
        } else if (cell.t === "n" && typeof cell.v === "number") {
          if (typeof cell.z === "string" && XLSX.SSF.is_date(cell.z)) {
            const d = XLSX.SSF.parse_date_code(cell.v) as { y: number; m: number; d: number };
            row.push(`${d.y}-${pad(d.m)}-${pad(d.d)}`);
          } else {
            row.push(cell.v);
          }
        } else if (cell.t === "d" && cell.v instanceof Date) {
          row.push(cell.v.toISOString().slice(0, 10));
        } else {
          const s = String(cell.v).trim();
          row.push(s === "" ? null : s);
        }
      }
      grid.push(row);
    }
    const headerIdx = grid.findIndex((row) => row.some((c) => c !== null));
    const headerRow = grid[headerIdx];
    if (!headerRow) continue;
    const headers = headerRow.map((c, i) => (c === null ? `عمود ${i + 1}` : String(c).trim()));
    // Drop trailing columns that have neither a header nor data.
    const rows: RawRow[] = [];
    for (let i = headerIdx + 1; i < grid.length; i++) {
      const cells = grid[i];
      if (!cells || cells.every((c) => c === null)) continue;
      rows.push({ n: range.s.r + i + 1, cells });
    }
    const used = headers.map(
      (_, i) => headerRow[i] !== null || rows.some((r) => (r.cells[i] ?? null) !== null),
    );
    const keep = used.map((u, i) => (u ? i : -1)).filter((i) => i >= 0);
    sheets.push({
      name,
      headers: keep.map((i) => headers[i] ?? ""),
      rows: rows.map((r) => ({ n: r.n, cells: keep.map((i) => r.cells[i] ?? null) })),
    });
  }
  if (sheets.length === 0) throw new Error("empty");
  counter += 1;
  return {
    id: `f${counter}`,
    fileName: file.name,
    size: file.size,
    fileType: isCsv ? "CSV" : "Excel",
    sheets,
    raw: file,
  };
}
