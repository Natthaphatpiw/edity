import { errorResponse, runJson } from "@/lib/ai/gemini.server";
import { REVISE_SCHEMA, type ReviseResult } from "@/lib/ai/contracts";
import { REVISE_SYSTEM, reviseInput } from "@/lib/ai/prompts";
import { patchProblems } from "@/lib/ai/patch-check";

export const maxDuration = 180;

/**
 * Chat follow-up — returns targeted patches for the current timeline, or asks for a full re-plan.
 * If the patch doesn't match what the reply claims (e.g. "moved it to the centre" with no x/y),
 * the model gets one repair round with the concrete problems listed.
 */
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { request: string; timeline: unknown; brief?: unknown };
    const t0 = Date.now();
    const first = await runJson<ReviseResult>({ stage: "revise", system: REVISE_SYSTEM, input: reviseInput(body), schema: REVISE_SCHEMA });
    const problems = patchProblems(body.request, first.data);
    if (!problems.length || Date.now() - t0 > 45_000) return Response.json({ result: first.data, model: first.model });

    try {
      const fixed = await runJson<ReviseResult>({
        stage: "revise",
        system: REVISE_SYSTEM,
        input: `${reviseInput(body)}

คำตอบรอบก่อนของคุณ:
${JSON.stringify(first.data)}

ปัญหาที่ระบบตรวจเจอ (แก้ให้ครบ แล้วตอบ JSON ใหม่ทั้งชุด):
${problems.map((p) => `- ${p}`).join("\n")}`,
        schema: REVISE_SCHEMA,
      });
      const left = patchProblems(body.request, fixed.data);
      const better = left.length < problems.length;
      console.info(`[ai:revise] repair: ${problems.length} → ${left.length} problems`);
      return Response.json({ result: better ? fixed.data : first.data, model: better ? fixed.model : first.model });
    } catch {
      return Response.json({ result: first.data, model: first.model });
    }
  } catch (e) {
    return errorResponse(e);
  }
}
