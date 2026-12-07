import { Link, Navigate, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { AppShell } from "@/components/rasd/AppShell";
import { Actions, Btn, Card, EdgeCard, Muted, StepBar, btnClass } from "@/components/rasd/ui";
import { errorsCount, num, rowsCount, warningsCount } from "@/lib/rasd/format";
import { parseFile } from "@/lib/rasd/parse";
import type { Issue } from "@/lib/rasd/quality";
import { useRasd } from "@/lib/rasd/store";
import { KIND_LABEL, type Kind } from "@/lib/rasd/types";
import { cn } from "@/lib/utils";

const TITLE = "فحص جودة البيانات — رَصْد";
const DESC = "اكتشف البيانات الناقصة والسجلات المكررة والقيم غير الصحيحة في ملفات متجرك قبل اعتمادها للتحليل.";

export const Route = createFileRoute("/quality")({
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
  component: QualityPage,
});

function QualityPage() {
  const store = useRasd();
  const navigate = useNavigate();
  const inputs = useRef<Partial<Record<Kind, HTMLInputElement | null>>>({});
  const [failed, setFailed] = useState(false);
  const { sales, inventory } = store.sources;
  const q = store.quality;
  if (!sales || !inventory) return <Navigate to="/" />;
  if (!q || !store.mappingConfirmed) return <Navigate to="/mapping" />;

  const blocked = q.errors.length > 0;
  const badKinds = (["sales", "inventory"] as const).filter((k) => !q.status[k].ok);
  const okKind = (["sales", "inventory"] as const).find((k) => q.status[k].ok);
  const rechecked = store.rechecked[0];
  const src = { sales, inventory };

  async function reupload(kind: Kind, file: File) {
    setFailed(false);
    try {
      const outcome = store.reupload(kind, await parseFile(file));
      if (outcome === "remap") void navigate({ to: "/mapping" });
      if (outcome === "files") void navigate({ to: "/" });
    } catch {
      setFailed(true);
    }
  }

  return (
    <AppShell
      title="فحص جودة البيانات"
      subtitle={sales.fileName === inventory.fileName ? sales.fileName : `${sales.fileName} • ${inventory.fileName}`}
      crumb="البيانات / الخطوة ٣ من ٤"
      active="data"
    >
      <StepBar current={3} reached={blocked ? 3 : 4} />

      {blocked ? (
        <section className="rounded-2xl border border-warning bg-warning-soft p-5">
          <h2 className="text-lg font-bold">
            التحليل متوقف • {errorsCount(q.errors.length)}
            {q.warnings.length ? ` • ${warningsCount(q.warnings.length)} ${q.warnings.length === 1 ? "يسمح" : "تسمح"} بتحليل جزئي` : ""}
          </h2>
          <Muted className="mt-1">
            لم تُعتمد البيانات بعد. صحّح {badKinds.map((k) => `ملف ${KIND_LABEL[k]}`).join(" و")} فقط؛ مطابقة الحقول
            {okKind ? ` وملف ${KIND_LABEL[okKind]} محفوظان.` : " محفوظة."}
          </Muted>
        </section>
      ) : (
        <section className="rounded-2xl bg-accent p-5 text-accent-foreground">
          <h2 className="text-lg font-bold">
            لا أخطاء مانعة
            {q.warnings.length ? ` • ${warningsCount(q.warnings.length)} • يمكن متابعة التحليل الجزئي` : " • يمكن متابعة التحليل"}
          </h2>
          <p className="mt-1 text-sm leading-7">
            {rechecked
              ? `أُعيد فحص ${KIND_LABEL[rechecked]} المصحّح. حُفظت مطابقة الحقول دون إعادة خطواتها.`
              : "اكتمل فحص القيم في الملفين وفق المطابقة المؤكدة."}
          </p>
        </section>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        {(["sales", "inventory"] as const).map((k) => (
          <EdgeCard key={k} tone={q.status[k].ok ? "sage" : "amber"}>
            <h2 className="font-bold">
              {KIND_LABEL[k]} • {q.status[k].ok ? "اجتاز فحص القيم" : "يحتاج إلى تصحيح"}
            </h2>
            <Muted className="mt-3">
              <bdi>{src[k].fileName}</bdi>
              {src[k].sheetName ? ` (${src[k].sheetName})` : ""} • {rowsCount(q.status[k].rows)} بيانات
            </Muted>
            <Muted>{q.status[k].detail}</Muted>
          </EdgeCard>
        ))}
      </div>

      <EdgeCard tone={blocked ? "amber" : "sage"} className="p-4">
        <h2 className="px-1 text-lg font-bold">
          ١ أخطاء تمنع التحليل • {blocked ? errorsCount(q.errors.length) : "لا توجد"}
        </h2>
        {blocked ? (
          <IssueList issues={q.errors} />
        ) : (
          <Muted className="mt-2 px-1">
            {rechecked ? "صُحّحت السجلات المانعة في الملف المعاد رفعه، وأصبحت المنتجات مرتبطة بمعرّفاتها." : "كل السجلات صالحة للربط والحساب."}
          </Muted>
        )}
      </EdgeCard>

      <EdgeCard tone={q.warnings.length ? "amber" : "sage"} className="p-4">
        <h2 className="px-1 text-lg font-bold">
          ٢ تحذيرات تسمح بتحليل جزئي • {q.warnings.length ? warningsCount(q.warnings.length) : "لا توجد"}
        </h2>
        {q.warnings.length ? <IssueList issues={q.warnings} /> : <Muted className="mt-2 px-1">كل المؤشرات متاحة مع هذه البيانات.</Muted>}
      </EdgeCard>

      <EdgeCard>
        <h2 className="text-lg font-bold">٣ ملاحظات الفحص</h2>
        <div className="mt-2">
          {q.notes.map((n) => (
            <Muted key={n}>{n}</Muted>
          ))}
        </div>
      </EdgeCard>

      {(["sales", "inventory"] as const).map((k) => (
        <input
          key={k}
          ref={(el) => {
            inputs.current[k] = el;
          }}
          type="file"
          accept={store.mode === "workbook" ? ".xlsx,.xls" : ".csv,.xlsx,.xls"}
          className="sr-only"
          tabIndex={-1}
          aria-label={`إعادة رفع ${KIND_LABEL[k]}`}
          data-testid={`reupload-${k}`}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void reupload(k, file);
          }}
        />
      ))}

      {failed ? (
        <p role="alert" className="text-sm font-bold">
          تعذّر الرفع • لم يكتمل رفع الملف. أعد المحاولة.
        </p>
      ) : null}

      {blocked ? (
        <Actions
          main={
            <div className="flex flex-col gap-3 sm:flex-row">
              {badKinds.map((k) => (
                <Btn key={k} onClick={() => inputs.current[k]?.click()}>
                  إعادة رفع {KIND_LABEL[k]}
                </Btn>
              ))}
            </div>
          }
          note="مطابقة الحقول محفوظة؛ لا تعيد الخطوات السابقة."
          end={
            <>
              <Btn disabled>المتابعة غير متاحة</Btn>
              <Link to="/mapping" className={btnClass("outline")}>
                العودة إلى المطابقة
              </Link>
            </>
          }
        />
      ) : (
        <Actions
          main={
            <Link to="/preview" className={btnClass("primary")}>
              متابعة إلى المعاينة
            </Link>
          }
          note={limits(q.caps)}
          end={
            <Link to="/mapping" className={btnClass("outline")}>
              العودة إلى المطابقة
            </Link>
          }
        />
      )}
    </AppShell>
  );
}

function limits(caps: { invoices: boolean; grossProfit: boolean; inventoryValue: boolean }): string {
  const missing = [
    caps.invoices ? null : "عدد الفواتير",
    caps.grossProfit ? null : "الربح الإجمالي",
    caps.inventoryValue ? null : "قيمة المخزون",
  ].filter((x): x is string => x !== null);
  if (missing.length === 0) return "كل المؤشرات متاحة مع هذه البيانات.";
  return `لن يظهر ${missing.join(" أو ")} مع هذه البيانات.`;
}

function IssueList({ issues }: { issues: Issue[] }) {
  return (
    <ul className="mt-3 space-y-3">
      {issues.map((i, idx) => (
        <li key={i.id} className="grid gap-4 rounded-xl border border-border p-4 md:grid-cols-3">
          <div>
            <h3 className="text-sm font-bold">{i.title}</h3>
            <Muted className={cn("mt-1")}>{i.where}</Muted>
          </div>
          <div>
            <h4 className="text-sm font-bold">الأثر على النتائج</h4>
            <Muted className="mt-1">{i.impact}</Muted>
          </div>
          <div>
            <h4 className="text-sm font-bold">المعالجة</h4>
            <Muted className="mt-1">{i.fix}</Muted>
          </div>
          <span className="sr-only">{num(idx + 1)}</span>
        </li>
      ))}
    </ul>
  );
}
