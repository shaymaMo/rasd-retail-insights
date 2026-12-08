import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import type { AssistantAnswer } from "../ai.server";
import { computeAnalytics, type Analytics } from "./analytics";
import { buildAiContext } from "./context";
import { autoMap, guessKind, missingRequired } from "./mapping";
import { runQuality, type QualityResult } from "./quality";
import { buildCandidates, type RecCandidate, type RecText } from "./recommendations";
import type { Kind, Mapping, ParsedFile, Sheet, Source } from "./types";

export type SheetKind = Kind | "ignore";
export type Mode = "separate" | "workbook";

export interface Workbook {
  file: ParsedFile;
  kinds: Record<string, SheetKind>;
}

export interface Approved {
  at: Date;
  analytics: Analytics;
  candidates: RecCandidate[];
  context: string;
}

export interface ChatMessage {
  id: number;
  question: string;
  status: "pending" | "done" | "error";
  answer: AssistantAnswer | null;
  /** Failure kind returned by the AI call: credits, busy or failed. */
  error?: string;
}

export interface RecsState {
  status: "idle" | "loading" | "ready";
  ai: boolean;
  texts: Record<string, RecText>;
}

interface State {
  mode: Mode;
  separate: Partial<Record<Kind, Source>>;
  workbook: Workbook | null;
  overrides: Record<string, Mapping>;
  mappingConfirmed: boolean;
  rechecked: Kind[];
  approved: Approved | null;
  recs: RecsState;
  chat: ChatMessage[];
}

const RESET = {
  mappingConfirmed: false,
  rechecked: [] as Kind[],
  approved: null,
  recs: { status: "idle", ai: false, texts: {} } as RecsState,
  chat: [] as ChatMessage[],
};

const INITIAL: State = { mode: "separate", separate: {}, workbook: null, overrides: {}, ...RESET };

function toSource(file: ParsedFile, sheet: Sheet, named: boolean): Source {
  return {
    id: `${file.id}:${sheet.name}`,
    fileName: file.fileName,
    size: file.size,
    fileType: file.fileType,
    sheetName: named ? sheet.name : null,
    headers: sheet.headers,
    rows: sheet.rows,
  };
}

function sourcesOf(s: State): Record<Kind, Source | null> {
  if (s.mode === "separate") return { sales: s.separate.sales ?? null, inventory: s.separate.inventory ?? null };
  const wb = s.workbook;
  const pick = (kind: Kind) => {
    const sheet = wb?.file.sheets.find((sh) => wb.kinds[sh.name] === kind);
    return wb && sheet ? toSource(wb.file, sheet, true) : null;
  };
  return { sales: pick("sales"), inventory: pick("inventory") };
}

function mappingOf(s: State, kind: Kind, src: Source | null): Mapping {
  if (!src) return [];
  return s.overrides[`${src.id}:${kind}`] ?? autoMap(kind, src.headers);
}

function initialKinds(file: ParsedFile): Record<string, SheetKind> {
  const kinds: Record<string, SheetKind> = {};
  const taken = new Set<Kind>();
  for (const sh of file.sheets) {
    const g = guessKind(sh.name, sh.headers);
    if (g && !taken.has(g)) {
      kinds[sh.name] = g;
      taken.add(g);
    }
  }
  for (const sh of file.sheets) {
    if (kinds[sh.name]) continue;
    const free = (["sales", "inventory"] as const).find((k) => !taken.has(k));
    kinds[sh.name] = free ?? "ignore";
    if (free) taken.add(free);
  }
  return kinds;
}

/** Carries a confirmed mapping over to a re-uploaded file when its columns still exist. */
function carryMapping(old: Source, oldMap: Mapping, next: Source): Mapping | null {
  const out: Mapping = next.headers.map(() => null);
  for (let i = 0; i < old.headers.length; i++) {
    const field = oldMap[i];
    if (!field) continue;
    const at = next.headers.indexOf(old.headers[i] ?? "");
    if (at < 0) return null;
    out[at] = field;
  }
  return out;
}

interface Store {
  mode: Mode;
  separate: Partial<Record<Kind, Source>>;
  workbook: Workbook | null;
  sources: Record<Kind, Source | null>;
  mapping: Record<Kind, Mapping>;
  missing: Record<Kind, string[]>;
  mappingConfirmed: boolean;
  quality: QualityResult | null;
  rechecked: Kind[];
  approved: Approved | null;
  recs: RecsState;
  chat: ChatMessage[];
  setMode: (m: Mode) => void;
  placeFile: (file: ParsedFile, kind: Kind) => void;
  setWorkbook: (file: ParsedFile) => void;
  swapKinds: () => void;
  cycleSheetKind: (name: string) => void;
  setField: (kind: Kind, col: number, field: string | null) => void;
  confirmMapping: () => void;
  reupload: (kind: Kind, file: ParsedFile) => "kept" | "remap" | "files";
  approve: () => boolean;
  setRecs: (r: RecsState) => void;
  setChat: (fn: (prev: ChatMessage[]) => ChatMessage[]) => void;
}

const Ctx = createContext<Store | null>(null);

export function RasdProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(INITIAL);
  const ref = useRef(state);
  ref.current = state;
  const commit = useCallback((next: State) => {
    ref.current = next;
    setState(next);
  }, []);

  const sources = useMemo(() => sourcesOf(state), [state.mode, state.separate, state.workbook]); // eslint-disable-line react-hooks/exhaustive-deps
  const mapping = useMemo(
    () => ({
      sales: mappingOf(state, "sales", sources.sales),
      inventory: mappingOf(state, "inventory", sources.inventory),
    }),
    [state.overrides, sources], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const missing = useMemo(() => missingRequired(mapping.sales, mapping.inventory), [mapping]);
  const quality = useMemo(() => {
    if (!sources.sales || !sources.inventory) return null;
    if (missing.sales.length || missing.inventory.length) return null;
    return runQuality(sources.sales, mapping.sales, sources.inventory, mapping.inventory);
  }, [sources, mapping, missing]);
  const qualityRef = useRef(quality);
  qualityRef.current = quality;

  const store = useMemo<Store>(
    () => ({
      mode: state.mode,
      separate: state.separate,
      workbook: state.workbook,
      sources,
      mapping,
      missing,
      mappingConfirmed: state.mappingConfirmed,
      quality,
      rechecked: state.rechecked,
      approved: state.approved,
      recs: state.recs,
      chat: state.chat,
      setMode: (mode) => {
        if (mode !== ref.current.mode) commit({ ...ref.current, ...RESET, mode });
      },
      placeFile: (file, kind) => {
        const sheet = file.sheets[0];
        if (!sheet) return;
        const s = ref.current;
        commit({ ...s, ...RESET, mode: "separate", separate: { ...s.separate, [kind]: toSource(file, sheet, false) } });
      },
      setWorkbook: (file) => {
        commit({ ...ref.current, ...RESET, mode: "workbook", workbook: { file, kinds: initialKinds(file) } });
      },
      swapKinds: () => {
        const s = ref.current;
        const next: Partial<Record<Kind, Source>> = {};
        if (s.separate.sales) next.inventory = s.separate.sales;
        if (s.separate.inventory) next.sales = s.separate.inventory;
        commit({ ...s, ...RESET, separate: next });
      },
      cycleSheetKind: (name) => {
        const s = ref.current;
        const wb = s.workbook;
        if (!wb) return;
        const current = wb.kinds[name] ?? "ignore";
        const order: SheetKind[] = wb.file.sheets.length > 2 ? ["sales", "inventory", "ignore"] : ["sales", "inventory"];
        const target = order[(order.indexOf(current) + 1) % order.length] ?? "sales";
        const kinds = { ...wb.kinds };
        if (target !== "ignore") {
          for (const [other, k] of Object.entries(kinds)) if (k === target) kinds[other] = current;
        }
        kinds[name] = target;
        commit({ ...s, ...RESET, workbook: { ...wb, kinds } });
      },
      setField: (kind, col, field) => {
        const s = ref.current;
        const src = sourcesOf(s)[kind];
        if (!src) return;
        const next = mappingOf(s, kind, src).map((f, i) => (i === col ? field : f === field ? null : f));
        commit({ ...s, ...RESET, overrides: { ...s.overrides, [`${src.id}:${kind}`]: next } });
      },
      confirmMapping: () => commit({ ...ref.current, mappingConfirmed: true }),
      reupload: (kind, file) => {
        const s = ref.current;
        const before = sourcesOf(s);
        let next: State;
        if (s.mode === "workbook" && s.workbook) {
          const kinds = s.workbook.kinds;
          const assigned = Object.entries(kinds).filter(([, k]) => k !== "ignore");
          const same = assigned.every(([n]) => file.sheets.some((sh) => sh.name === n));
          if (!same) {
            commit({ ...s, ...RESET, workbook: { file, kinds: initialKinds(file) } });
            return "files";
          }
          const kept: Record<string, SheetKind> = {};
          for (const sh of file.sheets) kept[sh.name] = kinds[sh.name] ?? "ignore";
          next = { ...s, ...RESET, workbook: { file, kinds: kept } };
        } else {
          const sheet = file.sheets[0];
          if (!sheet) return "files";
          next = { ...s, ...RESET, separate: { ...s.separate, [kind]: toSource(file, sheet, false) } };
        }
        const after = sourcesOf(next);
        const overrides = { ...next.overrides };
        let keptAll = true;
        for (const k of ["sales", "inventory"] as const) {
          const o = before[k];
          const n = after[k];
          if (!o || !n) {
            keptAll = false;
            continue;
          }
          if (o.id === n.id) continue;
          const carried = carryMapping(o, mappingOf(s, k, o), n);
          if (carried) overrides[`${n.id}:${k}`] = carried;
          else keptAll = false;
        }
        commit({ ...next, overrides, mappingConfirmed: keptAll, rechecked: keptAll ? [kind] : [] });
        return keptAll ? "kept" : "remap";
      },
      approve: () => {
        const q = qualityRef.current;
        if (!q || q.errors.length > 0 || q.sales.length === 0) return false;
        const analytics = computeAnalytics(q.sales, q.inventory, q.caps, q.names);
        const candidates = buildCandidates(analytics);
        const context = buildAiContext(analytics, q.warnings.map((w) => `${w.title}: ${w.impact}`), candidates);
        commit({ ...ref.current, approved: { at: new Date(), analytics, candidates, context }, recs: RESET.recs, chat: [] });
        return true;
      },
      setRecs: (recs) => commit({ ...ref.current, recs }),
      setChat: (fn) => commit({ ...ref.current, chat: fn(ref.current.chat) }),
    }),
    [state, sources, mapping, missing, quality, commit],
  );

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function useRasd(): Store {
  const v = useContext(Ctx);
  if (!v) throw new Error("RasdProvider is missing");
  return v;
}
