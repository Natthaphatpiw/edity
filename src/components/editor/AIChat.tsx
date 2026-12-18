"use client";

/**
 * The conversation with น้อง Edity: type what the clip needs, answer its questions, see what
 * it changed. Lives inside the helper's chat window (assistant/ChatWindow.tsx).
 *
 * While it works this shows one line and one bar. What the work consists of is not shown.
 */
import { useEffect, useRef, useState, type RefObject } from "react";
import { ArrowUp, Lightbulb, MousePointerClick, Palette, Square, SquarePen, TriangleAlert, Undo2, X } from "lucide-react";
import { useEditor } from "@/lib/editor/store";
import { useAssistant } from "@/lib/editor/assistant-store";
import { resetAIMemory, type AIRunResult, type StepId, type StepState } from "@/lib/ai/pipeline-client";
import { clearChat, goOn, sendToAI, skipClarifyWithDefaults, startOver, stopAI, submitClarify, useAIChat, type ChatMsg } from "@/lib/ai/chat-store";
import { look, type RunView } from "@/lib/ai/held-runs";
import { HELD_WORDS } from "@/components/ai/HeldRuns";
import { ClarifyCards } from "@/components/ai/ClarifyCards";
import { DEFAULT_AI_TIER, STYLE_PRESETS, type AITier, type StylePreset } from "@/lib/ai/contracts";
import type { Clip } from "@/lib/editor/types";
import { Mascot } from "@/components/mascot/Mascot";
import { useEasedProgress } from "@/components/mascot/Waiting";
import { cn } from "@/lib/util/format";
import { CreditsNotice, SignInNotice } from "./SignInNotice";
import { useSignedIn } from "@/lib/api/session";
import { takeChat } from "@/lib/studio/handoff";
import { press } from "@/components/ui/Button";

const FIRST_PROMPTS = [
  "ตัดต่อคลิปรีวิวน้ำหอมอันนี้ให้ดูน่าสนใจหน่อย สำหรับกลุ่มวัยรุ่นที่ชอบน้ำหอม",
  "ทำเป็นคลิปขายของ TikTok Shop ยาวไม่เกิน 45 วิ มีราคาและปุ่มกดตะกร้า",
  "ตัดช่วงเงียบกับคำว่า เอ่อ อ่า ออก ใส่ซับให้ครบ เน้นคำสำคัญ",
  "ทำเวอร์ชัน Lemon8 มินิมอล โทนพาสเทล เพลงชิล ๆ",
];

const FIX_PROMPTS = ["เฮดไลน์ให้เล็กลงหน่อย แล้วขยับมาตรงกลาง", "ซับทั้งหมดใหญ่ขึ้นอีกนิด", "เพลงเบาลงหน่อย", "ใส่เสียงวิบวับตอนโชว์ขวด", "ขอสั้นลงเหลือ 30 วิ"];

const STYLE_CHIPS: { id: StylePreset; label: string }[] = [
  { id: "kol-review", label: "ป้ายยา KOL" },
  { id: "beauty-glam", label: "บิวตี้/น้ำหอม" },
  { id: "teen-fast", label: "วัยรุ่นเร็วปัง" },
  { id: "tiktok-shop", label: "ขายของ" },
  { id: "honest-review", label: "รีวิวจริงใจ" },
  { id: "lemon8-minimal", label: "Lemon8 มินิมอล" },
];

const WEIGHTS: Partial<Record<StepId, number>> = { signals: 6, refine: 12, analyze: 40, clarify: 12, plan: 15, review: 10, apply: 5, revise: 70 };

function clipLabel(c: Clip) {
  switch (c.type) {
    case "text":
      return `ข้อความ “${c.text.length > 22 ? c.text.slice(0, 22) + "…" : c.text}”`;
    case "sticker":
      return `สติกเกอร์ ${c.emoji}`;
    case "effect":
      return `เอฟเฟกต์ ${c.effect}`;
    case "audio":
      return c.role === "music" ? "เพลง" : c.role === "sfx" ? "เสียงเอฟเฟกต์" : "เสียง";
    case "video":
      return "คลิปวิดีโอ";
    case "image":
      return "รูปภาพ";
  }
}

/** how far along the work is, 0…1, from what has been reported so far */
function progressOf(steps: StepState[]): number {
  const total = steps.reduce((s, x) => s + (WEIGHTS[x.id] ?? 0), 0) || 1;
  const done = steps.reduce((s, x) => {
    const w = WEIGHTS[x.id] ?? 0;
    if (x.status === "done" || x.status === "skipped") return s + w;
    if (x.status === "running") return s + w * (x.progress ? 0.15 + (0.85 * x.progress.done) / Math.max(1, x.progress.total) : 0.4);
    return s;
  }, 0);
  return done / total;
}

const chip = "rounded-full border px-3 py-1.5 text-left text-xs leading-snug transition-colors pointer-coarse:min-h-11 max-sm:px-3.5";
const tool = "grid h-9 w-10 place-items-center rounded-full text-ink-2 transition-colors hover:bg-n-200/70 hover:text-ink disabled:pointer-events-none disabled:opacity-40 pointer-coarse:h-11 sm:w-9";
const mini = "inline-flex min-h-9 pointer-coarse:min-h-11 items-center gap-1.5 rounded-full border border-line bg-white px-3 text-xs font-medium text-ink transition-colors hover:border-n-400 disabled:opacity-40";

export function AIChat({ inputRef }: { inputRef?: RefObject<HTMLTextAreaElement | null> }) {
  const msgs = useAIChat((s) => s.msgs);
  const busy = useAIChat((s) => s.busy);
  const pendingClarify = useAIChat((s) => s.pendingClarify);
  const [input, setInput] = useState("");
  const [style, setStyle] = useState<StylePreset | null>(null);
  const [tier, setTier] = useState<AITier>(DEFAULT_AI_TIER);
  const [showStyles, setShowStyles] = useState(false);
  const [showIdeas, setShowIdeas] = useState(true);
  const listRef = useRef<HTMLDivElement>(null);
  const hasVideo = useEditor((s) => s.project.assets.some((a) => a.kind === "video"));
  const edited = useEditor((s) => s.project.clips.some((c) => c.aiNote));
  const selection = useEditor((s) => s.selection);
  const clips = useEditor((s) => s.project.clips);
  const selected = selection.length === 1 ? clips.find((c) => c.id === selection[0]) : undefined;
  const signedIn = useSignedIn();
  const tipsOff = useAssistant((s) => s.tipsOff);

  // a client's comments brought from a review room: in the box, ready to read through and send
  useEffect(() => {
    const t = setTimeout(() => {
      const given = takeChat();
      if (!given) return;
      setInput(given);
      useAssistant.getState().setOpen(true);
    });
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    // questions are read from the first one; anything else from the newest line
    const ask = list.querySelector<HTMLElement>("[data-questions]");
    const top = ask ? list.scrollTop + ask.getBoundingClientRect().top - list.getBoundingClientRect().top - 12 : list.scrollHeight;
    list.scrollTo({ top, behavior: "smooth" });
  }, [msgs, pendingClarify]);

  const send = async (text: string) => {
    if (!text.trim() || busy) return;
    const prompt = style && !edited ? `${text}\n(สไตล์ที่เลือก: ${style} — ${STYLE_PRESETS[style]})` : text;
    setInput("");
    try {
      await sendToAI(text, { prompt, tier, context: selected ? clipLabel(selected) : undefined, selection });
    } catch {
      /* the error is shown in the message */
    }
  };

  const suggestions = edited ? FIX_PROMPTS : FIRST_PROMPTS;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div ref={listRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4">
        {msgs.length === 0 && (
          <div className="mr-6 rounded-2xl rounded-tl-md bg-n-50 px-3.5 py-3 text-sm leading-[1.65] text-ink">
            <p className="font-semibold">{edited ? "อยากแก้ตรงไหน บอกได้เลย" : "อยากได้คลิปแบบไหน บอกได้เลย"}</p>
            <p className="mt-1 text-sm text-ink-2">
              {edited
                ? "พิมพ์เหมือนบอกคนตัดต่อ เช่น “ตัวหนังสือคำว่า … ให้เล็กลงแล้วขยับมาตรงกลาง” หรือคลิกเลือกชิ้นบนจอก่อนแล้วค่อยพิมพ์สั่ง"
                : "พิมพ์เป็นภาษาธรรมดา น้อง Edity จะตัดต่อลงไทม์ไลน์ให้ แก้ต่อเองได้ทุกชิ้น และกดย้อนกลับได้ตลอด"}
            </p>
            {!hasVideo && <p className="mt-2 rounded-lg bg-warn-tint px-2.5 py-1.5 text-sm text-warn">อัปโหลดวิดีโอที่แท็บ “สื่อ” ก่อนนะ</p>}
          </div>
        )}

        {msgs.map((m) =>
          m.role === "user" ? (
            <div key={m.id} className="ml-8 space-y-1">
              {m.context && <p className="text-right text-xs text-ink-2">อ้างถึง: {m.context}</p>}
              <div className="ml-auto w-fit max-w-full break-words rounded-2xl rounded-tr-md bg-note-sky px-3.5 py-2 text-sm leading-[1.6] text-sky-ink">{m.text}</div>
            </div>
          ) : (
            <AssistantMessage key={m.id} m={m} waiting={!!pendingClarify} />
          ),
        )}

        {pendingClarify && (
          <div data-questions className="-mx-2">
            <ClarifyCards request={pendingClarify} theme="light" onSubmit={submitClarify} onSkip={skipClarifyWithDefaults} />
          </div>
        )}

        {!busy && showIdeas && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {suggestions.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => {
                  setInput(q);
                  inputRef?.current?.focus();
                }}
                className={cn(chip, "border-line bg-white text-ink-2 hover:border-n-400 hover:text-ink")}
              >
                {q}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-line-2 px-3 pb-3 pt-2.5">
        {!edited && showStyles && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {STYLE_CHIPS.map((s) => (
              <button
                key={s.id}
                type="button"
                title={STYLE_PRESETS[s.id]}
                aria-pressed={style === s.id}
                onClick={() => setStyle((cur) => (cur === s.id ? null : s.id))}
                className={cn(chip, style === s.id ? "border-ink bg-ink font-medium text-white" : "border-line bg-white text-ink-2 hover:border-n-400 hover:text-ink")}
              >
                {s.label}
              </button>
            ))}
          </div>
        )}
        {selected && (
          <div className="mb-2 flex items-center gap-1.5 rounded-xl bg-note-sky py-1 pl-3 pr-1 text-xs text-sky-ink">
            <MousePointerClick size={14} className="shrink-0" />
            <span className="min-w-0 flex-1 truncate">กำลังเลือก: {clipLabel(selected)}</span>
            <button type="button" aria-label="ยกเลิกการเลือก" onClick={() => useEditor.getState().select([])} className="grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-white/70">
              <X size={14} />
            </button>
          </div>
        )}
        {!signedIn ? <SignInNotice what="ผู้ช่วย AI" /> : <CreditsNotice />}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send(input);
          }}
          className="rounded-3xl bg-n-50 p-1.5 has-[textarea:focus-visible]:shadow-[0_0_0_5px_var(--sky-2)] has-[textarea:focus-visible]:outline-2 has-[textarea:focus-visible]:outline-offset-2 has-[textarea:focus-visible]:outline-ink"
        >
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void send(input);
              }
            }}
            rows={2}
            placeholder={edited ? "อยากแก้อะไร พิมพ์บอกได้เลย" : "พิมพ์สิ่งที่อยากได้ เช่น ตัดคลิปรีวิวน้ำหอมให้น่าสนใจสำหรับวัยรุ่น"}
            aria-label="ข้อความถึงน้อง Edity"
            className="block max-h-40 min-h-[52px] w-full resize-none bg-transparent px-2.5 pb-1 pt-2 text-sm leading-[1.55] text-ink shadow-none outline-none placeholder:text-muted focus-visible:shadow-none! focus-visible:outline-none!"
          />
          <div className="flex items-center gap-0.5 pl-0.5">
            {!edited && (
              <button type="button" onClick={() => setShowStyles((v) => !v)} aria-pressed={showStyles} aria-label="เลือกแนวคลิป" title="เลือกแนวคลิป" className={cn(tool, (showStyles || style) && "bg-ink text-white")}>
                <Palette size={17} />
              </button>
            )}
            <button type="button" onClick={() => setShowIdeas((v) => !v)} aria-pressed={showIdeas} aria-label="ตัวอย่างคำสั่ง" title="ตัวอย่างคำสั่ง" className={cn(tool, showIdeas && "text-ink")}>
              <Lightbulb size={17} />
            </button>
            <button
              type="button"
              disabled={busy || msgs.length === 0}
              onClick={() => {
                resetAIMemory();
                clearChat();
              }}
              aria-label="เริ่มแชตใหม่"
              title="เริ่มแชตใหม่"
              className={tool}
            >
              <SquarePen size={17} />
            </button>
            <div className="ml-1 flex rounded-full border border-line bg-white p-0.5 text-xs" role="radiogroup" aria-label="โหมดตัดต่อ">
              {(
                [
                  ["pro", "โปร", "ละเอียดระดับโปร ดูคลิปและตรวจงานครบทุกขั้น"],
                  ["balanced", "สมดุล", "สมดุล ไวและประหยัดเครดิตลงราว 30%"],
                ] as const
              ).map(([v, label, title]) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={tier === v}
                  disabled={busy}
                  title={title}
                  onClick={() => setTier(v)}
                  className={cn(
                    "rounded-full px-2 py-0.5 transition-colors disabled:opacity-40",
                    tier === v ? "bg-ink font-semibold text-white" : "text-ink-2 hover:text-ink",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            <span className="ml-1 hidden min-w-0 flex-1 truncate text-xs text-muted sm:block">Enter ส่ง</span>
            {busy ? (
              <button type="button" onClick={stopAI} aria-label="หยุด" title="หยุด" className="ml-auto grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink text-white transition-colors hover:bg-n-700">
                <Square size={14} fill="currentColor" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                aria-label="ส่ง"
                title="ส่ง"
                className={cn("ml-auto grid h-10 w-10 shrink-0 place-items-center rounded-full bg-sky-deep text-white hover:bg-sky-ink disabled:opacity-30", press)}
              >
                <ArrowUp size={18} strokeWidth={2.5} />
              </button>
            )}
          </div>
        </form>
        {tipsOff && (
          <button type="button" onClick={() => useAssistant.getState().setTipsOff(false)} className="mt-2 inline-flex items-center text-xs text-ink-2 underline underline-offset-2 hover:text-ink pointer-coarse:min-h-11">
            เปิดเกร็ดจากน้อง Edity อีกครั้ง
          </button>
        )}
      </div>
    </div>
  );
}

function AssistantMessage({ m, waiting }: { m: Extract<ChatMsg, { role: "assistant" }>; waiting: boolean }) {
  const undo = useEditor((s) => s.undo);
  const busy = useAIChat((s) => s.busy);
  const kept = useAIChat((s) => s.held);
  const r: AIRunResult | undefined = m.result;
  // one line and one bar while it works; held still while a question is waiting for an answer
  const shown = useEasedProgress(progressOf(m.steps), !m.done && !waiting, m.id);
  const pct = Math.min(99, Math.round(shown * 100));

  return (
    <div className="mr-6 rounded-2xl rounded-tl-md bg-n-50 px-3.5 py-3 text-sm leading-[1.65] text-ink">
      {!m.done && (
        <div className="flex items-center gap-3">
          <Mascot size={44} action={waiting ? "idle" : "think"} className="shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-medium">{waiting ? "ขอถามก่อนสักนิด ตอบด้านล่างได้เลย" : m.resumed ? "กำลังทำต่อจากที่ค้างไว้" : "กำลังทำตามที่ขอ"}</span>
              {!waiting && <span className="tnum text-xs text-ink-2">{pct}%</span>}
            </div>
            {!waiting && (
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-n-200" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="ความคืบหน้า">
                <div className="h-full origin-left rounded-full bg-sky-deep transition-transform duration-300 ease-out motion-reduce:transition-none" style={{ transform: `scaleX(${Math.max(0.03, shown)})` }} />
              </div>
            )}
            {!waiting && kept && <p className="mt-1.5 text-xs text-ink-2">ปิดหน้านี้ไปก่อนได้ กลับมาแล้วทำต่อให้</p>}
          </div>
        </div>
      )}

      {m.error && (
        <p className="mt-2 flex gap-2 rounded-xl bg-bad-tint px-3 py-2 text-sm text-bad first:mt-0">
          <TriangleAlert size={15} className="mt-1 shrink-0" />
          <span className="min-w-0 break-words">{m.error}</span>
        </p>
      )}
      {m.held && <GoOn view={m.held} busy={busy} />}

      {r?.kind === "patch" && (
        <div className="space-y-2">
          <p>{r.reply}</p>
          <Warnings items={r.warnings} />
          {r.applied > 0 && (
            <button type="button" onClick={undo} className={mini}>
              <Undo2 size={14} /> ย้อนกลับ
            </button>
          )}
        </div>
      )}

      {r?.kind === "edit" && (
        <div className="space-y-2.5">
          <p>{r.script.summary}</p>
          {r.preferences && (
            <p className="rounded-xl bg-white px-3 py-2 text-sm text-ink-2">
              <span className="font-semibold text-ink">ตามที่คุณเลือก:</span> {r.preferences.summaryForUser}
            </p>
          )}
          {r.fallbacks.length > 0 && (
            <div className="rounded-xl bg-note-sky px-3 py-2 text-sm text-sky-ink">
              <p className="font-semibold">ตอนนี้คนใช้เยอะ น้อง Edity เลยตัดแบบด่วนให้ก่อน</p>
              <button type="button" disabled={busy} onClick={() => void sendToAI("ลองตัดใหม่อีกครั้ง", { prompt: r.prompt, full: true })} className="mt-1 font-semibold underline underline-offset-2 disabled:opacity-40">
                ลองตัดใหม่อีกครั้ง
              </button>
            </div>
          )}
          <dl className="grid grid-cols-3 gap-1.5 text-center">
            <Stat label="ความยาว" value={`${r.stats.originalDuration.toFixed(0)}→${r.stats.finalDuration.toFixed(0)} วิ`} />
            <Stat label="ข้อความ/ซับ" value={r.stats.captions + r.stats.texts} />
            <Stat label="เสียง/เอฟเฟกต์" value={r.stats.sfx + r.stats.music + r.stats.zooms + r.stats.effects} />
          </dl>
          <Warnings items={r.warnings} />
          <button type="button" onClick={undo} className={mini}>
            <Undo2 size={14} /> ย้อนกลับ
          </button>
          <p className="text-xs text-ink-2">แก้ต่อได้ทุกชิ้นบนไทม์ไลน์ หรือพิมพ์สั่งแก้ตรงนี้ได้เลย เช่น “ซับใหญ่ขึ้น” “ขอสั้นลงเหลือ 30 วิ”</p>
        </div>
      )}
      {m.done && m.credits && (
        <p className="tnum mt-2.5 border-t border-line pt-2 text-xs text-ink-2">
          {m.credits.free ? `บัญชีทดลองใช้: ไม่หักเครดิต (ปกติราว ${m.credits.spent})` : `ใช้ไป ${m.credits.spent} เครดิต เหลือ ${m.credits.left.toLocaleString("th-TH")}`}
        </p>
      )}
    </div>
  );
}

/** under a request that stopped: what trying again means, and the button */
function GoOn({ view, busy }: { view: RunView; busy: boolean }) {
  const [asking, setAsking] = useState(false);
  const [now, setNow] = useState(view);
  const words = HELD_WORDS[now.state];
  const go = async () => {
    setAsking(true);
    // it may have expired, or the connection may be back, since this was written
    const v = await look(view.run);
    setAsking(false);
    setNow(v);
    if (v.state === "lost" || v.state === "offline" || (v.state === "expired" && now.state !== "expired")) return;
    await (v.state === "expired" ? startOver : goOn)(v).catch(() => undefined);
  };
  return (
    <div className="mt-2">
      <p className="text-sm text-ink-2">{words.line}</p>
      {words.action && (
        <button type="button" disabled={busy || asking} onClick={() => void go()} className={cn(mini, "mt-2")}>
          {words.action}
        </button>
      )}
    </div>
  );
}

function Warnings({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <ul className="space-y-1 rounded-xl bg-warn-tint px-3 py-2 text-sm text-warn">
      {items.slice(0, 6).map((w, i) => (
        <li key={i} className="flex gap-1.5">
          <TriangleAlert size={14} className="mt-1 shrink-0" />
          <span className="min-w-0 break-words">{w}</span>
        </li>
      ))}
    </ul>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-xl bg-white px-1.5 py-1.5">
      <dd className="tnum font-semibold text-ink">{value}</dd>
      <dt className="text-xs text-ink-2">{label}</dt>
    </div>
  );
}
