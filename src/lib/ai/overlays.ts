/**
 * The user's own secondary overlay video clips (B-roll / PiP / split-screen), browser side.
 *
 *   handedOverlays()      which uploaded videos in the project were handed over as secondary overlays
 *   readOverlays()        uploads each clip once to Gemini & runs POST /v1/ai/overlays (cached per asset)
 *
 * What the plan does with them is in settle.ts.
 */
import { MAX_USER_OVERLAYS, type AITier, type OverlayClipInfo } from "./contracts";
import type { MediaAsset, Project } from "../editor/types";
import { mainTrack } from "../editor/ops";
import { blobCache } from "../editor/persist";
import { hasResult, runAI } from "../api/ai";
import { handedOverlay } from "../studio/intake";

export { forPlannerOverlays, settleUserOverlays } from "./settle";

const readCache = new Map<string, OverlayClipInfo>();

/**
 * Secondary video clips handed over in the composer (NOT on the main speaking track).
 */
export function handedOverlays(project: Project): MediaAsset[] {
  const main = mainTrack(project);
  const onMain = new Set(project.clips.filter((c) => c.trackId === main.id && c.type === "video").map((c) => (c as { assetId: string }).assetId));
  const placedByHand = new Set(project.clips.flatMap((c) => (c.type === "video" && c.trackId !== main.id && !c.aiNote ? [c.assetId] : [])));
  return project.assets
    .filter((a) => a.kind === "video" && a.source === "upload" && !onMain.has(a.id) && !placedByHand.has(a.id))
    .filter((a) => !!a.overlay || !!a.userPrompt?.trim() || readCache.has(a.id) || handedOverlay(blobCache.get(a.id)))
    .slice(0, MAX_USER_OVERLAYS);
}

/**
 * Reads secondary overlay clips via Gemini once per asset (kept in cache & on asset.overlay).
 */
export async function readOverlays(
  assets: MediaAsset[],
  uploadAsset: (asset: MediaAsset, signal?: AbortSignal) => Promise<{ uri: string; mimeType: string }>,
  about: string,
  signal?: AbortSignal,
  tier?: AITier,
): Promise<Map<string, OverlayClipInfo>> {
  const out = new Map<string, OverlayClipInfo>();
  const todo: MediaAsset[] = [];
  for (const a of assets) {
    const known = a.overlay ?? readCache.get(a.id);
    if (known) out.set(a.id, known);
    else todo.push(a);
  }
  if (!todo.length) return out;
  await Promise.all(
    todo.map(async (a) => {
      const step = `overlays:${a.id}`;
      // read before the page was closed: the answer is there, the clip need not travel again
      const f = hasResult(step) ? { uri: "", mimeType: "" } : await uploadAsset(a, signal);
      const res = await runAI<{ overlay: OverlayClipInfo }>(
        "overlays",
        {
          file: { uri: f.uri, mimeType: f.mimeType },
          name: a.name,
          duration: a.duration,
          width: a.width,
          height: a.height,
          about: about.slice(0, 400),
          ...(a.userPrompt?.trim() ? { userPrompt: a.userPrompt.trim().slice(0, 300) } : {}),
          ...(tier ? { tier } : {}),
        },
        signal,
        step,
      );
      if (res?.overlay) {
        const up = a.userPrompt?.trim() || res.overlay.userPrompt?.trim() || undefined;
        const merged: OverlayClipInfo = { ...res.overlay, ...(up ? { userPrompt: up } : {}) };
        readCache.set(a.id, merged);
        out.set(a.id, merged);
      }
    }),
  );
  return out;
}
