import { errorResponse, runJson } from "@/lib/ai/gemini.server";
import { EDIT_SCRIPT_SCHEMA, type EditScript } from "@/lib/ai/contracts";
import { PLAN_SYSTEM, planInput } from "@/lib/ai/prompts";

export const maxDuration = 300;

/** LLM2 — plans the edit as an ordered list of tool operations (EditScript draft). */
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { brief: unknown; understanding: unknown; project: unknown; preferences?: unknown; request?: string };
    const { data, model } = await runJson<EditScript>({
      stage: "plan",
      system: PLAN_SYSTEM,
      input: planInput(body),
      schema: EDIT_SCRIPT_SCHEMA,
    });
    return Response.json({ script: data, model });
  } catch (e) {
    return errorResponse(e);
  }
}
