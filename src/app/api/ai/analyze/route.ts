import type { Interactions } from "@google/genai";
import { errorResponse, runJson } from "@/lib/ai/gemini.server";
import { CHUNK_SCHEMA, type ChunkAnalysis } from "@/lib/ai/contracts";
import { ANALYZE_SYSTEM, analyzeInput } from "@/lib/ai/prompts";

export const maxDuration = 300;

interface Body {
  file: { uri: string; mimeType: string };
  assetName: string;
  start: number;
  end: number;
  duration: number;
  silences: { start: number; end: number }[];
  brief: unknown;
  fps?: number;
}

/**
 * LLM1.5 — watches ONE chunk (e.g. 2 minutes) of the uploaded video.
 * The chunk is selected with processing.start_offset/end_offset on the same file,
 * so the client can fire all chunks in parallel.
 */
export async function POST(req: Request) {
  try {
    const b = (await req.json()) as Body;
    const video: Interactions.VideoContent = {
      type: "video",
      uri: b.file.uri,
      mime_type: b.file.mimeType as Interactions.VideoContent["mime_type"],
      resolution: "medium",
      processing: {
        type: "static",
        start_offset: `${b.start.toFixed(2)}s`,
        end_offset: `${b.end.toFixed(2)}s`,
        fps: Math.min(24, Math.max(0.5, b.fps ?? 1.5)),
      },
    };
    const { data, model } = await runJson<ChunkAnalysis>({
      stage: "analyze",
      system: ANALYZE_SYSTEM,
      // v1 Interactions: a multi-part prompt is ONE user_input step (a bare [video, text] array is read as steps → 400)
      input: [{ type: "user_input", content: [video, { type: "text", text: analyzeInput(b) }] }],
      schema: CHUNK_SCHEMA,
    });
    return Response.json({ analysis: data, model });
  } catch (e) {
    return errorResponse(e);
  }
}
