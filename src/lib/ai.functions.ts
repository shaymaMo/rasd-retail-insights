import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { answerQuestion, wordRecommendations } from "./ai.server";

const context = z.string().min(2).max(250_000);

export const askAssistant = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        context,
        question: z.string().trim().min(1).max(1000),
        history: z
          .array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(4000) }))
          .max(20),
      })
      .parse(d),
  )
  .handler(async ({ data }) => answerQuestion(data.context, data.history, data.question));

export const explainRecommendations = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ context, candidates: z.string().min(2).max(20_000) }).parse(d))
  .handler(async ({ data }) => wordRecommendations(data.context, data.candidates));
