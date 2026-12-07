import { Link, Navigate, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState, type ReactNode } from "react";
import { AppShell } from "@/components/rasd/AppShell";
import { Actions, Btn, Card, EdgeCard, Muted, StepBar, btnClass } from "@/components/rasd/ui";
import { computeAnalytics } from "@/lib/rasd/analytics";
import { dateLabel, days, num, periodLabel, productsCount, rowsCount } from "@/lib/rasd/format";
import { useRasd } from "@/lib/rasd/store";

const TITLE = "معاينة البيانات واعتمادها — رَصْد";
const DESC = "عاين بيانات المبيعات والمخزون بعد توحيدها وفحصها، ثم اعتمدها للانتقال إلى التحليلات.";
const PREVIEW_ROWS = 10;

export const Route = createFileRoute("/preview")({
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
  component: PreviewPage,
});

function PreviewPage() {
  const store = useRasd();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const q = store.quality;
  const a = useMemo(
    () => (q && q.errors.length === 0 && q.sales.length ? computeAnalytics(q.sales, q.inventory, q.caps, q.names) : null),
    [q],
  );
  const { sales, inventory } = store.sources;
  if (!sales || !inventory) return <Navigate to="/" />;
  if (!q || !store.mappingConfirmed) return <Navigate to="/mapping" />;
  if (!a) return <Navigate to="/quality" />;

  const partial = q.warnings.length > 0;
  const anyCost = q.sales.some((r) => r.cost !== null);

  function approve() {
    setBusy(true);
    // Let the "analysing" state paint before the computation runs.
    setTimeout(() => {
      if (store.approve()) void navigate({ to: "/analytics" });
      else setBusy(false);
    }, 60);
  }

  return (
    <AppShell
      title="معاينة البيانات واعتمادها"
      subtitle={sales.fileName === inventory.fileName ? sales.fileName : `${sales.fileName} • ${inventory.fileName}`}
      crumb="البيانات / الخطوة ٤ من ٤"
      active="data"
    >
      <StepBar current={4} reached={4} />
      <EdgeCard>
        <h2 className="text-lg font-bold">
          {partial ? "جاهزة لاعتماد تحليل جزئي • لا أخطاء مانعة" : "جاهزة للاعتماد • لا أخطاء مانعة"}
        </h2>
        <Muted className="mt-1">
          بعد توحيد الحقول: {rowsCount(q.sales.length)} مبيعات • {rowsCount(q.inventory.length)} مخزون •{" "}
          {productsCount(a.products.length)} فريدة
        </Muted>
        {partial ? (
          <Muted>
            تحذيرات متبقية: {q.warnings.slice(0, 3).map((w) => w.title.split(" • ")[0]).join("، ")}
            {q.warnings.length > 3 ? " وغيرها" : ""}.
          </Muted>
        ) : null}
        <p className="text-sm font-bold leading-7">
          فترة المبيعات: {periodLabel(a.period.from, a.period.to)} • {days(a.period.days)}
        </p>
        <Muted>
          {q.caps.grossProfit ? "تكلفة المبيعات متوفرة؛ الربح الإجمالي متاح." : "تكلفة المبيعات غير مكتملة؛ الربح الإجمالي غير متاح."}{" "}
          {q.caps.reorder ? "حد إعادة الطلب متوفر." : "لا يتوفر حد إعادة طلب."}
        </Muted>
      </EdgeCard>

      <DataTable
        title="معاينة المبيعات بعد توحيد الحقول"
        total={q.sales.length}
        head={["التاريخ", ...(q.caps.byId ? ["معرّف المنتج"] : []), "المنتج", "الكمية", "سعر الوحدة", ...(anyCost ? ["تكلفة الوحدة"] : [])]}
        rows={q.sales.slice(0, PREVIEW_ROWS).map((r) => [
          dateLabel(r.date),
          ...(q.caps.byId ? [<bdi key="id">{r.id}</bdi>] : []),
          q.names.get(r.key) ?? r.key,
          num(r.qty),
          num(r.price),
          ...(anyCost ? [r.cost === null ? "—" : num(r.cost)] : []),
        ])}
      />
      <DataTable
        title="معاينة المخزون بعد توحيد الحقول"
        total={q.inventory.length}
        head={[...(q.caps.byId ? ["معرّف المنتج"] : []), "المنتج", "الكمية المتاحة"]}
        rows={q.inventory.slice(0, PREVIEW_ROWS).map((r) => [
          ...(q.caps.byId ? [<bdi key="id">{r.id}</bdi>] : []),
          q.names.get(r.key) ?? r.key,
          num(r.qty),
        ])}
      />

      <Actions
        main={
          <Btn disabled={busy} onClick={approve}>
            {busy ? "جارٍ تحليل البيانات…" : "اعتماد البيانات وعرض التحليلات"}
          </Btn>
        }
        note={busy ? "أثناء المعالجة، يُعطّل الاعتماد لمنع تكرار الاستيراد." : "الاعتماد يحسب المؤشرات المتاحة ويحفظ قيود الجودة."}
        end={
          <Link to="/quality" className={btnClass("outline")}>
            العودة إلى جودة البيانات
          </Link>
        }
      />
    </AppShell>
  );
}

function DataTable({ title, head, rows, total }: { title: string; head: string[]; rows: ReactNode[][]; total: number }) {
  return (
    <Card>
      <h2 className="text-lg font-bold">{title}</h2>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full min-w-[520px] border-collapse text-sm">
          <thead>
            <tr className="bg-primary text-primary-foreground">
              {head.map((h, i) => (
                <th key={h} scope="col" className={`px-3 py-3 text-start font-bold ${i === 0 ? "rounded-s-lg" : ""} ${i === head.length - 1 ? "rounded-e-lg" : ""}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-x border-b border-border text-muted-foreground">
                {r.map((c, j) => (
                  <td key={j} className="px-3 py-3">
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="rounded-lg bg-secondary px-3 py-2 text-sm text-muted-foreground">
        {rows.length === total ? "عرض جميع الصفوف" : `عرض أول ${rowsCount(rows.length)}`} • {num(rows.length)} من {num(total)}
      </p>
    </Card>
  );
}
