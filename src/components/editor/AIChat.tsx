"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, LoaderCircle, MousePointerClick, Sparkles, Square, TriangleAlert, Undo2, X } from "lucide-react";
import { useEditor } from "@/lib/editor/store";
import { resetAIMemory, type AIRunResult, type StepId, type StepState } from "@/lib/ai/pipeline-client";
import { clearChat, sendToAI, skipClarifyWithDefaults, stopAI, submitClarify, useAIChat, type ChatMsg } from "@/lib/ai/chat-store";
import { ClarifyCards } from "@/components/ai/ClarifyCards";
import { STYLE_PRESETS, type StylePreset } from "@/lib/ai/contracts";
import type { Clip } from "@/lib/editor/types";
import { cx } from "./ui";
import { CreditsNotice, SignInNotice } from "./SignInNotice";
import { useSignedIn } from "@/lib/api/session";

const FIRST_PROMPTS = [
  "ตัดต่อคลิปรีวิวน้ำหอมอันนี้ให้ดูน่าสนใจหน่อย สำหรับกลุ่มวัยรุ่นที่ชอบน้ำหอม",
  "ทำเป็นคลิปขายของ TikTok Shop ยาวไม่เกิน 45 วิ มีราคาและปุ่มกดตะกร้า",
  "ตัดช่วงเงียบกับคำว่า เอ่อ อ่า ออก ใส่ซับให้ครบ เน้นคำสำคัญ",
  "ทำเวอร์ชัน Lemon8 มินิมอล โทนพาสเทล เพลงชิล ๆ",
];

const FIX_PROMPTS = [
  "เฮดไลน์ให้เล็กลงหน่อย แล้วขยับมาตรงกลาง",
  "ซับทั้งหมดใหญ่ขึ้นอีกนิด",
  "เพลงเบาลงหน่อย",
  "ใส่เสียงวิบวับตอนโชว์ขวด",
  "ขอสั้นลงเหลือ 30 วิ",
];

const STYLE_CHIPS: { id: StylePreset; label: string }[] = [
  { id: "kol-review", label: "ป้ายยา KOL" },
  { id: "beauty-glam", label: "บิวตี้/น้ำหอม" },
  { id: "teen-fast", label: "วัยรุ่นเร็วปัง" },
  { id: "tiktok-shop", label: "ขายของ" },
  { id: "honest-review", label: "รีวิวจริงใจ" },
  { id: "lemon8-minimal", label: "Lemon8 มินิมอล" },
];

const WEIGHTS: Partial<Record<StepId, number>> = {
  signals: 6,
  refine: 12,
  analyze: 40,
  clarify: 12,
  plan: 15,
  review: 10,
  apply: 5,
  revise: 70,
};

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

function progressOf(steps: StepState[]): number {
  const total = steps.reduce((s, x) => s + (WEIGHTS[x.id] ?? 0), 0) || 1;
  const done = steps.reduce((s, x) => {
    const w = WEIGHTS[x.id] ?? 0;
    if (x.status === "done" || x.status === "skipped") return s + w;
    if (x.status === "running") return s + w * (x.progress ? 0.15 + (0.85 * x.progress.done) / Math.max(1, x.progress.total) : 0.4);
    return s;
  }, 0);
  return Math.max(0.06, Math.min(0.98, done / total));
}

export function AIChat() {
  const msgs = useAIChat((s) => s.msgs);
  const busy = useAIChat((s) => s.busy);
  const pendingClarify = useAIChat((s) => s.pendingClarify);
  const [input, setInput] = useState("");
  const [style, setStyle] = useState<StylePreset | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const hasVideo = useEditor((s) => s.project.assets.some((a) => a.kind === "video"));
  const edited = useEditor((s) => s.project.clips.some((c) => c.aiNote));
  const selection = useEditor((s) => s.selection);
  const clips = useEditor((s) => s.project.clips);
  const selected = selection.length === 1 ? clips.find((c) => c.id === selection[0]) : undefined;
  const signedIn = useSignedIn();

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [msgs, pendingClarify]);

  const send = async (text: string) => {
    if (!text.trim() || busy) return;
    const prompt = style && !edited ? `${text}\n(สไตล์ที่เลือก: ${style} — ${STYLE_PRESETS[style]})` : text;
    setInput("");
    try {
      await sendToAI(text, { prompt, context: selected ? clipLabel(selected) : undefined, selection });
    } catch {
      /* error is shown in the message */
    }
  };

  const suggestions = edited ? FIX_PROMPTS : FIRST_PROMPTS;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="hidden items-center justify-between border-b border-ed-line px-4 py-2.5 lg:flex">
        <div className="flex items-center gap-2">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-ed-accent/15 text-ed-accent">
            <Sparkles size={15} />
          </span>
          <div>
            <p className="text-sm font-semibold leading-tight">ผู้ช่วยตัดต่อ</p>
            <p className="text-[10px] text-ed-muted">{edited ? "พิมพ์บอกจุดที่อยากแก้ได้เลย" : "พิมพ์สไตล์หรือสิ่งที่ต้องการ"}</p>
          </div>
        </div>
      </div>

      <div ref={listRef} className="ed-scroll min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {msgs.length === 0 && (
          <div className="rounded-2xl rounded-tl-sm bg-ed-panel-2 p-3 text-[13px] leading-relaxed">
            <p className="font-medium">{edited ? "อยากแก้ตรงไหน บอกได้เลยครับ" : "บอกสไตล์คลิปที่ต้องการได้เลยครับ"}</p>
            <p className="mt-1 text-ed-muted">
              {edited
                ? "พิมพ์เหมือนบอกคนตัดต่อ เช่น “ตัวหนังสือคำว่า … ให้เล็กลงแล้วขยับมาตรงกลาง” หรือคลิกเลือกชิ้นบนจอแล้วพิมพ์สั่งแก้ได้เลย"
                : "พิมพ์สิ่งที่ต้องการเป็นภาษาธรรมดา ระบบจะจัดตัดต่อลงไทม์ไลน์ให้ แก้ต่อเองได้ทุกชิ้น และกดย้อนกลับได้ตลอด"}
            </p>
            {!hasVideo && <p className="mt-2 rounded-lg bg-amber-400/10 px-2.5 py-1.5 text-[12px] text-amber-200">อัปโหลดวิดีโอที่แท็บ “สื่อ” ด้านซ้ายก่อนนะครับ</p>}
          </div>
        )}

        {msgs.map((m) =>
          m.role === "user" ? (
            <div key={m.id} className="ml-8 space-y-1">
              {m.context && <p className="text-right text-[10px] text-ed-muted">อ้างถึง: {m.context}</p>}
              <div className="rounded-2xl rounded-tr-sm bg-ed-accent px-3 py-2 text-[13px] font-medium text-black">{m.text}</div>
            </div>
          ) : (
            <AssistantMessage key={m.id} m={m} />
          ),
        )}

        {pendingClarify && (
          <ClarifyCards request={pendingClarify} theme="dark" onSubmit={submitClarify} onSkip={skipClarifyWithDefaults} />
        )}

        {!busy && (
          <div className="flex flex-wrap gap-1.5">
            {suggestions.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => setInput(q)}
                className="rounded-full border border-ed-line px-2.5 py-1 text-left text-[11px] text-ed-text/80 transition hover:border-ed-accent/60 hover:text-white"
              >
                {q}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="border-t border-ed-line p-3">
        {!edited && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {STYLE_CHIPS.map((s) => (
              <button
                key={s.id}
                type="button"
                title={STYLE_PRESETS[s.id]}
                onClick={() => setStyle((cur) => (cur === s.id ? null : s.id))}
                className={cx(
                  "rounded-full border px-2 py-0.5 text-[11px] transition",
                  style === s.id ? "border-ed-accent bg-ed-accent/15 text-ed-accent" : "border-ed-line text-ed-muted hover:text-white",
                )}
              >
                {s.label}
              </button>
            ))}
          </div>
        )}
        {selected && (
          <div className="mb-2 flex items-center gap-1.5 rounded-lg bg-ed-select/10 px-2 py-1 text-[11px] text-ed-select">
            <MousePointerClick size={12} />
            <span className="min-w-0 flex-1 truncate">กำลังเลือก: {clipLabel(selected)}</span>
            <button type="button" aria-label="ยกเลิกการเลือก" onClick={() => useEditor.getState().select([])} className="rounded p-0.5 hover:bg-white/10">
              <X size={12} />
            </button>
          </div>
        )}
        {!signedIn ? <SignInNotice what="ผู้ช่วย AI" /> : <CreditsNotice />}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send(input);
          }}
          className="flex items-end gap-2 rounded-2xl border border-ed-line bg-ed-panel-2 p-2 focus-within:border-ed-accent/60"
        >
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void send(input);
              }
            }}
            rows={2}
            placeholder={edited ? "อยากแก้อะไร พิมพ์บอกได้เลย เช่น “ตัวหนังสือคำว่า น้ำหอมคุณภาพ ให้เล็กลงแล้วขยับมาตรงกลาง”" : "พิมพ์สิ่งที่ต้องการ เช่น “ตัดคลิปรีวิวน้ำหอมให้น่าสนใจสำหรับวัยรุ่น”"}
            aria-label="คำสั่งถึงผู้ช่วยตัดต่อ"
            className="ed-scroll max-h-40 min-h-[44px] flex-1 resize-none bg-transparent px-1.5 py-1 text-[13px] outline-none placeholder:text-ed-muted/70"
          />
          {busy ? (
            <button type="button" onClick={stopAI} aria-label="หยุด" className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/10 text-white hover:bg-white/20">
              <Square size={14} fill="currentColor" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              aria-label="ส่ง"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-ed-accent text-black transition hover:brightness-110 disabled:opacity-30"
            >
              <ArrowUp size={17} strokeWidth={2.5} />
            </button>
          )}
        </form>
        <div className="mt-1.5 flex items-center justify-between text-[10px] text-ed-muted">
          <span>Enter ส่ง · Shift+Enter ขึ้นบรรทัดใหม่</span>
          {msgs.length > 0 && !busy && (
            <button
              type="button"
              className="hover:text-white"
              onClick={() => {
                resetAIMemory();
                clearChat();
              }}
            >
              เริ่มแชทใหม่
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function AssistantMessage({ m }: { m: Extract<ChatMsg, { role: "assistant" }> }) {
  const undo = useEditor((s) => s.undo);
  const busy = useAIChat((s) => s.busy);
  const r: AIRunResult | undefined = m.result;
  const pct = Math.round(progressOf(m.steps) * 100);
  const isRevising = m.steps.some((s) => s.id === "revise" && s.status === "running");

  return (
    <div className="rounded-2xl rounded-tl-sm bg-ed-panel-2 p-3 text-[13px]">
      {!m.done && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-ed-text/90">
            <span className="flex items-center gap-2">
              <LoaderCircle size={14} className="animate-spin text-ed-accent" />
              {isRevising ? "กำลังปรับแต่งคลิป…" : "กำลังตัดต่อคลิปของคุณ…"}
            </span>
            <span className="tabular-nums text-[11px] text-ed-muted">{pct}%</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-ed-accent transition-[width] duration-700" style={{ width: `${pct}%` }} />
          </div>
        </div>
      )}

      {m.error && (
        <p className="mt-2 flex gap-2 rounded-lg bg-red-500/10 px-2.5 py-2 text-[12px] text-red-300">
          <TriangleAlert size={14} className="mt-0.5 shrink-0" />
          {m.error}
        </p>
      )}

      {r?.kind === "patch" && (
        <div className="space-y-2">
          <p className="leading-relaxed">{r.reply}</p>
          <Warnings items={r.warnings} />
          {r.applied > 0 && (
            <button type="button" onClick={undo} className="flex items-center gap-1 rounded-lg border border-ed-line px-2 py-1 text-[11px] hover:bg-white/10">
              <Undo2 size={12} /> ย้อนกลับ
            </button>
          )}
        </div>
      )}

      {r?.kind === "edit" && (
        <div className="space-y-2.5">
          <p className="leading-relaxed">{r.script.summary}</p>
          {r.preferences && (
            <p className="rounded-lg bg-white/5 px-2.5 py-1.5 text-[11px] leading-snug text-ed-text/85">
              <span className="font-semibold text-ed-accent">ตามที่คุณเลือก:</span> {r.preferences.summaryForUser}
            </p>
          )}
          {r.fallbacks.length > 0 && (
            <div className="rounded-lg bg-sky-400/10 px-2.5 py-2 text-[11px] leading-snug text-sky-200">
              <p className="font-semibold">ตอนนี้มีผู้ใช้งานหนาแน่น ระบบจึงตัดแบบด่วนให้ก่อน</p>
              <button
                type="button"
                disabled={busy}
                onClick={() => void sendToAI("ลองตัดใหม่อีกครั้ง", { prompt: r.prompt, full: true })}
                className="mt-1.5 rounded-md bg-sky-400/20 px-2 py-1 font-semibold text-sky-100 hover:bg-sky-400/30 disabled:opacity-40"
              >
                ลองตัดใหม่อีกครั้ง
              </button>
            </div>
          )}
          <div className="grid grid-cols-3 gap-1.5 text-center text-[11px]">
            <Stat label="ความยาว" value={`${r.stats.originalDuration.toFixed(0)}→${r.stats.finalDuration.toFixed(0)}s`} />
            <Stat label="ข้อความ/ซับ" value={r.stats.captions + r.stats.texts} />
            <Stat label="เสียง/เอฟเฟกต์" value={r.stats.sfx + r.stats.music + r.stats.zooms + r.stats.effects} />
          </div>
          <Warnings items={r.warnings} />
          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={undo} className="flex items-center gap-1 rounded-lg border border-ed-line px-2 py-1 text-[11px] hover:bg-white/10">
              <Undo2 size={12} /> ย้อนกลับ
            </button>
          </div>
          <p className="text-[11px] text-ed-muted">แก้ต่อได้ทุกชิ้นบนไทม์ไลน์ หรือพิมพ์สั่งแก้ตรงนี้ได้เลย เช่น “ซับใหญ่ขึ้น” “ขอสั้นลงเหลือ 30 วิ”</p>
        </div>
      )}
      {m.done && m.credits && (
        <p className="mt-2.5 border-t border-ed-line pt-2 text-[11px] tabular-nums text-ed-muted">
          {m.credits.free
            ? `บัญชีทดลองใช้: ไม่หักเครดิต (ปกติราว ${m.credits.spent})`
            : `ใช้ไป ${m.credits.spent} เครดิต เหลือ ${m.credits.left.toLocaleString("th-TH")}`}
        </p>
      )}
    </div>
  );
}

function Warnings({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <ul className="space-y-1 rounded-lg bg-amber-400/10 px-2.5 py-2 text-[11px] text-amber-200">
      {items.slice(0, 6).map((w, i) => (
        <li key={i} className="flex gap-1.5">
          <TriangleAlert size={12} className="mt-0.5 shrink-0" />
          {w}
        </li>
      ))}
    </ul>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg bg-black/25 px-1.5 py-1.5">
      <p className="font-semibold text-white">{value}</p>
      <p className="text-[10px] text-ed-muted">{label}</p>
    </div>
  );
}
