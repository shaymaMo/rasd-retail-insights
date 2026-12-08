import { GatewayError, streamResponse } from "@lovable.dev/ai-gateway";

export type AiFailure = { ok: false; error: string };

const RULES = `أنت «رَصْد»، مساعد تحليل بيانات لصاحب سوبرماركت. المصدر الوحيد للحقائق هو كائن JSON المرفق الذي حُسب من ملفات المتجر المعتمدة.
قواعد ملزمة:
- لا تذكر أي رقم أو منتج أو تاريخ غير موجود في JSON، ولا تجرِ تقديرات لما هو null أو مذكور في not_available؛ قل بوضوح إنه غير متوفر واذكر السبب.
- يُسمح بعمليات حسابية بسيطة على أرقام JSON (جمع، نسبة، مقارنة) فقط.
- لا تقترح كمية شراء أو موعد طلب أو موعد نفاد؛ coverage_days قيمة حسابية وليست توقعًا. لا تصف منتجًا بالركود أو بانخفاض المخزون كحقيقة مؤكدة.
- لا تفسّر سبب ضعف أو قوة البيع؛ البيانات لا تتضمن الأسباب.
- اكتب بعربية فصحى مبسطة وموجزة، واستخدم الأرقام العربية المشرقية (٠١٢٣٤٥٦٧٨٩). اكتب القيم النقدية رقمًا فقط دون عملة أو أي وحدة؛ الكميات تُكتب بالوحدات والمدد بالأيام.
- رَصْد منصة تحليل ودعم قرار فقط، وليست نظام إدارة أو محاسبة أو نقاط بيع.`;

async function runJson(instructions: string, input: string, name: string, schema: Record<string, unknown>) {
  const stream = await streamResponse({
    model: "openai/gpt-6-astra",
    instructions,
    input,
    reasoning: { effort: "low" },
    text: { format: { type: "json_schema", name, schema, strict: true } },
  });
  let text = "";
  for await (const event of stream) {
    if (event.type === "response.output_text.delta") text += event.delta;
  }
  return JSON.parse(text) as unknown;
}

function failure(e: unknown): AiFailure {
  if (e instanceof GatewayError) {
    console.error("AI gateway error", e.code, e.httpStatus, e.message);
    if (e.httpStatus === 402) return { ok: false, error: "credits" };
    if (e.httpStatus === 429) return { ok: false, error: "busy" };
  } else {
    console.error("AI call failed", e);
  }
  return { ok: false, error: "failed" };
}

export interface AssistantAnswer {
  headline: string;
  metrics: { label: string; value: string }[];
  paragraphs: string[];
  source: string;
}

const str = { type: "string" };

export async function answerQuestion(
  context: string,
  history: { role: "user" | "assistant"; text: string }[],
  question: string,
): Promise<{ ok: true; answer: AssistantAnswer } | AiFailure> {
  try {
    const turns = history.map((m) => `${m.role === "user" ? "المستخدم" : "رَصْد"}: ${m.text}`).join("\n");
    const raw = await runJson(
      `${RULES}
صيغة الإجابة:
- headline: جملة واحدة تجيب مباشرة. إن لم تكفِ البيانات فلتبدأ بـ «لا تتوفر بيانات كافية…».
- metrics: من صفر إلى ثلاثة مؤشرات رقمية أساسية مأخوذة من JSON (label قصير، value مع الوحدة). اتركها فارغة إن لم تكن مفيدة.
- paragraphs: من جملة إلى ثلاث جمل قصيرة تشرح الأرقام وما لا تكفي له البيانات.
- source: سطر يبدأ بـ «المصدر:» يذكر المنتج أو المعرّف أو المؤشر المستخدم من البيانات المعتمدة.
إن كان السؤال خارج بيانات المتجر فاعتذر باختصار ووضّح ما يمكنك الإجابة عنه.`,
      `بيانات المتجر المعتمدة (JSON):\n${context}\n\n${turns ? `المحادثة السابقة:\n${turns}\n\n` : ""}سؤال المستخدم: ${question}`,
      "rasd_answer",
      {
        type: "object",
        additionalProperties: false,
        required: ["headline", "metrics", "paragraphs", "source"],
        properties: {
          headline: str,
          metrics: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["label", "value"],
              properties: { label: str, value: str },
            },
          },
          paragraphs: { type: "array", items: str },
          source: str,
        },
      },
    );
    const a = raw as AssistantAnswer;
    return {
      ok: true,
      answer: {
        headline: String(a.headline),
        metrics: a.metrics.slice(0, 3).map((m) => ({ label: String(m.label), value: String(m.value) })),
        paragraphs: a.paragraphs.slice(0, 4).map(String),
        source: String(a.source),
      },
    };
  } catch (e) {
    return failure(e);
  }
}

export interface RecWording {
  id: string;
  title: string;
  reason: string;
  decision: string;
}

export async function wordRecommendations(
  context: string,
  candidates: string,
): Promise<{ ok: true; items: RecWording[] } | AiFailure> {
  try {
    const raw = await runJson(
      `${RULES}
المهمة: صياغة توصيات تشغيلية للمرشحين المحسوبين مسبقًا. لا تضف مرشحين ولا تحذف ولا تغيّر الأولوية.
لكل مرشح أعد id نفسه مع:
- title: عنوان قصير يبدأ بفعل أمر مثل «راجع»، يذكر المنتج.
- reason: جملة واحدة تذكر الأرقام الفعلية من facts التي جعلته مرشحًا.
- decision: جملة واحدة قابلة للتنفيذ توضّح ما يراجعه صاحب المتجر وما لا تكفي البيانات لتأكيده.
أنواع المرشحين: low_cover تغطية حسابية قصيرة، below_reorder عند حد إعادة الطلب أو دونه، out_of_stock رصيد مسجّل صفر مع وجود مبيعات، negative_margin متوسط السعر أقل من التكلفة، no_sales رصيد دون مبيعات في الفترة، least_moving الأقل مبيعًا في الفترة، cover_check مراجعة الحاجة لزيادة المخزون.`,
      `بيانات المتجر المعتمدة (JSON):\n${context}\n\nالمرشحون (JSON):\n${candidates}`,
      "rasd_recommendations",
      {
        type: "object",
        additionalProperties: false,
        required: ["items"],
        properties: {
          items: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["id", "title", "reason", "decision"],
              properties: { id: str, title: str, reason: str, decision: str },
            },
          },
        },
      },
    );
    const items = (raw as { items: RecWording[] }).items.map((i) => ({
      id: String(i.id), title: String(i.title), reason: String(i.reason), decision: String(i.decision),
    }));
    return { ok: true, items };
  } catch (e) {
    return failure(e);
  }
}
