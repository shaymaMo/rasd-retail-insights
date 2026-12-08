import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { AppShell } from "@/components/rasd/AppShell";
import { btnClass, Card, Muted, NoData } from "@/components/rasd/ui";
import type { Analytics, ProductStat } from "@/lib/rasd/analytics";
import { coverageLabel, days, num, periodLabel, productsCount, recsCount, units } from "@/lib/rasd/format";
import { useRasd, type Approved } from "@/lib/rasd/store";

const TITLE = "لوحة التحليلات — رَصْد";
const DESC = "تحليلات المبيعات والمخزون والمنتجات الأكثر والأقل مبيعًا من بيانات متجرك المعتمدة.";
const TABLE_LIMIT = 100;

export const Route = createFileRoute("/analytics")({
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
  component: Page,
});

function Page() {
  const { approved } = useRasd();
  return (
    <AppShell title="لوحة التحليلات" subtitle="نتائج مبنية على البيانات المعتمدة" active="analytics">
      {approved ? <Dashboard approved={approved} /> : <NoData />}
    </AppShell>
  );
}

function Kpi({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <section className="min-w-0 rounded-2xl border border-t-[3px] border-border border-t-accent bg-card p-5">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-3 truncate text-4xl font-bold leading-tight">{value}</p>
      <p className="mt-3 text-sm text-muted-foreground">{note}</p>
    </section>
  );
}

/** A figure the files cannot support: shown as unavailable with the reason, never as zero. */
function Unavailable({ label, word, reason }: { label: string; word: string; reason: string }) {
  return (
    <section className="min-w-0 rounded-2xl border border-dashed border-sage-mid p-5">
      <p className="font-bold">{label}</p>
      <p className="mt-3 text-lg font-bold">{word}</p>
      <p className="mt-2 text-sm text-muted-foreground">{reason}</p>
    </section>
  );
}

function Small({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <Card className="min-w-0">
      <p className="font-bold">{label}</p>
      <p className="mt-3 truncate text-2xl font-bold">{value}</p>
      <p className="mt-2 text-sm text-muted-foreground">{note}</p>
    </Card>
  );
}

function TopSellers({ products }: { products: ProductStat[] }) {
  const top = products.filter((p) => p.units > 0).slice(0, 5);
  const max = top[0]?.units ?? 0;
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  return (
    <Card className="min-w-0">
      <h2 className="font-bold">الأكثر مبيعًا حسب الوحدات المباعة</h2>
      {top.length === 0 ? (
        <Muted className="mt-3">لا توجد كميات مباعة في الفترة.</Muted>
      ) : (
        <>
          <ul className="mt-4 space-y-4">
            {top.map((p, i) => (
              <li key={p.key}>
                <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 text-sm">
                  <span className="truncate text-muted-foreground">{p.name}</span>
                  <span className="font-bold">{num(p.units)}</span>
                </div>
                <div className="mt-2 h-2 rounded-full bg-secondary" role="presentation">
                  <div
                    className={i === 0 ? "h-2 rounded-full bg-primary" : "h-2 rounded-full bg-sage-mid"}
                    style={{ width: `${Math.max(1.5, (p.units / max) * 100)}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex justify-between text-xs text-muted-foreground" aria-hidden="true">
            {ticks.map((t) => (
              <span key={t}>{num(Math.round(max * t))}</span>
            ))}
          </div>
        </>
      )}
    </Card>
  );
}

function LeastMoving({ a }: { a: Analytics }) {
  const least = [...a.products].reverse().slice(0, 3);
  const all = a.products.length <= 1;
  return (
    <Card className="min-w-0">
      <h2 className="font-bold">الأقل حركة خلال الفترة</h2>
      {all ? (
        <Muted className="mt-3">لا يكفي عدد المنتجات للمقارنة.</Muted>
      ) : (
        <ul className="mt-4 space-y-3">
          {least.map((p) => (
            <li key={p.key} className="rounded-xl bg-sage-soft p-4">
              <p className="font-bold">{p.name}</p>
              <p className="mt-1 text-sm leading-7 text-muted-foreground">
                {p.units > 0 ? `المباع: ${units(p.units)} خلال ${days(a.period.days)}` : `لا مبيعات مسجّلة خلال ${days(a.period.days)}`}
                {p.stock !== null ? `، والمتاح ${units(p.stock)}.` : "، وغير موجود في ملف المخزون."}
              </p>
            </li>
          ))}
        </ul>
      )}
      <Muted className="mt-3">هذه مقارنة بالكميات المباعة خلال الفترة فقط، وليست وصفًا للمنتج بالركود.</Muted>
    </Card>
  );
}

function Th({ children }: { children: ReactNode }) {
  return <th className="px-4 py-3 text-start font-bold">{children}</th>;
}

function Details({ a }: { a: Analytics }) {
  const shown = a.products.slice(0, TABLE_LIMIT);
  const na = <span className="text-muted-foreground">غير متاح</span>;
  return (
    <Card>
      <h2 className="font-bold">تفاصيل المبيعات والمخزون حسب المنتج</h2>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="bg-sage-soft">
              <Th>المنتج</Th>
              <Th>المبيعات</Th>
              <Th>الربح الإجمالي</Th>
              <Th>المباع (وحدات)</Th>
              <Th>المتاح</Th>
              <Th>تغطية المخزون</Th>
            </tr>
          </thead>
          <tbody>
            {shown.map((p) => (
              <tr key={p.key} className="border-b border-border last:border-0">
                <td className="px-4 py-3">
                  {p.name}
                  {p.id && p.id !== p.name ? <span className="ms-2 text-xs text-muted-foreground" dir="ltr">{p.id}</span> : null}
                </td>
                <td className="px-4 py-3">{num(p.sales)}</td>
                <td className="px-4 py-3">{p.profit === null ? na : num(p.profit)}</td>
                <td className="px-4 py-3 font-bold">{num(p.units)}</td>
                <td className="px-4 py-3">{p.stock === null ? na : num(p.stock)}</td>
                <td className="px-4 py-3">{p.stock === null ? na : coverageLabel(p.coverageDays)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {a.products.length > shown.length ? (
        <Muted className="mt-3">
          يُعرض أعلى {productsCount(shown.length)} مبيعًا من أصل {productsCount(a.products.length)}.
        </Muted>
      ) : null}
      <Muted className="mt-3">
        التغطية = المتاح ÷ متوسط البيع اليومي خلال {days(a.period.days)}. افتراض حسابي، وليس موعد نفاد أو حدًّا لإعادة الطلب.
      </Muted>
    </Card>
  );
}

function Dashboard({ approved }: { approved: Approved }) {
  const a = approved.analytics;
  const recs = approved.candidates.length;
  return (
    <>
      <Card className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="font-bold">فترة التحليل: {periodLabel(a.period.from, a.period.to)}</h2>
        <p className="text-sm text-muted-foreground">المصدر: البيانات المعتمدة • القيم النقدية بوحدة الملف</p>
      </Card>

      <div className="grid gap-4 md:grid-cols-3">
        <Kpi label="إجمالي المبيعات" value={num(a.totalSales)} note="قبل طرح تكلفة البضاعة" />
        {a.grossProfit === null ? (
          <Unavailable label="الربح الإجمالي" word="غير متاح" reason="تكلفة المبيعات غير مكتملة في الملف." />
        ) : (
          <Kpi label="الربح الإجمالي" value={num(a.grossProfit)} note={`بعد طرح تكلفة البضاعة ${num(a.cogs ?? 0)}`} />
        )}
        <Kpi label="الوحدات المباعة" value={num(a.units)} note={`${productsCount(a.products.length)} • ${days(a.period.days)}`} />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {a.invoiceCount === null ? (
          <Unavailable label="عدد الفواتير" word="غير متاح" reason="معرّف الفاتورة غير متوفر في المبيعات." />
        ) : (
          <Small label="عدد الفواتير" value={num(a.invoiceCount)} note="حسب معرّف الفاتورة في المبيعات." />
        )}
        {a.inventoryValue === null ? (
          <Unavailable label="قيمة المخزون" word="غير متاحة" reason="تكلفة المخزون الحالية غير متوفرة." />
        ) : (
          <Small label="قيمة المخزون" value={num(a.inventoryValue)} note="المتاح × تكلفة الوحدة في ملف المخزون." />
        )}
      </div>

      {a.hasReorder ? null : (
        <section className="flex flex-col gap-3 rounded-2xl border border-accent bg-sage-banner p-5 sm:flex-row sm:items-center">
          <h2 className="font-bold">لا يتوفر معيار لإعادة الطلب</h2>
          <p className="min-w-0 flex-1 text-sm leading-7">
            تُعرض الأرصدة دون تصنيف «مخزون منخفض» أو موعد نفاد؛ راجع قيود جودة البيانات.
          </p>
          <Link to="/quality" className={btnClass("outline", "border-primary px-6")}>
            تفاصيل جودة البيانات
          </Link>
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <TopSellers products={a.products} />
        <LeastMoving a={a} />
      </div>

      <Details a={a} />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Link to="/recommendations" className={btnClass("primary")}>
          مراجعة التوصيات
        </Link>
        <p className="text-sm font-bold">
          {recs > 0 ? `${recsCount(recs)} تساعدك على مراجعة القرارات التالية.` : "لا توجد توصيات من البيانات الحالية."}
        </p>
      </div>
    </>
  );
}
