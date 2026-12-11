import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useRef, useState, type DragEvent } from "react";
import { AppShell } from "@/components/rasd/AppShell";
import { Actions, Btn, Card, EdgeCard, Muted, StateBox, StepBar, btnClass } from "@/components/rasd/ui";
import { fileSize } from "@/lib/rasd/format";
import { guessKind } from "@/lib/rasd/mapping";
import { parseFile } from "@/lib/rasd/parse";
import { useRasd, type SheetKind } from "@/lib/rasd/store";
import type { Kind, Source } from "@/lib/rasd/types";
import { cn } from "@/lib/utils";

const TITLE = "رفع الملفات — رَصْد";
const DESC = "ارفع ملفات المبيعات والمخزون بصيغة Excel أو CSV لبدء توحيد بيانات متجرك وتحليلها في رَصْد.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESC },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESC },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: UploadPage,
});

type Slot = Kind | "drop";

const ERRORS: Record<string, string> = {
  unsupported: "نوع الملف غير مدعوم. اختر Excel (.xlsx) أو CSV.",
  empty: "الملف لا يحتوي على بيانات.",
  sheets: "يحتاج هذا الوضع مصنف Excel بورقتين على الأقل.",
};

const TYPE_LABEL = { CSV: "CSV", Excel: "Excel (.xlsx)" } as const;
const SHEET_KIND: Record<SheetKind, string> = { sales: "مبيعات", inventory: "مخزون", ignore: "غير مستخدمة" };

function UploadPage() {
  const store = useRasd();
  const navigate = useNavigate();
  const [busy, setBusy] = useState<Slot | null>(null);
  const [errors, setErrors] = useState<Partial<Record<Slot, string>>>({});
  const [over, setOver] = useState(false);
  const inputs = useRef<Partial<Record<Slot, HTMLInputElement | null>>>({});
  const workbookMode = store.mode === "workbook";
  const ready = Boolean(store.sources.sales && store.sources.inventory);

  async function handle(files: File[], target?: Kind) {
    const slot: Slot = target ?? "drop";
    setErrors((e) => {
      const next = { ...e };
      delete next[slot];
      return next;
    });
    setBusy(slot);
    const taken = new Set<Kind>();
    try {
      for (const file of files.slice(0, 2)) {
        const parsed = await parseFile(file);
        if (workbookMode) {
          if (parsed.fileType !== "Excel" || parsed.sheets.length < 2) throw new Error("sheets");
          store.setWorkbook(parsed);
          return;
        }
        if (parsed.sheets.length >= 2) {
          store.setWorkbook(parsed);
          return;
        }
        const sheet = parsed.sheets[0];
        if (!sheet) throw new Error("empty");
        let kind: Kind =
          target ??
          guessKind(file.name, sheet.headers) ??
          (store.separate.sales || taken.has("sales") ? "inventory" : "sales");
        if (!target && taken.has(kind)) kind = kind === "sales" ? "inventory" : "sales";
        taken.add(kind);
        store.placeFile(parsed, kind);
      }
    } catch (e) {
      const code = e instanceof Error ? e.message : "";
      setErrors((prev) => ({ ...prev, [slot]: ERRORS[code] ?? "لم يكتمل رفع الملف. أعد المحاولة." }));
    } finally {
      setBusy(null);
    }
  }

  const picker = (slot: Slot, accept: string, multiple = false) => (
    <input
      ref={(el) => {
        inputs.current[slot] = el;
      }}
      type="file"
      accept={accept}
      multiple={multiple}
      className="sr-only"
      tabIndex={-1}
      aria-label={slot === "sales" ? "ملف المبيعات" : slot === "inventory" ? "ملف المخزون" : "اختيار الملفات"}
      data-testid={`file-${slot}`}
      onChange={(e) => {
        const files = Array.from(e.target.files ?? []);
        e.target.value = "";
        if (files.length) void handle(files, slot === "drop" ? undefined : slot);
      }}
    />
  );
  const open = (slot: Slot) => inputs.current[slot]?.click();

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setOver(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length) void handle(files);
  }

  return (
    <AppShell title="رفع الملفات" subtitle="ملفات المبيعات والمخزون بصيغة Excel أو CSV" crumb="البيانات / الخطوة ١ من ٤" active="data">
      <StepBar current={1} reached={ready ? (store.mappingConfirmed ? 3 : 2) : 1} />

      <div className="grid gap-3 sm:grid-cols-2 lg:max-w-[660px]">
        {(
          [
            ["workbook", "ملف Excel واحد بورقتين"],
            ["separate", "ملفان منفصلان"],
          ] as const
        ).map(([mode, label]) => (
          <button
            key={mode}
            type="button"
            aria-pressed={store.mode === mode}
            onClick={() => store.setMode(mode)}
            className={cn(
              "min-h-12 rounded-xl border px-4 text-[15px] font-bold transition-colors",
              store.mode === mode ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:bg-sage-soft",
            )}
          >
            {label}
            {store.mode === mode ? " • محدد" : ""}
          </button>
        ))}
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
        className={cn(
          "grid gap-4 rounded-2xl border border-dashed border-border-strong bg-card p-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start",
          over && "bg-sage-soft",
        )}
      >
        <div className="min-w-0">
          <h2 className="text-lg font-bold">اسحب الملفات هنا</h2>
          <Muted className="mt-2">
            {workbookMode
              ? "مصنف Excel (.xlsx) بورقتين. CSV لا يحتوي على أوراق متعددة."
              : "Excel (.xlsx) أو CSV • ملف Excel واحد بورقتين، أو ملفان منفصلان."}
          </Muted>
          {busy === "drop" ? <Muted className="mt-1 font-bold text-foreground">جارٍ الرفع…</Muted> : null}
          {errors.drop ? (
            <p role="alert" className="mt-1 text-sm font-bold">
              تعذّر الرفع • {errors.drop}
            </p>
          ) : null}
        </div>
        {picker("drop", workbookMode ? ".xlsx,.xls" : ".csv,.xlsx,.xls", !workbookMode)}
        <Btn variant="outline" className="sm:w-[200px]" onClick={() => open("drop")}>
          {workbookMode ? "اختيار ملف Excel" : "اختيار الملفات"}
        </Btn>
      </div>

      {workbookMode ? (
        <Card>
          <h2 className="text-xl font-bold">ملف Excel واحد • أوراق المصنف</h2>
          <Muted className="mt-2">
            {store.workbook ? "تعرّفت رَصْد على الأوراق؛ راجع نوع البيانات لكل منها." : "اختر مصنفًا يحتوي ورقة للمبيعات وورقة للمخزون."}
          </Muted>
          {store.workbook ? (
            <>
              <FileBox
                name={store.workbook.file.fileName}
                meta={`${TYPE_LABEL.Excel} • الحجم: ${fileSize(store.workbook.file.size)}`}
                onReplace={() => open("drop")}
              />
              <h3 className="mt-5 font-bold">أوراق المصنف وأنواع بياناتها</h3>
              <ul className="mt-3 space-y-3">
                {store.workbook.file.sheets.map((sh) => (
                  <li
                    key={sh.name}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-border p-3 sm:grid-cols-2"
                  >
                    <p className="truncate font-bold">الورقة: {sh.name}</p>
                    <button
                      type="button"
                      onClick={() => store.cycleSheetKind(sh.name)}
                      className="min-h-10 rounded-lg border border-border px-3 text-start text-sm font-bold hover:bg-sage-soft"
                    >
                      {SHEET_KIND[store.workbook?.kinds[sh.name] ?? "ignore"]} · تغيير
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <div className="mt-4">
              <EmptyBox busy={busy === "drop"} error={errors.drop} onPick={() => open("drop")} />
            </div>
          )}
        </Card>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {(
            [
              ["sales", "ملف المبيعات", "حدّد بيانات المبيعات التي تريد تحليلها.", "مبيعات"],
              ["inventory", "ملف المخزون", "حدّد بيانات المخزون الحالي؛ لا تغيّر أسماء الأعمدة.", "مخزون"],
            ] as const
          ).map(([kind, title, desc, label]) => {
            const src: Source | undefined = store.separate[kind];
            return (
              <Card key={kind}>
                <h2 className="text-xl font-bold">{title}</h2>
                <Muted className="mt-2">{desc}</Muted>
                {picker(kind, ".csv,.xlsx,.xls")}
                {src && busy !== kind && !errors[kind] ? (
                  <FileBox
                    name={src.fileName}
                    meta={`الحجم: ${fileSize(src.size)} • ${TYPE_LABEL[src.fileType]}`}
                    onReplace={() => open(kind)}
                  />
                ) : (
                  <div className="mt-4">
                    <EmptyBox busy={busy === kind} error={errors[kind]} onPick={() => open(kind)} />
                  </div>
                )}
                <h3 className="mt-5 font-bold">نوع البيانات في هذا الملف</h3>
                <div className="mt-3 grid grid-cols-2 items-center rounded-xl border border-border px-3 py-3 text-sm">
                  <span className="text-muted-foreground">{label}</span>
                  {src ? (
                    <button type="button" onClick={store.swapKinds} className="justify-self-start font-bold hover:underline">
                      تغيير
                    </button>
                  ) : null}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <EdgeCard>
        <h2 className="font-bold">لا يلزم تجهيز أسماء الأعمدة يدويًا</h2>
        <Muted className="mt-2">تقترح رَصْد مطابقة الأسماء والمرادفات العربية والإنجليزية، ثم تراجعها وتؤكدها بنفسك.</Muted>
        <Muted>نطابق المنتجات بالمعرّفات مثل SKU أو Barcode، ولا ندمجها لمجرد تشابه أسمائها.</Muted>
      </EdgeCard>

      <Actions
        main={
          <Btn disabled={!ready} onClick={() => void navigate({ to: "/mapping" })}>
            متابعة إلى مطابقة الحقول
          </Btn>
        }
        note={
          ready
            ? workbookMode
              ? "حددت المبيعات والمخزون في الورقتين. تابع إلى المطابقة."
              : "حددت المبيعات والمخزون. الخطوة التالية: مراجعة مطابقة الحقول."
            : "حدّد بيانات المبيعات والمخزون معًا للمتابعة."
        }
      />
    </AppShell>
  );
}

function FileBox({ name, meta, onReplace }: { name: string; meta: string; onReplace: () => void }) {
  return (
    <div className="mt-4 rounded-2xl border border-border bg-secondary p-5">
      <p dir="auto" className="truncate text-start text-lg font-bold">
        {name}
      </p>
      <Muted className="mt-2">{meta}</Muted>
      <p className="mt-2 rounded-lg bg-accent px-3 py-2.5 text-sm font-bold text-accent-foreground">
        اكتمل الرفع • جاهز لمطابقة الحقول
      </p>
      <button type="button" onClick={onReplace} className={btnClass("outline", "mt-2 w-full sm:w-[210px]")}>
        استبدال الملف
      </button>
    </div>
  );
}

function EmptyBox({ busy, error, onPick }: { busy: boolean; error: string | undefined; onPick: () => void }) {
  if (busy)
    return (
      <StateBox title="جارٍ الرفع…">
        <p>جارٍ رفع الملف المحدّد. ستتاح مطابقة الحقول بعد اكتمال الرفع وتحديد المبيعات والمخزون.</p>
      </StateBox>
    );
  if (error)
    return (
      <div role="alert">
        <StateBox title="تعذّر الرفع">
          <p>{error}</p>
          <button type="button" onClick={onPick} className={btnClass("outline")}>
            إعادة المحاولة
          </button>
        </StateBox>
      </div>
    );
  return (
    <StateBox title="لم يُختر ملف">
      <p>اسحب الملف هنا أو اختره من جهازك. Excel (.xlsx) أو CSV</p>
      <button type="button" onClick={onPick} className={btnClass("outline")}>
        اختيار ملف
      </button>
    </StateBox>
  );
}
