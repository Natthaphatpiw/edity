/**
 * The user's own secondary overlay video clips (B-roll / PiP / split-screen), browser side.
 *
 *   handedOverlays()      which uploaded videos in the project were handed over as secondary overlays
 *   readOverlays()        uploads each clip once to Gemini & runs POST /v1/ai/overlays (cached per asset)
 *   forPlannerOverlays()  compact summaries passed to clarify / plan / review
 *   settleUserOverlays()  guarantees every secondary clip is placed cleanly or explained in skippedOverlays
 */
import {
  MAX_USER_OVERLAYS,
  OVERLAY_LAYOUTS,
  type AITier,
  type EditScript,
  type OverlayClipInfo,
  type OverlayLayout,
  type PlanOp,
  type UserOverlay,
  type VideoUnderstanding,
} from "./contracts";
import type { MediaAsset, Project } from "../editor/types";
import { mainTrack } from "../editor/ops";
import { blobCache } from "../editor/persist";
import { runAI } from "../api/ai";
import { handedOverlay } from "../studio/intake";

const readCache = new Map<string, OverlayClipInfo>();

const isOverlayLayout = (v: unknown): v is OverlayLayout => typeof v === "string" && (OVERLAY_LAYOUTS as readonly string[]).includes(v);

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
      const f = await uploadAsset(a, signal);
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

export function forPlannerOverlays(assets: MediaAsset[], notes: Map<string, OverlayClipInfo>): UserOverlay[] {
  return assets.flatMap((a) => {
    const n = notes.get(a.id) ?? a.overlay;
    const up = a.userPrompt?.trim() || n?.userPrompt?.trim() || undefined;
    if (!n) {
      return [
        {
          id: a.id,
          name: a.name,
          duration: a.duration,
          width: a.width ?? 0,
          height: a.height ?? 0,
          description: a.name.replace(/\.[^.]+$/, "").slice(0, 60),
          shows: "",
          bestStart: 0,
          bestEnd: Math.min(a.duration || 4, 4),
          orientation: (a.width ?? 0) > (a.height ?? 0) * 1.15 ? "landscape" : (a.height ?? 0) > (a.width ?? 0) * 1.15 ? "portrait" : "square",
          suggestedPlacement: "pip",
          suggestedMoment: "",
          ...(up ? { userPrompt: up } : {}),
        },
      ];
    }
    return [{ id: a.id, name: a.name, duration: a.duration, width: a.width ?? 0, height: a.height ?? 0, ...n, ...(up ? { userPrompt: up } : {}) }];
  });
}

function alike(a: string, b: string): number {
  const grams = (s: string) => {
    const t = s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
    const set = new Set<string>();
    for (let i = 0; i < t.length - 1; i++) set.add(t.slice(i, i + 2));
    return set;
  };
  const A = grams(a),
    B = grams(b);
  if (!A.size || !B.size) return 0;
  let both = 0;
  for (const g of A) if (B.has(g)) both++;
  return both / B.size;
}

const isUserOverlayOp = (o: PlanOp) => o.tool === "overlay" && !!o.overlayId;
const spanOf = (o: PlanOp) => ({ start: Math.min(o.start, o.end ?? o.start), end: Math.max(o.end ?? o.start + 3, o.start + 0.8) });

/**
 * Ensures every handed secondary video clip is placed (with valid clipFrom..clipTo) or explained in skippedOverlays.
 */
/** the placement a creator's note asks for: "เต็มจอ" cutaway, "แบ่งครึ่ง" split, "มุมจอ" pip */
function overlayModeFromWords(note?: string): OverlayLayout | undefined {
  const t = (note ?? "").toLowerCase();
  if (/แบ่งครึ่ง|บน.?ล่าง|split/.test(t)) return "split";
  if (/เต็มจอ|สลับ|cutaway|b-?roll/.test(t)) return "cutaway";
  if (/มุมจอ|จอเล็ก|ซ้อน|pip|กรอบเล็ก/.test(t)) return "pip";
  return undefined;
}

export function settleUserOverlays(
  input: EditScript,
  overlays: { id: string; name: string; duration: number; info?: OverlayClipInfo }[],
  understanding: VideoUnderstanding | null,
): { script: EditScript; added: number; dropped: number } {
  if (!overlays.length) return { script: input, added: 0, dropped: 0 };
  const byId = new Map(overlays.map((o) => [o.id, o]));
  const placed = new Set<string>();
  let dropped = 0;
  const ops: PlanOp[] = [];
  for (const op of input.ops ?? []) {
    if (!isUserOverlayOp(op)) {
      ops.push(op);
      continue;
    }
    const ov = byId.get(op.overlayId!);
    if (!ov) {
      dropped++;
      continue;
    }
    placed.add(ov.id);
    const mode: OverlayLayout = isOverlayLayout(op.overlayMode) ? op.overlayMode : (ov.info?.suggestedPlacement ?? "pip");
    const maxD = Math.max(0.5, ov.duration || 4);
    const from = typeof op.clipFrom === "number" && Number.isFinite(op.clipFrom) ? Math.max(0, Math.min(maxD - 0.5, op.clipFrom)) : Math.max(0, Math.min(maxD - 0.5, ov.info?.bestStart ?? 0));
    const defaultTo = Math.min(maxD, Math.max(from + 2, ov.info?.bestEnd ?? from + 4));
    const to = typeof op.clipTo === "number" && Number.isFinite(op.clipTo) && op.clipTo > from + 0.4 ? Math.min(maxD, op.clipTo) : defaultTo;
    ops.push({ ...op, overlayMode: mode, clipFrom: from, clipTo: to, muteOverlay: op.muteOverlay !== false });
  }

  const reasons = new Map<string, string>();
  for (const s of input.skippedOverlays ?? []) {
    const reason = (s?.reason ?? "").trim();
    // a clip the creator wrote a note for was asked for: the plan may not leave it out
    if (s && byId.has(s.overlayId) && !placed.has(s.overlayId) && reason && !byId.get(s.overlayId)!.info?.userPrompt?.trim()) reasons.set(s.overlayId, reason);
  }

  let added = 0;
  let spread = 0;
  const kept = (input.segments ?? []).filter((g) => g.to > g.from);
  const unmatched = overlays.filter((o) => !placed.has(o.id) && !reasons.has(o.id)).length;
  for (const ov of overlays) {
    if (placed.has(ov.id) || reasons.has(ov.id) || !kept.length) continue;
    const mode: OverlayLayout = overlayModeFromWords(ov.info?.userPrompt) ?? ov.info?.suggestedPlacement ?? "pip";
    const maxD = Math.max(1, ov.duration || 4);
    const clipFrom = Math.max(0, Math.min(maxD - 0.8, ov.info?.bestStart ?? 0));
    const clipTo = Math.min(maxD, Math.max(clipFrom + 2.5, ov.info?.bestEnd ?? clipFrom + 4));
    const seconds = Math.min(5, Math.max(2, clipTo - clipFrom));
    const taken = ops.filter(isUserOverlayOp).map((o) => ({ assetId: o.assetId, ...spanOf(o) }));
    const free = (assetId: string, start: number) => !taken.some((t) => t.assetId === assetId && start < t.end + 0.4 && start + seconds > t.start - 0.4);
    const inKept = (assetId: string, t: number) => kept.some((g) => g.assetId === assetId && t >= g.from - 0.05 && t <= g.to - 0.5);
    // the spoken line the creator's note matches best, then the line the clip's own notes match best
    const asked = ov.info?.userPrompt?.trim() ?? "";
    const notes = ov.info ? `${ov.info.description} ${ov.info.shows} ${ov.info.suggestedMoment}` : "";
    let best: { assetId: string; start: number; score: number } | null = null;
    for (const [words, floor] of [
      [asked, 0.22],
      [notes, 0.3],
    ] as const) {
      if (best || !words.trim()) continue;
      for (const u of understanding ?? []) {
        for (const line of u.transcript ?? []) {
          const score = alike(words, line.text);
          if (score >= floor && (!best || score > best.score) && inKept(u.assetId, line.start) && free(u.assetId, line.start)) {
            best = { assetId: u.assetId, start: line.start, score };
          }
        }
      }
    }
    if (!best) {
      spread++;
      const total = kept.reduce((s, g) => s + (g.to - g.from), 0);
      const target = (total * spread) / (unmatched + 1);
      let near = Infinity,
        at = 0;
      for (const g of kept) {
        const start = g.from + Math.min(0.4, (g.to - g.from) / 4);
        const d = Math.abs(at - target) + (at < Math.min(2.5, total / 4) ? 1000 : 0);
        at += g.to - g.from;
        if (!free(g.assetId, start) || d >= near) continue;
        near = d;
        best = { assetId: g.assetId, start, score: 0 };
      }
    }
    if (!best) {
      reasons.set(ov.id, "คลิปสั้นเกินกว่าจะใส่คลิปรองนี้เพิ่มได้");
      continue;
    }
    placed.add(ov.id);
    added++;
    ops.push({
      tool: "overlay",
      why: `คลิปเสริมของคุณ: ${ov.info?.description ?? ov.name}`,
      timeRef: "source",
      assetId: best.assetId,
      start: best.start,
      end: best.start + seconds,
      overlayId: ov.id,
      overlayMode: mode,
      clipFrom,
      clipTo,
      muteOverlay: true,
    });
  }

  const skippedOverlays = [...reasons].map(([overlayId, reason]) => ({ overlayId, reason }));
  const said = skippedOverlays.map((s) => `ไม่ได้ใส่คลิปรอง “${byId.get(s.overlayId)!.info?.description || byId.get(s.overlayId)!.name}” เพราะ${s.reason.replace(/^เพราะ/, "")}`);
  const summary = said.length ? `${(input.summary ?? "").trim()} ${said.join(" ")}`.trim() : input.summary;
  return { script: { ...input, ops, summary, skippedOverlays }, added, dropped };
}
