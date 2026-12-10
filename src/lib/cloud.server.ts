import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Json } from "@/integrations/supabase/types";
import type { InvTuple, ProductTuple, SalesTuple, SavedState, UsedAs } from "./rasd/cloud-rows";

// There is no sign-in: the browser holds a private random key, and every call here is
// scoped to the store whose key hash matches. The tables are closed to everyone else.
const BUCKET = "import-files";
const PAGE = 1000;
const LOAD_PAGES = 5;

type Res<T> = { data: T | null; error: { message: string } | null };

function must<T>(res: Res<T>, what: string): T {
  if (res.error || res.data === null) {
    console.error(`[cloud] ${what}: ${res.error?.message ?? "no data"}`);
    throw new Error("cloud_failed");
  }
  return res.data;
}

function done(res: { error: { message: string } | null }, what: string): void {
  if (res.error) {
    console.error(`[cloud] ${what}: ${res.error.message}`);
    throw new Error("cloud_failed");
  }
}

async function hashKey(key: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function findStore(key: string, create: boolean): Promise<string | null> {
  const key_hash = await hashKey(key);
  const found = await supabaseAdmin.from("stores").select("id").eq("key_hash", key_hash).maybeSingle();
  done(found, "find store");
  if (found.data) return found.data.id;
  if (!create) return null;
  const made = await supabaseAdmin.from("stores").upsert({ key_hash }, { onConflict: "key_hash" }).select("id").single();
  return must(made, "create store").id;
}

async function ownedImport(key: string, importId: string) {
  const storeId = await findStore(key, false);
  if (!storeId) throw new Error("cloud_not_found");
  const res = await supabaseAdmin
    .from("data_imports")
    .select("id, store_id, status, sales_rows, inventory_rows")
    .eq("id", importId)
    .eq("store_id", storeId)
    .maybeSingle();
  done(res, "find import");
  if (!res.data) throw new Error("cloud_not_found");
  return res.data;
}

function extOf(fileName: string): string {
  const lower = fileName.toLowerCase();
  return lower.endsWith(".csv") ? "csv" : lower.endsWith(".xls") ? "xls" : "xlsx";
}

export async function beginImport(input: { key: string; mode: "separate" | "workbook"; from: string | null; keep: UsedAs[] }) {
  const storeId = await findStore(input.key, true);
  if (!storeId) throw new Error("cloud_failed");
  const made = await supabaseAdmin
    .from("data_imports")
    .insert({ store_id: storeId, mode: input.mode })
    .select("id")
    .single();
  const importId = must(made, "create import").id;
  const kept: UsedAs[] = [];
  if (input.from && input.keep.length > 0) {
    // Files still in use move to the new import as their own copies, so each import keeps its originals.
    const old = await supabaseAdmin
      .from("import_files")
      .select("file_name, file_type, size_bytes, storage_path, used_as")
      .eq("import_id", input.from)
      .eq("store_id", storeId)
      .eq("stored", true)
      .in("used_as", input.keep);
    for (const f of must(old, "list files")) {
      const path = `${storeId}/${importId}/${crypto.randomUUID()}.${extOf(f.file_name)}`;
      const copy = await supabaseAdmin.storage.from(BUCKET).copy(f.storage_path, path);
      if (copy.error) {
        console.error(`[cloud] copy file: ${copy.error.message}`);
        continue;
      }
      done(
        await supabaseAdmin.from("import_files").insert({
          store_id: storeId,
          import_id: importId,
          file_name: f.file_name,
          file_type: f.file_type,
          size_bytes: f.size_bytes,
          storage_path: path,
          stored: true,
          used_as: f.used_as,
        }),
        "copy file record",
      );
      if (f.used_as) kept.push(f.used_as as UsedAs);
    }
  }
  return { importId, kept };
}

export async function registerFile(input: {
  key: string;
  importId: string;
  usedAs: UsedAs;
  fileName: string;
  fileType: "CSV" | "Excel";
  size: number;
}) {
  const imp = await ownedImport(input.key, input.importId);
  if (imp.status === "approved") throw new Error("cloud_locked");
  const old = await supabaseAdmin
    .from("import_files")
    .select("id, storage_path")
    .eq("import_id", imp.id)
    .eq("used_as", input.usedAs);
  const stale = must(old, "list replaced files");
  if (stale.length > 0) {
    await supabaseAdmin.storage.from(BUCKET).remove(stale.map((f) => f.storage_path));
    done(await supabaseAdmin.from("import_files").delete().in("id", stale.map((f) => f.id)), "remove replaced files");
  }
  const path = `${imp.store_id}/${imp.id}/${crypto.randomUUID()}.${extOf(input.fileName)}`;
  const row = await supabaseAdmin
    .from("import_files")
    .insert({
      store_id: imp.store_id,
      import_id: imp.id,
      file_name: input.fileName,
      file_type: input.fileType,
      size_bytes: input.size,
      storage_path: path,
      used_as: input.usedAs,
    })
    .select("id")
    .single();
  const fileId = must(row, "record file").id;
  const signed = await supabaseAdmin.storage.from(BUCKET).createSignedUploadUrl(path);
  if (signed.error || !signed.data) {
    console.error(`[cloud] sign upload: ${signed.error?.message ?? "no data"}`);
    throw new Error("cloud_failed");
  }
  return { fileId, path, token: signed.data.token };
}

export async function confirmFile(input: { key: string; fileId: string }) {
  const storeId = await findStore(input.key, false);
  if (!storeId) throw new Error("cloud_not_found");
  const row = await supabaseAdmin
    .from("import_files")
    .select("id, storage_path")
    .eq("id", input.fileId)
    .eq("store_id", storeId)
    .maybeSingle();
  done(row, "find file");
  if (!row.data) throw new Error("cloud_not_found");
  const at = row.data.storage_path.lastIndexOf("/");
  const name = row.data.storage_path.slice(at + 1);
  const list = await supabaseAdmin.storage.from(BUCKET).list(row.data.storage_path.slice(0, at), { search: name });
  const stored = !list.error && (list.data ?? []).some((o) => o.name === name);
  if (!stored) throw new Error("cloud_upload_missing");
  done(await supabaseAdmin.from("import_files").update({ stored: true }).eq("id", row.data.id), "confirm file");
  return { stored };
}

export async function saveState(input: { key: string; importId: string; state: SavedState }) {
  const imp = await ownedImport(input.key, input.importId);
  if (imp.status === "approved") throw new Error("cloud_locked");
  done(
    await supabaseAdmin
      .from("data_imports")
      .update({
        mode: input.state.mode,
        state: input.state as unknown as NonNullable<Json>,
        status: "draft",
        updated_at: new Date().toISOString(),
      })
      .eq("id", imp.id),
    "save state",
  );
  return { saved: true };
}

export interface IssueInput {
  level: "error" | "warning" | "note";
  dataset: "sales" | "inventory" | null;
  code: string | null;
  title: string;
  location: string | null;
  impact: string | null;
  fix: string | null;
}

export async function beginApproval(input: {
  key: string;
  importId: string;
  caps: Record<string, boolean>;
  status: unknown;
  salesRows: number;
  inventoryRows: number;
  issues: IssueInput[];
  products: ProductTuple[];
}) {
  const imp = await ownedImport(input.key, input.importId);
  if (imp.status === "approved") throw new Error("cloud_locked");
  done(
    await supabaseAdmin
      .from("data_imports")
      .update({
        status: "saving",
        capabilities: input.caps as Json,
        quality_status: input.status as Json,
        sales_rows: input.salesRows,
        inventory_rows: input.inventoryRows,
        products_count: input.products.length,
        approved_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", imp.id),
    "start saving",
  );
  // A retried save starts clean; deleting products also removes their sales and inventory rows.
  done(await supabaseAdmin.from("products").delete().eq("import_id", imp.id), "clear products");
  done(await supabaseAdmin.from("quality_issues").delete().eq("import_id", imp.id), "clear issues");
  if (input.issues.length > 0) {
    done(
      await supabaseAdmin.from("quality_issues").insert(
        input.issues.map((i, position) => ({
          store_id: imp.store_id,
          import_id: imp.id,
          position,
          level: i.level,
          dataset: i.dataset,
          issue_code: i.code,
          title: i.title,
          location: i.location,
          impact: i.impact,
          fix: i.fix,
        })),
      ),
      "save issues",
    );
  }
  for (let at = 0; at < input.products.length; at += PAGE) {
    done(
      await supabaseAdmin.from("products").insert(
        input.products.slice(at, at + PAGE).map((p, i) => ({
          store_id: imp.store_id,
          import_id: imp.id,
          position: at + i,
          product_key: p[0],
          sku: p[1],
          name: p[2],
          display_name: p[3],
        })),
      ),
      "save products",
    );
  }
  return { products: input.products.length };
}

async function productIds(importId: string): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  for (let at = 0; ; at += PAGE) {
    const res = await supabaseAdmin
      .from("products")
      .select("id, product_key")
      .eq("import_id", importId)
      .order("position")
      .range(at, at + PAGE - 1);
    const rows = must(res, "list products");
    for (const r of rows) map.set(r.product_key, r.id);
    if (rows.length < PAGE) return map;
  }
}

export async function saveRows(
  input: { key: string; importId: string; offset: number } & (
    | { kind: "sales"; rows: SalesTuple[] }
    | { kind: "inventory"; rows: InvTuple[] }
  ),
) {
  const imp = await ownedImport(input.key, input.importId);
  if (imp.status !== "saving") throw new Error("cloud_locked");
  const ids = await productIds(imp.id);
  const idOf = (key: string) => {
    const id = ids.get(key);
    if (!id) throw new Error("cloud_unknown_product");
    return id;
  };
  const base = { store_id: imp.store_id, import_id: imp.id };
  if (input.kind === "sales") {
    done(
      await supabaseAdmin.from("sales_records").insert(
        input.rows.map((t, i) => ({
          ...base,
          product_id: idOf(t[1]),
          position: input.offset + i,
          source_row: t[0],
          sku: t[2],
          product_name: t[3],
          quantity: t[4],
          unit_price: t[5],
          unit_cost: t[6],
          line_total: t[7],
          sale_date: t[8],
          invoice_id: t[9],
        })),
      ),
      "save sales",
    );
  } else {
    done(
      await supabaseAdmin.from("inventory_records").insert(
        input.rows.map((t, i) => ({
          ...base,
          product_id: idOf(t[1]),
          position: input.offset + i,
          source_row: t[0],
          sku: t[2],
          product_name: t[3],
          stock_quantity: t[4],
          unit_cost: t[5],
          reorder_level: t[6],
        })),
      ),
      "save inventory",
    );
  }
  return { saved: input.rows.length };
}

async function countRows(table: "sales_records" | "inventory_records", importId: string): Promise<number> {
  const res = await supabaseAdmin.from(table).select("id", { count: "exact", head: true }).eq("import_id", importId);
  done(res, `count ${table}`);
  return res.count ?? 0;
}

export async function finishApproval(input: { key: string; importId: string }) {
  const imp = await ownedImport(input.key, input.importId);
  if (imp.status !== "saving") throw new Error("cloud_locked");
  const [sales, inventory] = await Promise.all([countRows("sales_records", imp.id), countRows("inventory_records", imp.id)]);
  // The import only counts as approved when every row the browser approved is stored.
  if (sales !== imp.sales_rows || inventory !== imp.inventory_rows) {
    console.error(`[cloud] incomplete save: sales ${sales}/${imp.sales_rows}, inventory ${inventory}/${imp.inventory_rows}`);
    throw new Error("cloud_incomplete");
  }
  const approvedAt = new Date().toISOString();
  done(
    await supabaseAdmin
      .from("data_imports")
      .update({ status: "approved", approved_at: approvedAt, updated_at: approvedAt })
      .eq("id", imp.id),
    "approve import",
  );
  return { approvedAt };
}

export async function loadLatest(input: { key: string }) {
  const storeId = await findStore(input.key, false);
  if (!storeId) return null;
  const res = await supabaseAdmin
    .from("data_imports")
    .select("id, status, mode, state, capabilities, approved_at, sales_rows, inventory_rows")
    .eq("store_id", storeId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  done(res, "latest import");
  const imp = res.data;
  if (!imp) return null;

  const fileRows = must(
    await supabaseAdmin
      .from("import_files")
      .select("file_name, storage_path, used_as")
      .eq("import_id", imp.id)
      .eq("stored", true),
    "list files",
  );
  const files: { usedAs: UsedAs; fileName: string; url: string }[] = [];
  for (const f of fileRows) {
    const signed = await supabaseAdmin.storage.from(BUCKET).createSignedUrl(f.storage_path, 600);
    if (signed.error || !signed.data || !f.used_as) continue;
    // Only the path and token go back: the browser adds its own address for the backend.
    const u = new URL(signed.data.signedUrl);
    files.push({ usedAs: f.used_as as UsedAs, fileName: f.file_name, url: u.pathname + u.search });
  }

  const approved = imp.status === "approved";
  const products: ProductTuple[] = [];
  let warnings: string[] = [];
  if (approved) {
    for (let at = 0; ; at += PAGE) {
      const rows = must(
        await supabaseAdmin
          .from("products")
          .select("product_key, sku, name, display_name")
          .eq("import_id", imp.id)
          .order("position")
          .range(at, at + PAGE - 1),
        "load products",
      );
      for (const p of rows) products.push([p.product_key, p.sku, p.name, p.display_name ?? p.name ?? p.product_key]);
      if (rows.length < PAGE) break;
    }
    const issues = must(
      await supabaseAdmin
        .from("quality_issues")
        .select("title, impact")
        .eq("import_id", imp.id)
        .eq("level", "warning")
        .order("position"),
      "load issues",
    );
    warnings = issues.map((w) => `${w.title}: ${w.impact ?? ""}`);
  }
  return {
    importId: imp.id,
    approved,
    approvedAt: imp.approved_at,
    state: imp.state as unknown as SavedState | Record<string, never>,
    caps: imp.capabilities as Record<string, boolean> | null,
    salesRows: imp.sales_rows ?? 0,
    inventoryRows: imp.inventory_rows ?? 0,
    files,
    products,
    warnings,
  };
}

export async function loadRows(input: { key: string; importId: string; kind: "sales" | "inventory"; offset: number }) {
  const imp = await ownedImport(input.key, input.importId);
  if (imp.status !== "approved") throw new Error("cloud_not_found");
  const keys = new Map<string, string>();
  for (const [key, id] of await productIds(imp.id)) keys.set(id, key);
  const keyOf = (id: string) => {
    const key = keys.get(id);
    if (key === undefined) throw new Error("cloud_unknown_product");
    return key;
  };
  const starts = Array.from({ length: LOAD_PAGES }, (_, i) => input.offset + i * PAGE);
  if (input.kind === "sales") {
    const pages = await Promise.all(
      starts.map((at) =>
        supabaseAdmin
          .from("sales_records")
          .select("source_row, product_id, sku, product_name, quantity, unit_price, unit_cost, line_total, sale_date, invoice_id")
          .eq("import_id", imp.id)
          .order("position")
          .range(at, at + PAGE - 1),
      ),
    );
    const rows: SalesTuple[] = pages
      .flatMap((p) => must(p, "load sales"))
      .map((r) => [r.source_row, keyOf(r.product_id), r.sku, r.product_name, r.quantity, r.unit_price, r.unit_cost, r.line_total, r.sale_date, r.invoice_id]);
    return { kind: "sales" as const, rows, inv: [] as InvTuple[] };
  }
  const pages = await Promise.all(
    starts.map((at) =>
      supabaseAdmin
        .from("inventory_records")
        .select("source_row, product_id, sku, product_name, stock_quantity, unit_cost, reorder_level")
        .eq("import_id", imp.id)
        .order("position")
        .range(at, at + PAGE - 1),
    ),
  );
  const inv: InvTuple[] = pages
    .flatMap((p) => must(p, "load inventory"))
    .map((r) => [r.source_row, keyOf(r.product_id), r.sku, r.product_name, r.stock_quantity, r.unit_cost, r.reorder_level]);
  return { kind: "inventory" as const, rows: [] as SalesTuple[], inv };
}
