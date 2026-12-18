"use client";

/**
 * The editor's picture maker (side panel tab "ภาพ AI").
 *   1. say what picture (typed, or a tap on the words on screen at the playhead)
 *   2. who makes it: the free library, Gemini or OpenAI (AI ones only when the server has the key)
 *   3. which look, each shown as a small sample drawn by that same source
 *   4. make it → it lands over the clip at the playhead, selected, ready to move
 * A selected picture can be swapped for a new one in place. Pictures made here stay in the
 * project's media, listed under the button, so any of them can be placed again.
 * One that was being drawn when the page was closed is placed the next time its project is open.
 */
import { useEffect, useMemo, useState } from "react";
import { Check, Copy, Loader2, RefreshCw, X } from "lucide-react";
import { useEditor } from "@/lib/editor/store";
import { aiStatus } from "@/lib/api/ai";
import { LIBRARY_LOOKS, LOOK_NAMES, lookSample, type ImageLook, type ImageSource } from "@/lib/ai/contracts";
import { heldTool, NotHere } from "@/lib/ai/held-tools";
import { creditLine, needsCredit, pictureAsset, pictureBody, requestPicture, type PictureBody } from "@/lib/ai/images";
import { saveProject } from "@/lib/editor/persist";
import { MayClose, ToolStopped } from "@/components/ai/HeldTool";
import type { MediaAsset } from "@/lib/editor/types";
import { addPicture, swapPicture } from "./actions";
import { CreditsNotice, SignInNotice } from "./SignInNotice";
import { useSignedIn } from "@/lib/api/session";
import { cx, fmtTime } from "./ui";

const ALL_LOOKS: ImageLook[] = ["photo-cutout", "cartoon", "3d", "flat-icon", "realistic", "painting"];

const SOURCES: { id: ImageSource; label: string }[] = [
  { id: "library", label: "คลังภาพฟรี" },
  { id: "gemini", label: "Gemini" },
  { id: "openai", label: "OpenAI" },
];

const SOURCE_NOTE: Record<ImageSource, string> = {
  library: "ภาพถ่ายและภาพวาดที่ใช้ได้ฟรี ไม่ใช้โควตา ภาพจากคลังต้องใส่เครดิตใต้โพสต์",
  gemini: "AI วาดใหม่ตามคำที่พิมพ์ ใช้โควตา AI ทุกภาพ ราว 10 วินาทีต่อภาพ",
  openai: "AI วาดใหม่ตามคำที่พิมพ์ ใช้โควตา AI ทุกภาพ ราว 10 วินาทีต่อภาพ",
};

/** the editor remembers its own source: picking Gemini here must not switch on AI pictures for studio runs */
const SOURCE_KEY = "edity:editor-image-source";
const savedSource = (): ImageSource | null => {
  try {
    const v = localStorage.getItem(SOURCE_KEY);
    return v === "library" || v === "gemini" || v === "openai" ? v : null;
  } catch {
    return null;
  }
};

/** one picture as it was asked for, and where it goes */
interface Placing {
  project: string;
  words: string;
  look: ImageLook;
  at: number;
  /** the picture clip it takes the place of */
  swap?: string;
  body: PictureBody;
}
/** makes the picture and puts it on the timeline, whether or not this tab is open */
export const placedPictures = heldTool<Placing>(
  "editor-picture",
  async (p, t) => {
    const here = () => useEditor.getState().project;
    if (here().id !== p.project) throw new NotHere();
    const pic = await requestPicture(p.body, t);
    const id = `ast_${t.id}`;
    // placed and saved just before the page was closed
    if (here().assets.some((a) => a.id === id)) return;
    const asset = await pictureAsset({ ...pic, credit: { ...pic.credit, look: p.look } }, p.words, id);
    // another project was opened meanwhile: it waits until this one is back
    if (here().id !== p.project) throw new NotHere();
    if (p.swap && here().clips.some((c) => c.id === p.swap)) swapPicture(p.swap, asset);
    else addPicture(asset, p.look, p.at);
    await saveProject(here());
  },
  (p) => p.body,
);

/** the state of a picture from last time is below the choices: go to it once */
const bringUp = (el: HTMLElement | null) => el?.scrollIntoView({ block: "nearest" });

const short = (t: string, n = 28) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);

export function AIImageTab() {
  const time = useEditor((s) => s.currentTime);
  const clips = useEditor((s) => s.project.clips);
  const assets = useEditor((s) => s.project.assets);
  const selection = useEditor((s) => s.selection);
  const projectId = useEditor((s) => s.project.id);

  const [ready, setReady] = useState<{ gemini: boolean; openai: boolean } | null>(null);
  const [source, setSource] = useState<ImageSource>("library");
  const [look, setLook] = useState<ImageLook>("photo-cutout");
  const [text, setText] = useState("");
  const busy = placedPictures.useGoing(projectId);
  const stopped = placedPictures.useStopped(projectId);
  const [now, setNow] = useState(0);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const signedIn = useSignedIn();

  // remembered choice: the source picked last time here, if the server can still draw with it
  useEffect(() => {
    let live = true;
    aiStatus()
      .then((s) => {
        if (!live) return;
        const r = { gemini: !!s.images?.gemini, openai: !!s.images?.openai };
        setReady(r);
        const want = savedSource();
        if (want && (want === "library" || r[want])) setSource(want);
      })
      .catch(() => live && setReady({ gemini: false, openai: false }));
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [busy]);

  const looks = source === "library" ? LIBRARY_LOOKS : ALL_LOOKS;
  const activeLook = looks.includes(look) ? look : looks[0];

  // words on screen at the playhead, as one-tap prompts
  const onScreen = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const c of clips) {
      if (c.type !== "text" || time < c.start || time >= c.start + c.duration) continue;
      const t = c.text.replace(/\s+/g, " ").trim();
      if (t.length < 2 || seen.has(t)) continue;
      seen.add(t);
      out.push(t);
    }
    return out.slice(0, 3);
  }, [clips, time]);

  // the selected picture clip, if any, can be swapped in place
  const picked = useMemo(() => {
    const c = clips.find((x) => selection.length === 1 && x.id === selection[0]);
    if (!c || c.type !== "image" || c.fit !== "contain") return null;
    return { clip: c, asset: assets.find((a) => a.id === c.assetId) };
  }, [clips, assets, selection]);

  // pictures made or found for this project, newest first
  const made = useMemo(() => assets.filter((a) => a.kind === "image" && a.credit).reverse(), [assets]);
  const placedCredits = useMemo(() => {
    const used = new Set(clips.filter((c) => c.type === "image").map((c) => (c as { assetId: string }).assetId));
    const lines = assets.filter((a) => used.has(a.id) && needsCredit(a.credit)).map((a) => creditLine(a.credit!));
    return [...new Set(lines)];
  }, [clips, assets]);

  const pickSource = (s: ImageSource) => {
    setSource(s);
    setError("");
    try {
      localStorage.setItem(SOURCE_KEY, s);
    } catch {
      /* private mode: the choice just isn't remembered */
    }
  };

  const make = async (swap: boolean) => {
    const prompt = text.trim() || (swap ? picked?.asset?.credit?.query ?? "" : "");
    if (!prompt) {
      setError("พิมพ์ก่อนว่าอยากได้ภาพอะไร");
      return;
    }
    setError("");
    setNow(Date.now());
    const body = await pictureBody({ source, text: prompt, look: activeLook });
    void placedPictures.begin({ project: projectId, words: prompt, look: activeLook, at: time, ...(swap && picked ? { swap: picked.clip.id } : {}), body }, projectId);
  };

  const copyCredits = async () => {
    try {
      await navigator.clipboard.writeText(placedCredits.join("\n"));
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard blocked: the lines stay visible below */
    }
  };

  const seconds = busy ? Math.max(0, Math.round((now - busy.since) / 1000)) : 0;
  const isAI = source !== "library";

  return (
    <div className="pb-6">
      <div className="px-4 pb-2 pt-4">
        <h2 className="text-sm font-semibold">ภาพประกอบ</h2>
        <p className="mt-0.5 text-xs leading-relaxed text-ed-muted">
          พิมพ์ว่าอยากได้ภาพอะไร ภาพจะวางที่ <span className="tabular-nums text-ed-text">{fmtTime(time)}</span> แล้วลากย้ายได้
        </p>
      </div>

      <div className="space-y-4 px-4">
        <div>
          <label htmlFor="ai-image-text" className="sr-only">
            อยากได้ภาพอะไร
          </label>
          <textarea
            id="ai-image-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !busy) void make(false);
            }}
            rows={2}
            maxLength={200}
            placeholder={picked?.asset?.credit?.query ? `เช่น ${short(picked.asset.credit.query, 24)}` : "เช่น ขวดน้ำหอมสีชมพู, ดอกกุหลาบ"}
            className="w-full resize-none rounded-2xl border border-transparent bg-n-100 px-3.5 py-2.5 text-sm leading-relaxed text-ed-text placeholder:text-n-600 focus:border-ed-accent focus:bg-white focus:outline-none"
          />
          {onScreen.length > 0 && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1">
              <span className="text-xs text-ed-muted">คำบนจอตอนนี้</span>
              {onScreen.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setText(t)}
                  className="max-w-full truncate rounded-full bg-n-100 px-2.5 py-1 text-xs text-ed-text transition-colors hover:bg-n-200"
                >
                  {short(t)}
                </button>
              ))}
            </div>
          )}
        </div>

        <fieldset>
          <legend className="mb-1.5 text-xs font-medium text-ed-muted">ใครหาภาพ</legend>
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-ed-panel-2 p-1" role="radiogroup">
            {SOURCES.map((s) => {
              const off = s.id !== "library" && (ready === null || !ready[s.id]);
              return (
                <button
                  key={s.id}
                  type="button"
                  role="radio"
                  aria-checked={source === s.id}
                  disabled={off}
                  title={off && ready ? `ยังไม่ได้ตั้งค่า ${s.label} บนเซิร์ฟเวอร์` : undefined}
                  onClick={() => pickSource(s.id)}
                  className={cx(
                    "rounded-md px-1 py-1.5 text-xs font-medium transition pointer-coarse:min-h-11",
                    source === s.id ? "bg-white font-medium text-ed-text shadow-knob" : "text-ed-muted hover:text-ed-text",
                    off && "cursor-not-allowed opacity-40 hover:text-ed-muted",
                  )}
                >
                  {s.label}
                </button>
              );
            })}
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-ed-muted">{SOURCE_NOTE[source]}</p>
        </fieldset>

        <fieldset>
          <legend className="mb-1.5 text-xs font-medium text-ed-muted">แนวภาพ</legend>
          <div className="grid grid-cols-3 gap-1.5" role="radiogroup">
            {looks.map((l) => {
              const on = activeLook === l;
              const pic = lookSample(source, l);
              return (
                <button
                  key={l}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setLook(l)}
                  className={cx(
                    "relative overflow-hidden rounded-lg border text-left transition",
                    on ? "border-ed-accent ring-1 ring-ed-accent" : "border-ed-line hover:border-n-400",
                  )}
                >
                  <span className="grid aspect-square place-items-center bg-ed-panel-2">
                    {pic && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={pic} alt="" loading="lazy" className="h-full w-full object-contain" />
                    )}
                  </span>
                  <span className="block truncate px-1.5 py-1 text-xs font-medium text-ed-text">{LOOK_NAMES[l]}</span>
                  {on && (
                    <span className="absolute right-1 top-1 grid h-4 w-4 place-items-center rounded-full bg-ed-accent text-white">
                      <Check size={10} strokeWidth={3} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </fieldset>

        <div className="space-y-1.5">
          {!signedIn ? (
            <SignInNotice what="การทำภาพประกอบ" />
          ) : busy ? (
            <div ref={busy.resumed ? bringUp : undefined} className="flex items-center gap-2 rounded-lg bg-ed-panel-2 px-3 py-2.5 text-xs" role="status">
              <Loader2 size={15} className="shrink-0 animate-spin text-ed-accent motion-reduce:animate-none" />
              <span className="min-w-0 flex-1">
                {busy.resumed ? "กำลังทำภาพที่ค้างไว้ต่อ" : busy.ask.body.mode === "generate" ? "กำลังวาด" : "กำลังหาภาพ"}… <span className="tabular-nums text-ed-muted">{seconds} วิ</span>
                {busy.resumed && <span className="block truncate text-ed-muted">{busy.ask.words}</span>}
                {busy.kept && busy.ask.body.mode === "generate" && <MayClose what="ภาพ" className="!text-xs" />}
              </span>
              <button
                type="button"
                onClick={() => placedPictures.giveUp(projectId)}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-ed-muted hover:bg-n-100 hover:text-ed-text"
              >
                <X size={12} /> ยกเลิก
              </button>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={() => void make(false)}
                className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-full bg-ed-text px-3 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-n-700 active:scale-[0.98]"
              >
                {isAI ? "วาดแล้ววางลงคลิป" : "หาภาพแล้ววางลงคลิป"}
              </button>
              {picked && (
                <button
                  type="button"
                  onClick={() => void make(true)}
                  className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-full bg-n-100 px-3 py-2 text-xs text-ed-text transition-colors hover:bg-n-200"
                >
                  <RefreshCw size={13} />
                  แทนภาพที่เลือกอยู่
                </button>
              )}
            </>
          )}
          {error && <p role="alert" className="text-xs leading-relaxed text-bad">{error}</p>}
          {/* signed out: the notice above the button says what to do */}
          {stopped && signedIn && !busy && (
            <div ref={stopped.resumed ? bringUp : undefined}>
              <ToolStopped small stopped={stopped} asked={stopped.ask.words} onAgain={() => void placedPictures.again(projectId)} onLeave={() => placedPictures.giveUp(projectId)} />
            </div>
          )}
          {signedIn && isAI && <CreditsNotice />}
        </div>
      </div>

      {made.length > 0 && (
        <div className="mx-4 mt-5 border-t border-line-2 pt-4">
          <h3 className="text-xs font-medium text-ed-muted">ภาพในงานนี้ กดเพื่อวางที่ {fmtTime(time)}</h3>
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {made.slice(0, 18).map((a) => (
              <MadeTile key={a.id} asset={a} />
            ))}
          </div>
        </div>
      )}

      {placedCredits.length > 0 && (
        <div className="mx-4 mt-4 rounded-lg bg-ed-panel-2 p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium">เครดิตภาพจากคลัง</p>
            <button
              type="button"
              onClick={() => void copyCredits()}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-ed-muted hover:bg-n-100 hover:text-ed-text"
            >
              {copied ? <Check size={12} /> : <Copy size={12} />}
              {copied ? "คัดลอกแล้ว" : "คัดลอก"}
            </button>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-ed-muted">วางไว้ใต้โพสต์ ตามเงื่อนไขของผู้ถ่ายภาพ</p>
          <ul className="mt-1.5 space-y-1">
            {placedCredits.map((l) => (
              <li key={l} className="text-xs leading-relaxed text-n-700">
                {l}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function MadeTile({ asset }: { asset: MediaAsset }) {
  const ai = !needsCredit(asset.credit);
  return (
    <button
      type="button"
      onClick={() => addPicture(asset, asset.credit?.look)}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("application/x-edity-asset", asset.id);
        e.dataTransfer.setData("application/x-edity-visual", "1");
      }}
      title={asset.credit?.query || asset.name}
      className="group relative overflow-hidden rounded-xl bg-n-100"
    >
      <span className="grid aspect-square place-items-center">
        {asset.thumbnail && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={asset.thumbnail} alt="" className="h-full w-full object-contain" />
        )}
      </span>
      <span className="absolute left-1 top-1 rounded bg-n-900/75 px-1 py-px text-xs font-medium text-white">{ai ? "AI" : "ฟรี"}</span>
    </button>
  );
}
