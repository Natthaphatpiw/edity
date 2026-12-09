import { AIError, errorResponse, gemini } from "@/lib/ai/gemini.server";

export const maxDuration = 300;

/**
 * Uploads a video to the Gemini Files API once (kept 48h) so every chunk-analysis
 * call can reference the same file with start/end offsets — no re-encoding needed.
 */
export async function POST(req: Request) {
  try {
    const ai = gemini();
    if (!ai) throw new AIError("ยังไม่ได้ตั้งค่า GEMINI_API_KEY", 503);
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof Blob)) throw new AIError("ไม่พบไฟล์", 400);
    const name = (form.get("name") as string) || "clip";
    const inferred = /\.mov$/i.test(name) ? "video/quicktime" : /\.webm$/i.test(name) ? "video/webm" : "video/mp4";
    const rawMime = (form.get("mimeType") as string) || file.type || "";
    const mimeType = rawMime && rawMime !== "application/octet-stream" ? rawMime : inferred;
    const displayName = name.slice(0, 120);

    let f = await ai.files.upload({ file, config: { mimeType, displayName } });
    const deadline = Date.now() + 1000 * 60 * 4;
    while (f.state === "PROCESSING" && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 3000));
      f = await ai.files.get({ name: f.name! });
    }
    if (f.state !== "ACTIVE") throw new AIError(`Gemini ประมวลผลไฟล์ไม่สำเร็จ (${f.state})`, 502);
    return Response.json({ name: f.name, uri: f.uri, mimeType: f.mimeType ?? mimeType });
  } catch (e) {
    return errorResponse(e);
  }
}
