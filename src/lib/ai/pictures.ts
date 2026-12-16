/**
 * The user's own pictures, on the browser side.
 *
 *   handedPictures()      which pictures in the project the user gave Edity to place
 *   readPictures()        one batched call that says what each picture shows (POST /v1/ai/pictures);
 *                         the answer is kept on the asset, so planning again reads nothing again
 *
 * What the plan does with them is in settle.ts; where a picture sits in the frame is decided
 * later, by the compiler (picture-layout.ts).
 */
import { MAX_USER_PICTURES, type AITier, type PictureInfo } from "./contracts";
import type { MediaAsset, Project } from "../editor/types";
import { blobCache, getBlob } from "../editor/persist";
import { runAI } from "../api/ai";
import { handedOver } from "../studio/intake";

export { forPlanner, settleUserPictures } from "./settle";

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
