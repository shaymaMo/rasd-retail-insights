import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useRef } from "react";
import { AppShell } from "@/components/rasd/AppShell";
import { Btn, btnClass, Card, Muted, NoData, StateBox } from "@/components/rasd/ui";
import { explainRecommendations } from "@/lib/ai.functions";
import { cn } from "@/lib/utils";
import { num, periodLabel, timeLabel } from "@/lib/rasd/format";
import { fallbackText, PRIORITY_LABEL, type Priority, type RecCandidate, type RecText } from "@/lib/rasd/recommendations";
import { useRasd, type Approved } from "@/lib/rasd/store";

const TITLE = "التوصيات التشغيلية — رَصْد";
const DESC = "توصيات تشغيلية مدعومة بأرقام متجرك الفعلية.";

export const Route = createFileRoute("/recommendations")({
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
    <AppShell
      title="التوصيات التشغيلية"
      subtitle="نتائج مبنية على البيانات المعتمدة"
      crumb={approved ? `آخر تحديث: ${timeLabel(approved.at)}` : undefined}
      active="recommendations"
    >
      {approved ? <Recs approved={approved} /> : <NoData />}
    </AppShell>
  );
}

const BADGE: Record<Priority, string> = {
  high: "bg-warning text-warning-foreground",
  medium: "bg-accent text-accent-foreground",
  low: "bg-secondary text-foreground",
};

function RecCard({ n, c, text, pending }: { n: number; c: RecCandidate; text: RecText; pending: boolean }) {
  const high = c.priority === "high";
  return (
    <section className={cn("rounded-2xl border bg-card p-5", high ? "border-e-[3px] border-warning" : "border-border")}>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <h2 className="text-lg font-bold leading-8">
          <span className="me-2">{num(n)}</span>
          {pending ? `راجع ${c.product.name}` : text.title}
        </h2>
        <span className={cn("rounded-full px-5 py-2 text-sm font-bold", BADGE[c.priority])}>{PRIORITY_LABEL[c.priority]}</span>
      </div>
      <div className="mt-3 grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-3 text-sm leading-7">
          <p className="text-muted-foreground">
            {c.product.name}
            {c.product.id && c.product.id !== c.product.name ? (
              <>
                {" · "}
                <span dir="ltr">{c.product.id}</span>
              </>
            ) : null}
            {" • المصدر: المبيعات والمخزون المعتمدان"}
          </p>
          {pending ? (
            <p className="text-muted-foreground" role="status">جارٍ صياغة السبب والقرار من الأرقام…</p>
          ) : (
            <>
              <p className="text-muted-foreground">السبب: {text.reason}</p>
              <p className="font-bold">القرار: {text.decision}</p>
            </>
          )}
        </div>
        <div className={cn("min-w-0 rounded-xl p-4 text-sm font-bold leading-7", high ? "bg-warning" : "border border-accent bg-secondary")}>
          <p>الدليل الرقمي</p>
          {c.evidence.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      </div>
    </section>
  );
}

function Recs({ approved }: { approved: Approved }) {
  const { recs, setRecs } = useRasd();
  const explain = useServerFn(explainRecommendations);
  const a = approved.analytics;
  const list = approved.candidates;
  const started = useRef<Date | null>(null);

  const load = useCallback(async () => {
    const fallback: Record<string, RecText> = {};
    for (const c of list) fallback[c.id] = fallbackText(c);
    setRecs({ status: "loading", ai: false, texts: fallback });
    try {
      const res = await explain({
        data: {
          context: approved.context,
          candidates: JSON.stringify(list.map((c) => ({ id: c.id, type: c.type, priority: c.priority, product: c.product.name, facts: c.facts }))),
        },
      });
      if (!res.ok) {
        setRecs({ status: "ready", ai: false, texts: fallback });
        return;
      }
      const texts = { ...fallback };
      let all = true;
      for (const c of list) {
        const w = res.items.find((i) => i.id === c.id);
        if (w && w.title && w.reason && w.decision) texts[c.id] = { title: w.title, reason: w.reason, decision: w.decision };
        else all = false;
      }
      setRecs({ status: "ready", ai: all, texts });
    } catch (e) {
      console.error(e);
      setRecs({ status: "ready", ai: false, texts: fallback });
    }
  }, [approved.context, explain, list, setRecs]);

  useEffect(() => {
    if (list.length === 0 || recs.status === "ready" || started.current === approved.at) return;
    started.current = approved.at;
    void load();
  }, [approved.at, list.length, load, recs.status]);

  const pending = recs.status !== "ready";

  return (
    <>
      <Card>
        <h2 className="font-bold">فترة التحليل: {periodLabel(a.period.from, a.period.to)}</h2>
        <Muted className="mt-2">
          أولويات مراجعة من البيانات المعتمدة؛ ليست أوامر شراء.
          {a.hasReorder ? "" : " لا يتوفر حد إعادة طلب أو بيانات توريد."}
        </Muted>
      </Card>

      {list.length === 0 ? (
        <Card>
          <StateBox title="لا توجد توصيات من البيانات الحالية">
            <p>لم تُظهر الأرقام المعتمدة منتجًا يستدعي المراجعة. يمكنك مراجعة لوحة التحليلات للتفاصيل.</p>
          </StateBox>
        </Card>
      ) : (
        list.map((c, i) => <RecCard key={c.id} n={i + 1} c={c} text={recs.texts[c.id] ?? fallbackText(c)} pending={pending} />)
      )}

      {!pending && !recs.ai && list.length > 0 ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-warning bg-warning-soft p-4 sm:flex-row sm:items-center">
          <p className="min-w-0 flex-1 text-sm leading-7">
            تعذّر توليد الشرح الذكي الآن؛ تُعرض صياغة مباشرة مبنية على الأرقام نفسها.
          </p>
          <Btn variant="outline" className="px-6" onClick={() => void load()}>
            إعادة المحاولة
          </Btn>
        </div>
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Link to="/assistant" className={btnClass("primary")}>
          اسأل المساعد عن النتائج
        </Link>
        <p className="text-sm text-muted-foreground">لفهم هذه القرارات، اسأل المساعد عن النتائج نفسها.</p>
      </div>
    </>
  );
}
