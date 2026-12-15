/**
 * The user's own pictures, on the browser side.
 *
 *   handedPictures()      which pictures in the project the user gave Edity to place
 *   readPictures()        one batched call that says what each picture shows (POST /v1/ai/pictures);
 *                         the answer is kept on the asset, so planning again reads nothing again
 *   settleUserPictures()  makes the plan use every picture exactly once, or say why not
 *
 * Where a picture sits in the frame is decided later, by the compiler (picture-layout.ts).
 */
import { MAX_USER_PICTURES, type AITier, type EditScript, type PictureInfo, type PlanOp, type UserPicture, type VideoUnderstanding } from "./contracts";
import { LAYOUT_RULES, layoutFor } from "./picture-layout";
import type { MediaAsset, Project } from "../editor/types";
import { blobCache, getBlob } from "../editor/persist";
import { runAI } from "../api/ai";
import { handedOver } from "../studio/intake";

/** what was read this session, by asset id: a run that fails after the read does not pay for it twice */
const readCache = new Map<string, PictureInfo>();

/**
 * The pictures Edity places: the ones handed over in the composer for this clip, and the ones
 * read in an earlier run. A picture the user dropped into the editor's media bin on their own is
 * left alone (reading it costs credits they were not told about there).
 */
export function handedPictures(project: Project): MediaAsset[] {
  const placedByHand = new Set(project.clips.flatMap((c) => (c.type === "image" && !c.aiNote ? [c.assetId] : [])));
  return project.assets
    .filter((a) => a.kind === "image" && a.source === "upload" && !a.credit && !placedByHand.has(a.id))
    .filter((a) => !!a.picture || !!a.userPrompt?.trim() || readCache.has(a.id) || handedOver(blobCache.get(a.id)))
    .slice(0, MAX_USER_PICTURES);
}

/** long side sent to the model; enough to read a screenshot, small enough to keep the request light */
const READ_SIDE = 1024;
/** the API takes 4.2 MB of picture data in one request (the host refuses bodies over 4.5 MB) */
const MAX_REQUEST_CHARS = 3_600_000;

async function encode(asset: MediaAsset, side = READ_SIDE, quality = 0.82): Promise<{ data: string; mimeType: string; width: number; height: number } | null> {
  const blob = blobCache.get(asset.id) ?? (await getBlob(asset.id).catch(() => null)) ?? (await fetch(asset.url).then((r) => (r.ok ? r.blob() : null)).catch(() => null));
  if (!blob) return null;
  const bmp = await createImageBitmap(blob).catch(() => null);
  if (!bmp) return null;
  const k = Math.min(1, side / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * k)),
    h = Math.max(1, Math.round(bmp.height * k));
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const g = cv.getContext("2d");
  if (!g) return null;
  // JPEG has no transparency: a cut-out is read on white, not on black
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, w, h);
  g.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const url = cv.toDataURL("image/jpeg", quality);
  return { data: url.slice(url.indexOf(",") + 1), mimeType: "image/jpeg", width: asset.width ?? w, height: asset.height ?? h };
}

/**
 * Reads the pictures that have not been read yet and returns every picture's notes by asset id.
 * Costs credits once per picture (its own line in the ledger: kind "pictures").
 */
export async function readPictures(assets: MediaAsset[], about: string, signal?: AbortSignal, tier?: AITier): Promise<Map<string, PictureInfo>> {
  const out = new Map<string, PictureInfo>();
  const todo: MediaAsset[] = [];
  for (const a of assets) {
    const known = a.picture ?? readCache.get(a.id);
    if (known) out.set(a.id, known);
    else todo.push(a);
  }
  if (!todo.length) return out;
  type Sent = { a: MediaAsset; img: NonNullable<Awaited<ReturnType<typeof encode>>> };
  const all = async (side?: number, quality?: number) => (await Promise.all(todo.map(async (a) => ({ a, img: await encode(a, side, quality) })))).filter((x): x is Sent => !!x.img);
  let encoded = await all();
  // very detailed pictures can add up past what one request may carry: send them smaller
  if (encoded.reduce((n, x) => n + x.img.data.length, 0) > MAX_REQUEST_CHARS) encoded = await all(768, 0.72);
  if (!encoded.length) return out;
  const res = await runAI<{ pictures: (PictureInfo & { id: string; read: boolean })[] }>(
    "pictures",
    {
      pictures: encoded.map(({ a, img }) => ({
        id: a.id,
        name: a.name,
        width: img.width,
        height: img.height,
        data: img.data,
        mimeType: img.mimeType,
        ...(a.userPrompt?.trim() ? { userPrompt: a.userPrompt.trim().slice(0, 300) } : {}),
      })),
      about: about.slice(0, 400),
      ...(tier ? { tier } : {}),
    },
    signal,
  );
  for (const p of res.pictures ?? []) {
    const match = encoded.find((e) => e.a.id === p.id);
    if (!match) continue;
    const up = match.a.userPrompt?.trim() || p.userPrompt?.trim() || undefined;
    const info: PictureInfo = {
      description: p.description,
      shows: p.shows,
      text: p.text,
      kind: p.kind,
      orientation: p.orientation,
      readsSmall: p.readsSmall,
      focusX: p.focusX,
      focusY: p.focusY,
      ...(up ? { userPrompt: up } : {}),
    };
    readCache.set(p.id, info);
    out.set(p.id, info);
  }
  return out;
}

/** the pictures as the planner sees them (the crop focus stays with the compiler) */
export function forPlanner(assets: MediaAsset[], notes: Map<string, PictureInfo>): (Omit<UserPicture, "focusX" | "focusY">)[] {
  return assets.flatMap((a) => {
    const n = notes.get(a.id) ?? a.picture;
    const up = a.userPrompt?.trim() || n?.userPrompt?.trim() || undefined;
    if (!n) return [];
    return [
      {
        id: a.id,
        name: a.name,
        width: a.width ?? 0,
        height: a.height ?? 0,
        description: n.description,
        shows: n.shows,
        text: n.text,
        kind: n.kind,
        orientation: n.orientation,
        readsSmall: n.readsSmall,
        ...(up ? { userPrompt: up } : {}),
      },
    ];
  });
}

/** Thai has no spaces between words: compare by pairs of letters */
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
  // how much of the spoken line is found in the picture's notes
  return both / B.size;
}

const isOwn = (o: PlanOp) => o.tool === "image" && !!o.pictureId;
const spanOf = (o: PlanOp) => ({ start: Math.min(o.start, o.end ?? o.start), end: Math.max(o.end ?? o.start + 2, o.start + 0.5) });

/**
 * Makes the plan keep its promise about the user's pictures. After this:
 *   - every picture is in exactly one image op, or in `skippedPictures` with a reason
 *     (a picture the plan forgot is put where its notes best match what is being said,
 *      or, with no match, in a kept stretch away from the other pictures)
 *   - an op that names a picture that does not exist is gone
 *   - a found or drawn picture planned for the same moment as one of the user's is gone
 *   - each reason for leaving a picture out is in the summary the user reads
 */
export function settleUserPictures(input: EditScript, pictures: { id: string; name: string; info?: PictureInfo }[], understanding: VideoUnderstanding | null): { script: EditScript; added: number; dropped: number } {
  if (!pictures.length) return { script: input, added: 0, dropped: 0 };
  const byId = new Map(pictures.map((p) => [p.id, p]));
  const seen = new Set<string>();
  let dropped = 0;
  let ops: PlanOp[] = [];
  for (const op of input.ops ?? []) {
    if (!isOwn(op)) {
      ops.push(op);
      continue;
    }
    const pic = byId.get(op.pictureId!);
    if (!pic || seen.has(pic.id)) {
      dropped++;
      continue;
    }
    seen.add(pic.id);
    ops.push({ ...op, imageAssetId: pic.id, layout: layoutFor(op.layout, pic.info), imageQuery: undefined, imagePrompt: undefined });
  }

  const reasons = new Map<string, string>();
  for (const s of input.skippedPictures ?? []) {
    const reason = (s?.reason ?? "").trim();
    // a picture the creator wrote a note for was asked for: the plan may not leave it out
    if (s && byId.has(s.pictureId) && !seen.has(s.pictureId) && reason && !byId.get(s.pictureId)!.info?.userPrompt?.trim()) reasons.set(s.pictureId, reason);
  }

  // pictures the plan neither placed nor explained: place them here
  let added = 0;
  let spread = 0;
  const kept = (input.segments ?? []).filter((g) => g.to > g.from);
  const unmatched = pictures.filter((p) => !seen.has(p.id) && !reasons.has(p.id)).length;
  for (const pic of pictures) {
    if (seen.has(pic.id) || reasons.has(pic.id) || !kept.length) continue;
    const layout = layoutFor(undefined, pic.info);
    const seconds = LAYOUT_RULES[layout].seconds;
    const taken = ops.filter(isOwn).map((o) => ({ assetId: o.assetId, ...spanOf(o) }));
    const free = (assetId: string, start: number) => !taken.some((t) => t.assetId === assetId && start < t.end + 0.3 && start + seconds > t.start - 0.3);
    const inKept = (assetId: string, t: number) => kept.some((g) => g.assetId === assetId && t >= g.from - 0.05 && t <= g.to - 0.4);
    // 1) the spoken line the creator's note matches best, then the line the picture's own notes match best
    const asked = pic.info?.userPrompt?.trim() ?? "";
    const notes = pic.info ? `${pic.info.text} ${pic.info.description} ${pic.info.shows}` : "";
    let best: { assetId: string; start: number; score: number } | null = null;
    for (const [words, floor] of [
      [asked, 0.22],
      [notes, 0.34],
    ] as const) {
      if (best || !words.trim()) continue;
      for (const u of understanding ?? [])
        for (const line of u.transcript ?? []) {
          const score = alike(words, line.text);
          if (score >= floor && (!best || score > best.score) && inKept(u.assetId, line.start) && free(u.assetId, line.start)) best = { assetId: u.assetId, start: line.start, score };
        }
    }
    // 2) otherwise spread them over the clip: the n-th unmatched picture near n/(count+1) of the kept time,
    //    at the start of a kept stretch (a cut is where a picture comes in most naturally), never on the opening hook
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
      reasons.set(pic.id, "คลิปสั้นเกินกว่าจะใส่รูปนี้เพิ่มได้");
      continue;
    }
    seen.add(pic.id);
    added++;
    ops.push({ tool: "image", why: `รูปของคุณ: ${pic.info?.description ?? pic.name}`, timeRef: "source", assetId: best.assetId, start: best.start, end: best.start + seconds, pictureId: pic.id, imageAssetId: pic.id, layout });
  }

  // the user's pictures win the moment over found or drawn ones
  const mine = ops.filter(isOwn).map((o) => ({ ref: o.timeRef, assetId: o.assetId, ...spanOf(o) }));
  ops = ops.filter((o) => {
    if (o.tool !== "image" || isOwn(o)) return true;
    const s = spanOf(o);
    const clash = mine.some((m) => m.ref === o.timeRef && m.assetId === o.assetId && s.start < m.end && s.end > m.start);
    if (clash) dropped++;
    return !clash;
  });

  const skippedPictures = [...reasons].map(([pictureId, reason]) => ({ pictureId, reason }));
  const said = skippedPictures.map((s) => `ไม่ได้ใส่รูป “${byId.get(s.pictureId)!.info?.description || byId.get(s.pictureId)!.name}” เพราะ${s.reason.replace(/^เพราะ/, "")}`);
  const summary = said.length ? `${(input.summary ?? "").trim()} ${said.join(" ")}`.trim() : input.summary;
  return { script: { ...input, ops, summary, skippedPictures }, added, dropped };
}
