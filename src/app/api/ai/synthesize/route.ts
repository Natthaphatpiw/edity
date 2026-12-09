import { errorResponse, runJson } from "@/lib/ai/gemini.server";
import { SYNTHESIZE_SCHEMA, type ClarifyAnswers, type UserPreferences } from "@/lib/ai/contracts";
import { SYNTHESIZE_SYSTEM, synthesizeInput } from "@/lib/ai/prompts";

export const maxDuration = 120;

/**
 * LLM_tool #2 — synthesizes the user's selected choice/slider/toggle/multi answers back into
 * strict, structured UserPreferences directives for LLM2 & LLM3.
 */
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      prompt: string;
      clarify: unknown;
      answers: ClarifyAnswers;
      extraNote?: string;
      videoSummary?: string;
    };
    const { data, model } = await runJson<UserPreferences>({
      stage: "synthesize",
      system: SYNTHESIZE_SYSTEM,
      input: synthesizeInput(body),
      schema: SYNTHESIZE_SCHEMA,
    });
    return Response.json({ preferences: data, model });
  } catch (e) {
    return errorResponse(e);
  }
}
