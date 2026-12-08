import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { AppShell } from "@/components/rasd/AppShell";
import { Btn, Card, Muted, NoData } from "@/components/rasd/ui";
import { askAssistant } from "@/lib/ai.functions";
import { periodLabel, timeLabel } from "@/lib/rasd/format";
import { useRasd, type Approved, type ChatMessage } from "@/lib/rasd/store";

const TITLE = "المساعد الذكي — رَصْد";
const DESC = "اسأل عن مبيعات ومخزون متجرك باللغة الطبيعية واحصل على إجابات من بياناتك الفعلية.";

export const Route = createFileRoute("/assistant")({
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

const SUGGESTIONS = [
  "ما أكثر المنتجات مبيعًا؟",
  "ما المنتجات الأقل حركة؟",
  "ما المنتجات التي تحتاج إلى مراجعة مخزونها؟",
  "ما الربح الإجمالي إذا توفرت التكلفة؟",
  "كيف تغيرت المبيعات خلال الفترة؟",
];

const ERRORS: Record<string, string> = {
  credits: "تعذّر الحصول على إجابة لأن رصيد الذكاء الاصطناعي في مساحة العمل غير كافٍ.",
  busy: "المساعد مشغول الآن. انتظر قليلًا ثم أعد إرسال السؤال.",
  failed: "تعذّر الحصول على إجابة الآن. أعد إرسال السؤال.",
};

function Page() {
  const { approved } = useRasd();
  return (
    <AppShell
      title="المساعد الذكي"
      subtitle="نتائج مبنية على البيانات المعتمدة"
      crumb={approved ? `آخر تحديث: ${timeLabel(approved.at)}` : undefined}
      active="assistant"
    >
      {approved ? <Chat approved={approved} /> : <NoData />}
    </AppShell>
  );
}

function Answer({ m }: { m: ChatMessage }) {
  return (
    <Card>
      <p className="text-sm font-bold">رَصْد</p>
      {m.status === "pending" ? (
        <p className="mt-2 text-sm text-muted-foreground" role="status">يراجع رَصْد البيانات المعتمدة…</p>
      ) : m.status === "error" || !m.answer ? (
        <p className="mt-2 text-sm leading-7" role="alert">{ERRORS[m.error ?? "failed"] ?? ERRORS["failed"]}</p>
      ) : (
        <>
          <p className="mt-2 font-bold leading-8">{m.answer.headline}</p>
          {m.answer.metrics.length > 0 ? (
            <dl className="mt-3 grid gap-4 rounded-xl bg-secondary p-4 sm:grid-cols-3">
              {m.answer.metrics.map((x, i) => (
                <div key={i} className="min-w-0">
                  <dt className="text-sm text-muted-foreground">{x.label}</dt>
                  <dd className="mt-2 text-xl font-bold">{x.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          <div className="mt-3 space-y-2 text-sm leading-7 text-muted-foreground">
            {m.answer.paragraphs.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
            <p>{m.answer.source}</p>
          </div>
        </>
      )}
    </Card>
  );
}

function Chat({ approved }: { approved: Approved }) {
  const { chat, setChat } = useRasd();
  const ask = useServerFn(askAssistant);
  const [text, setText] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const a = approved.analytics;
  const busy = chat.some((m) => m.status === "pending");
  const question = text.trim();

  useEffect(() => {
    if (chat.length > 0) endRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [chat]);

  const send = async (q: string) => {
    if (!q || busy) return;
    const id = Date.now();
    const history = chat
      .filter((m) => m.status === "done" && m.answer)
      .slice(-6)
      .flatMap((m) => [
        { role: "user" as const, text: m.question },
        { role: "assistant" as const, text: [m.answer?.headline, ...(m.answer?.paragraphs ?? [])].join(" ").slice(0, 4000) },
      ]);
    setChat((prev) => [...prev, { id, question: q, status: "pending", answer: null }]);
    setText("");
    const finish = (patch: Partial<ChatMessage>) =>
      setChat((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
    try {
      const res = await ask({ data: { context: approved.context, question: q, history } });
      if (res.ok) finish({ status: "done", answer: res.answer });
      else finish({ status: "error", error: res.error });
    } catch (e) {
      console.error(e);
      finish({ status: "error", error: "failed" });
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void send(question.slice(0, 1000));
  };

  return (
    <>
      <Card>
        <h2 className="font-bold">فترة التحليل: {periodLabel(a.period.from, a.period.to)}</h2>
        <Muted className="mt-2">أجيب من المبيعات والمخزون المستوردين فقط، وأوضّح عندما لا تكفي البيانات.</Muted>
      </Card>

      {chat.map((m) => (
        <div key={m.id} className="space-y-4">
          <p className="rounded-2xl bg-primary px-5 py-3 text-sm font-bold leading-7 text-primary-foreground sm:ms-auto sm:w-2/3">
            أنت: {m.question}
          </p>
          <Answer m={m} />
        </div>
      ))}
      <div ref={endRef} />

      <section aria-labelledby="ask-title" className="space-y-3">
        <h2 id="ask-title" className="text-sm font-bold">اسأل عن نتائج متجرك</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {SUGGESTIONS.map((s, i) => (
            <button
              key={s}
              type="button"
              disabled={busy}
              onClick={() => void send(s)}
              className={`min-h-11 rounded-xl border border-border bg-card px-4 py-2 text-start text-sm text-muted-foreground transition-colors hover:bg-sage-soft hover:text-foreground disabled:cursor-not-allowed disabled:opacity-60 ${i === SUGGESTIONS.length - 1 ? "sm:col-span-2" : ""}`}
            >
              {s}
            </button>
          ))}
        </div>
        <form onSubmit={onSubmit} className="flex flex-col gap-3 sm:flex-row">
          <label htmlFor="q" className="sr-only">سؤالك</label>
          <input
            id="q"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={1000}
            autoComplete="off"
            placeholder="اكتب سؤالك عن المبيعات أو المخزون أو التوصيات…"
            className="min-h-12 min-w-0 flex-1 rounded-xl border border-border bg-card px-4 text-sm outline-hidden focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40"
          />
          <Btn type="submit" disabled={!question || busy} className="px-8">
            إرسال
          </Btn>
        </form>
        <Muted>اكتب سؤالك أو اختر سؤالًا مقترحًا. يُفعّل الإرسال بعد كتابة السؤال.</Muted>
      </section>
    </>
  );
}
