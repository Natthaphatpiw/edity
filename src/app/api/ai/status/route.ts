import { connection } from "next/server";
import { STAGES } from "@/lib/ai/gemini.server";

export async function GET() {
  await connection(); // read env at request time
  return Response.json({
    configured: !!process.env.GEMINI_API_KEY,
    models: Object.fromEntries(Object.entries(STAGES).map(([k, v]) => [k, v.model])),
  });
}
