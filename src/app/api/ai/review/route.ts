import { errorResponse, runJson } from "@/lib/ai/gemini.server";
import { EDIT_SCRIPT_SCHEMA, type EditScript } from "@/lib/ai/contracts";
import { REVIEW_SYSTEM, reviewInput } from "@/lib/ai/prompts";

export const maxDuration = 300;

/** LLM3 — QA + compile: checks the draft against brief/analysis/rules and returns the final EditScript. */
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { brief: unknown; understanding: unknown; script: unknown; preferences?: unknown; errors?: string[] };
    const { data, model } = await runJson<EditScript>({
      stage: "review",
      system: REVIEW_SYSTEM,
      input: reviewInput(body),
      schema: EDIT_SCRIPT_SCHEMA,
    });
    return Response.json({ script: data, model });
  } catch (e) {
    return errorResponse(e);
  }
}
