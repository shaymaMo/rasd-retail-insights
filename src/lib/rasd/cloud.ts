import { supabase } from "@/integrations/supabase/client";
import {
  cloudBeginApproval,
  cloudBeginImport,
  cloudConfirmFile,
  cloudFinishApproval,
  cloudLoadLatest,
  cloudLoadRows,
  cloudRegisterFile,
  cloudSaveRows,
  cloudSaveState,
} from "../cloud.functions";
import {
  namesOf,
  packInv,
  packProducts,
  packSale,
  unpackInv,
  unpackSale,
  type SavedState,
  type UsedAs,
} from "./cloud-rows";
import { parseFile } from "./parse";
import type { Capabilities, InvRow, QualityResult, SalesRow } from "./quality";
import type { ParsedFile } from "./types";

// Saves the import journey to Lovable Cloud and reopens it in this browser only:
// the private key below never leaves this browser except to identify its own store.
const KEY_NAME = "rasd.store-key";
const BUCKET = "import-files";
const CHUNK = 4000;
const LOAD_STEP = 5000;
const MIME = {
  csv: "text/csv",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
} as const;

export type CloudStatus = "idle" | "saving" | "saved" | "error";

export interface Restored {
  state: SavedState | null;
  files: Partial<Record<UsedAs, ParsedFile>>;
  approved: {
    at: Date;
    sales: SalesRow[];
    inventory: InvRow[];
    caps: Capabilities;
    names: Map<string, string>;
    warnings: string[];
  } | null;
}

let importId: string | null = null;
let importApproved = false;
let files = new Set<UsedAs>();
let lastState: string | null = null;
let pendingState: string | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let chain: Promise<void> = Promise.resolve();
let running = 0;
let failed = false;
let status: CloudStatus = "idle";
const listeners = new Set<() => void>();

function setStatus(next: CloudStatus) {
  if (next === status) return;
  status = next;
  for (const l of listeners) l();
}

export function subscribeCloud(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}
export const cloudStatus = (): CloudStatus => status;

function storeKey(create: boolean): string | null {
  try {
    const have = localStorage.getItem(KEY_NAME);
    if (have && /^[0-9a-f]{64}$/.test(have)) return have;
    if (!create) return null;
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    const made = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    localStorage.setItem(KEY_NAME, made);
    return made;
  } catch {
    return null;
  }
}

/** Runs cloud work one step at a time, in the order the user acted. */
function enqueue(job: (key: string) => Promise<void>) {
  running += 1;
  failed = false;
  setStatus("saving");
  chain = chain
    .then(async () => {
      const key = storeKey(true);
      if (!key) throw new Error("no browser storage");
      await job(key);
    })
    .catch((e: unknown) => {
      failed = true;
      console.error("[rasd cloud]", e);
    })
    .finally(() => {
      running -= 1;
      if (running === 0) setStatus(failed ? "error" : "saved");
    });
}

/** An approved import is never edited: the next change opens a new one that keeps the files still in use. */
async function ensureDraft(key: string, mode: SavedState["mode"], replacing?: UsedAs): Promise<string> {
  if (importId && !importApproved) return importId;
  const keep = [...files].filter((f) => f !== replacing);
  const made = await cloudBeginImport({ data: { key, mode, from: importId, keep } });
  importId = made.importId;
  importApproved = false;
  files = new Set(made.kept);
  lastState = null;
  return made.importId;
}

async function pushState(key: string, json: string) {
  if (json === lastState) return;
  const state = JSON.parse(json) as SavedState;
  const id = await ensureDraft(key, state.mode);
  await cloudSaveState({ data: { key, importId: id, state } });
  lastState = json;
}

export function cloudFileAdded(usedAs: UsedAs, file: ParsedFile) {
  const raw = file.raw;
  if (!raw) return;
  enqueue(async (key) => {
    const id = await ensureDraft(key, usedAs === "workbook" ? "workbook" : "separate", usedAs);
    const reg = await cloudRegisterFile({
      data: { key, importId: id, usedAs, fileName: file.fileName, fileType: file.fileType, size: file.size },
    });
    const ext = (reg.path.split(".").pop() ?? "xlsx") as keyof typeof MIME;
    const up = await supabase.storage
      .from(BUCKET)
      .uploadToSignedUrl(reg.path, reg.token, raw, { contentType: MIME[ext] ?? MIME.xlsx });
    if (up.error) throw up.error;
    await cloudConfirmFile({ data: { key, fileId: reg.fileId } });
    files.add(usedAs);
  });
}

export function cloudStateChanged(json: string) {
  pendingState = json;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    const next = pendingState;
    pendingState = null;
    // Nothing is saved before the first file exists.
    if (!next || (!importId && files.size === 0 && running === 0)) return;
    enqueue(async (key) => {
      if (!importId) return;
      await pushState(key, next);
    });
  }, 500);
}

export function cloudApproved(q: QualityResult, json: string) {
  if (timer) clearTimeout(timer);
  timer = null;
  pendingState = null;
  enqueue(async (key) => {
    const state = JSON.parse(json) as SavedState;
    const id = await ensureDraft(key, state.mode);
    await pushState(key, json);
    const issues = [
      ...[...q.errors, ...q.warnings].map((i) => ({
        level: i.level,
        dataset: i.dataset,
        code: i.id,
        title: i.title,
        location: i.where,
        impact: i.impact,
        fix: i.fix,
      })),
      ...q.notes.map((n) => ({
        level: "note" as const,
        dataset: null,
        code: null,
        title: n,
        location: null,
        impact: null,
        fix: null,
      })),
    ];
    await cloudBeginApproval({
      data: {
        key,
        importId: id,
        caps: { ...q.caps },
        status: q.status,
        salesRows: q.sales.length,
        inventoryRows: q.inventory.length,
        issues,
        products: packProducts(q),
      },
    });
    for (let at = 0; at < q.sales.length; at += CHUNK) {
      const rows = q.sales.slice(at, at + CHUNK).map(packSale);
      await cloudSaveRows({ data: { key, importId: id, kind: "sales", offset: at, rows } });
    }
    for (let at = 0; at < q.inventory.length; at += CHUNK) {
      const rows = q.inventory.slice(at, at + CHUNK).map(packInv);
      await cloudSaveRows({ data: { key, importId: id, kind: "inventory", offset: at, rows } });
    }
    await cloudFinishApproval({ data: { key, importId: id } });
    importApproved = true;
  });
}

async function fetchFile(url: string, fileName: string): Promise<ParsedFile | null> {
  try {
    const base = String(import.meta.env["VITE_SUPABASE_URL"] ?? "").replace(/\/+$/, "");
    const res = await fetch(base + url);
    if (!res.ok) return null;
    return await parseFile(new File([await res.blob()], fileName));
  } catch (e) {
    console.error("[rasd cloud] file restore", e);
    return null;
  }
}

/** Reads this browser's latest import back from the cloud; null when there is none. */
export async function cloudRestore(): Promise<Restored | null> {
  const key = storeKey(false);
  if (!key) return null;
  const latest = await cloudLoadLatest({ data: { key } });
  if (!latest) return null;
  importId = latest.importId;
  importApproved = latest.approved;
  files = new Set(latest.files.map((f) => f.usedAs));
  const state = "mode" in latest.state ? (latest.state as SavedState) : null;
  lastState = null;

  const parsed: Partial<Record<UsedAs, ParsedFile>> = {};
  await Promise.all(
    latest.files.map(async (f) => {
      const file = await fetchFile(f.url, f.fileName);
      if (file) parsed[f.usedAs] = file;
    }),
  );

  let approved: Restored["approved"] = null;
  if (latest.approved && latest.caps && latest.approvedAt) {
    const sales: SalesRow[] = [];
    for (let at = 0; at < latest.salesRows; at += LOAD_STEP) {
      const page = await cloudLoadRows({ data: { key, importId: latest.importId, kind: "sales", offset: at } });
      for (const t of page.rows) sales.push(unpackSale(t));
    }
    const inventory: InvRow[] = [];
    for (let at = 0; at < latest.inventoryRows; at += LOAD_STEP) {
      const page = await cloudLoadRows({ data: { key, importId: latest.importId, kind: "inventory", offset: at } });
      for (const t of page.inv) inventory.push(unpackInv(t));
    }
    if (sales.length !== latest.salesRows || inventory.length !== latest.inventoryRows) {
      throw new Error("restored rows are incomplete");
    }
    approved = {
      at: new Date(latest.approvedAt),
      sales,
      inventory,
      caps: latest.caps as unknown as Capabilities,
      names: namesOf(latest.products),
      warnings: latest.warnings,
    };
  }
  return { state, files: parsed, approved };
}

/** Marks the restored state as already saved, so reopening does not count as a change. */
export function cloudMarkSaved(json: string) {
  lastState = json;
}
