import { errorResponse, runJson } from "@/lib/ai/gemini.server";
import { BRIEF_SCHEMA, type CreativeBrief } from "@/lib/ai/contracts";
import { REFINE_SYSTEM, refineInput } from "@/lib/ai/prompts";

export const maxDuration = 120;

/** LLM1 — turns a short Thai instruction into a full creative brief. */
export async function POST(req: Request) {
  try {
    const { prompt, context } = (await req.json()) as { prompt: string; context: unknown };
    const { data, model } = await runJson<CreativeBrief>({
      stage: "refine",
      system: REFINE_SYSTEM,
      input: refineInput(prompt, context),
      schema: BRIEF_SCHEMA,
      // grounding helps with product facts & current trends (e.g. perfume notes)
      tools: process.env.AI_DISABLE_SEARCH ? undefined : [{ type: "google_search" }],
    });
    return Response.json({ brief: data, model });
  } catch (e) {
    return errorResponse(e);
  }
}
