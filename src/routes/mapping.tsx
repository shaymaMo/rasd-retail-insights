import { Link, Navigate, createFileRoute, useNavigate } from "@tanstack/react-router";
import { AppShell } from "@/components/rasd/AppShell";
import { Actions, Btn, Card, EdgeCard, Muted, StepBar, btnClass } from "@/components/rasd/ui";
import { columnsCount, dateLabel, num } from "@/lib/rasd/format";
import { fieldLabel } from "@/lib/rasd/mapping";
import { useRasd } from "@/lib/rasd/store";
import { FIELDS, type Cell, type Kind, type Mapping, type Source } from "@/lib/rasd/types";

const TITLE = "مطابقة الحقول وتوحيد البيانات — رَصْد";
const DESC = "راجع اقتراحات رَصْد لمطابقة أعمدة ملفاتك مع الحقول الموحدة قبل فحص جودة البيانات.";

export const Route = createFileRoute("/mapping")({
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
  component: MappingPage,
});

export function sample(c: Cell | undefined): string {
  if (c === null || c === undefined) return "—";
  if (typeof c === "number") return num(c);
  return /^\d{4}-\d{2}-\d{2}$/.test(c) ? dateLabel(c) : c;
}

function MappingPage() {
  const store = useRasd();
  const navigate = useNavigate();
  const { sales, inventory } = store.sources;
  if (!sales || !inventory) return <Navigate to="/" />;
  const blocked = store.missing.sales.length + store.missing.inventory.length > 0;

  return (
    <AppShell
      title="مطابقة الحقول وتوحيد البيانات"
      subtitle={sales.fileName === inventory.fileName ? sales.fileName : `${sales.fileName} • ${inventory.fileName}`}
      crumb="البيانات / الخطوة ٢ من ٤"
      active="data"
    >
      <StepBar current={2} reached={store.mappingConfirmed ? 3 : 2} />
      <EdgeCard>
        <h2 className="text-lg font-bold">اقتراحات رَصْد تحتاج إلى مراجعتك</h2>
        <Muted className="mt-2">
          راجع العمود والمثال ثم عدّل الحقل عند الحاجة. الاقتراحات مبنية على أسماء الأعمدة، ولا تُعتمد أي مطابقة قبل تأكيدك.
        </Muted>
      </EdgeCard>

      <MapTable kind="sales" title="بيانات المبيعات" src={sales} mapping={store.mapping.sales} missing={store.missing.sales} />
      <MapTable kind="inventory" title="بيانات المخزون" src={inventory} mapping={store.mapping.inventory} missing={store.missing.inventory} />

      <EdgeCard>
        <h2 className="font-bold">إذا لم يتضح الحقل أو هوية المنتج</h2>
        <Muted className="mt-2">
          حدّد الحقل يدويًا أو اترك العمود غير الضروري غير مستخدم. الحقول المطلوبة غير المطابقة تمنع المتابعة. نستخدم SKU أو
          Barcode أو Product ID؛ أي هوية ملتبسة تُراجع في فحص الجودة، ولا تُدمج بالاسم.
        </Muted>
      </EdgeCard>

      <Actions
        main={
          <Btn
            disabled={blocked}
            onClick={() => {
              store.confirmMapping();
              void navigate({ to: "/quality" });
            }}
          >
            تأكيد المطابقة وفحص الجودة
          </Btn>
        }
        note={blocked ? "أكمل مطابقة الحقول المطلوبة للمتابعة." : "بتأكيدك تبدأ مراجعة جودة القيم، وليس التحليل."}
        end={
          <Link to="/" className={btnClass("outline")}>
            العودة إلى الملفات
          </Link>
        }
      />
    </AppShell>
  );
}

function MapTable({
  kind,
  title,
  src,
  mapping,
  missing,
}: {
  kind: Kind;
  title: string;
  src: Source;
  mapping: Mapping;
  missing: string[];
}) {
  const store = useRasd();
  return (
    <Card className="p-4">
      <h2 className="text-lg font-bold">
        {title} • {columnsCount(src.headers.length)}
        {src.sheetName ? <span className="font-normal text-muted-foreground"> • الورقة: {src.sheetName}</span> : null}
      </h2>
      <div role="table" aria-label={title} className="mt-2">
        <div role="row" className="hidden grid-cols-3 rounded-lg bg-primary px-3 py-3 text-sm font-bold text-primary-foreground sm:grid">
          <span role="columnheader">اسم العمود الأصلي</span>
          <span role="columnheader">مثال من الملف</span>
          <span role="columnheader">الحقل الموحد المقترح في رَصْد</span>
        </div>
        <div className="border-x border-b border-border">
          {src.headers.map((h, col) => {
            const field = mapping[col] ?? null;
            const example = src.rows.find((r) => (r.cells[col] ?? null) !== null)?.cells[col];
            return (
              <div role="row" key={col} className="grid items-center gap-2 border-t border-border p-3 sm:grid-cols-3">
                <span role="cell" dir="auto" className="text-start font-bold">
                  {h}
                </span>
                <span role="cell" className="text-sm text-muted-foreground">
                  {sample(example)}
                </span>
                <label role="cell" className="relative block rounded-lg border border-border-strong px-3 py-2.5 focus-within:outline-2 focus-within:outline-ring">
                  <span className="block text-sm font-bold">{field ? fieldLabel(kind, field) : "غير مستخدم"} · تعديل</span>
                  <span dir="ltr" className="block text-end text-sm text-muted-foreground">
                    {field ?? "—"}
                  </span>
                  <select
                    aria-label={`الحقل الموحد للعمود ${h}`}
                    value={field ?? ""}
                    onChange={(e) => store.setField(kind, col, e.target.value || null)}
                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                  >
                    <option value="">غير مستخدم</option>
                    {FIELDS[kind].map((f) => (
                      <option key={f.key} value={f.key}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            );
          })}
        </div>
      </div>
      {missing.length ? (
        <p role="alert" className="mt-3 rounded-lg border border-warning bg-warning-soft px-3 py-2.5 text-sm font-bold">
          حقول مطلوبة غير مطابقة: {missing.join("، ")}
        </p>
      ) : null}
    </Card>
  );
}
