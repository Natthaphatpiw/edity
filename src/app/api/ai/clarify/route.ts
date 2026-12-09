import { errorResponse, runJson } from "@/lib/ai/gemini.server";
import {
  ASSESS_SCHEMA,
  CLARIFY_SCHEMA,
  type ClarifyPayload,
  type ClarifyQuestion,
  type ClarifySliderConfig,
  type PlannerAssessment,
} from "@/lib/ai/contracts";
import { ASSESS_SYSTEM, CLARIFY_SYSTEM, assessInput, clarifyInput } from "@/lib/ai/prompts";

export const maxDuration = 180;

function normalizeSlider(s?: ClarifySliderConfig): ClarifySliderConfig | null {
  if (!s || !Number.isFinite(s.min) || !Number.isFinite(s.max) || s.max <= s.min) return null;
  const step = Number.isFinite(s.step) && s.step > 0 ? s.step : 5;
  const zones = (s.zones ?? [])
    .filter((z) => z && Number.isFinite(z.min) && Number.isFinite(z.max) && z.label)
    .sort((a, b) => a.min - b.min);
  if (zones.length < 2) return null;
  const clamped = Math.max(s.min, Math.min(s.max, Number.isFinite(s.defaultValue) ? s.defaultValue : Math.round((s.min + s.max) / 2)));
  const snapped = Math.round((clamped - s.min) / step) * step + s.min;
  const hasRec = zones.some((z) => z.recommended);
  return {
    min: s.min,
    max: s.max,
    step,
    defaultValue: Math.max(s.min, Math.min(s.max, snapped)),
    unit: s.unit || "%",
    zones: hasRec ? zones : zones.map((z) => ({ ...z, recommended: snapped >= z.min && snapped <= z.max })),
  };
}

function normalizeQuestion(q: ClarifyQuestion): ClarifyQuestion | null {
  if (!q || !q.question) return null;
  if (q.inputType === "slider") {
    const slider = normalizeSlider(q.slider);
    if (slider) return { id: q.id, topic: q.topic, question: q.question, hint: q.hint ?? "", inputType: "slider", slider };
  }
  const opts = (q.options ?? []).filter((o) => o && o.id && o.label);
  if (opts.length < 2) return null;
  if (q.inputType === "toggle" && opts.length === 2) {
    const fixed = opts.some((o) => o.recommended) ? opts : opts.map((o, i) => ({ ...o, recommended: i === 0 }));
    return { id: q.id, topic: q.topic, question: q.question, hint: q.hint ?? "", inputType: "toggle", options: fixed };
  }
  if (q.inputType === "multi") {
    return { id: q.id, topic: q.topic, question: q.question, hint: q.hint ?? "", inputType: "multi", options: opts };
  }
  const fixed = opts.some((o) => o.recommended) ? opts : opts.map((o, i) => ({ ...o, recommended: i === 0 }));
  return { id: q.id, topic: q.topic, question: q.question, hint: q.hint ?? "", inputType: "choice", options: fixed };
}

/**
 * Two-stage interactive clarification before final planning:
 *   1) LLM2 Assess   — reviews CreativeBrief + VideoUnderstanding and decides what it needs to ask
 *   2) LLM_tool #1   — transforms those needs into 3–4 tailored UI controls (slider / choice / toggle / multi)
 */
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { prompt: string; brief: unknown; understanding: unknown };
    const assessed = await runJson<PlannerAssessment>({
      stage: "assess",
      system: ASSESS_SYSTEM,
      input: assessInput(body),
      schema: ASSESS_SCHEMA,
    });
    const designed = await runJson<ClarifyPayload>({
      stage: "clarify",
      system: CLARIFY_SYSTEM,
      input: clarifyInput({ prompt: body.prompt, assessment: assessed.data, brief: body.brief }),
      schema: CLARIFY_SCHEMA,
    });
    const questions = (designed.data.questions ?? [])
      .map(normalizeQuestion)
      .filter((q): q is ClarifyQuestion => !!q)
      .slice(0, 5);
    return Response.json({
      assessment: assessed.data,
      clarify: { intro: designed.data.intro, questions },
      models: { assess: assessed.model, clarify: designed.model },
    });
  } catch (e) {
    return errorResponse(e);
  }
}
