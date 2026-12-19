"use client";

/**
 * Transitions, the way an editor expects them: they sit on the cut between two clips. A button on
 * every cut of the timeline picks that cut; the shelf page chooses the kind, and the same controls
 * (length, preview, everywhere, remove) show in the inspector while a cut is picked.
 */
import { useState, type ReactNode } from "react";
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowLeft,
  ArrowLeftToLine,
  ArrowRight,
  ArrowRightToLine,
  ArrowUp,
  ArrowUpToLine,
  Blend,
  ChevronLeft,
  ChevronRight,
  Circle,
  CircleDashed,
  FastForward,
  Moon,
  Play,
  Plus,
  RotateCw,
  Sun,
  Vibrate,
  Zap,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { useEditor } from "@/lib/editor/store";
import type { Project, Track, TransitionType } from "@/lib/editor/types";
import { TRANSITION_GROUPS, TRANSITION_LABELS } from "@/lib/editor/presets";
import { TRANSITION_DEFAULT, TRANSITION_MIN, cutInto, cutsOf, maxTransition, nearestCut, transitionSpan, type Cut } from "@/lib/editor/transitions";
import { applyTransition, applyTransitionEverywhere, editorApi, previewCut, setTransitionLength } from "./actions";
import { Section, Slider, btn, cx, fmtTime, textAction } from "./ui";
import { press } from "@/components/ui/Button";

const ICON: Record<string, typeof Blend> = {
  fade: Blend,
  blur: CircleDashed,
  "dip-black": Moon,
  "dip-white": Sun,
  "slide-left": ArrowLeft,
  "slide-right": ArrowRight,
  "slide-up": ArrowUp,
  "slide-down": ArrowDown,
  whip: FastForward,
  zoom: ZoomIn,
  "zoom-out": ZoomOut,
  spin: RotateCw,
  "wipe-left": ArrowLeftToLine,
  "wipe-right": ArrowRightToLine,
  "wipe-up": ArrowUpToLine,
  "wipe-down": ArrowDownToLine,
  circle: Circle,
  flash: Zap,
  shake: Vibrate,
};

/** dragged from the shelf onto a cut of the timeline */
export const TRANSITION_MIME = "application/x-edity-transition";

const st = () => useEditor.getState();
const typeOf = (cut: Cut | undefined): TransitionType => (cut?.b.transition && transitionSpan(cut.b) > 0 ? cut.b.transition.type : "none");

/** the cut the controls act on: the picked one, else the one nearest the playhead (the main row first) */
function useCut(): { cut: Cut | undefined; index: number; total: number; picked: boolean } {
  return useEditor(
    useShallow((s) => {
      const cuts = cutsOf(s.project);
      const picked = s.cut ? cutInto(s.project, s.cut) : undefined;
      const main = s.project.tracks.find((t) => t.kind === "video")?.id;
      const cut = picked ?? nearestCut(s.project, s.currentTime, main) ?? nearestCut(s.project, s.currentTime);
      return { cut, index: cut ? cuts.indexOf(cut) : -1, total: cuts.length, picked: !!picked };
    }),
  );
}

function stepCut(dir: -1 | 1) {
  const s = st();
  const cuts = cutsOf(s.project);
  if (!cuts.length) return;
  const now = s.cut ? cuts.findIndex((c) => c.b.id === s.cut) : -1;
  const i = now < 0 ? (dir > 0 ? cuts.findIndex((c) => c.t > s.currentTime - 1e-3) : cuts.map((c) => c.t < s.currentTime + 1e-3).lastIndexOf(true)) : now + dir;
  const to = cuts[Math.max(0, Math.min(cuts.length - 1, i < 0 ? (dir > 0 ? cuts.length - 1 : 0) : i))];
  s.selectCut(to.b.id);
  s.setTime(to.t);
}

/** length, preview, everywhere and remove, for the cut being worked on */
export function CutControls({ cut }: { cut: Cut }) {
  const [said, setSaid] = useState("");
  const type = typeOf(cut);
  const tr = cut.b.transition;
  if (type === "none" || !tr) return <p className="text-xs leading-relaxed text-ed-muted">รอยต่อนี้ยังตัดตรง เลือกแบบจากรายการเพื่อใส่ทรานสิชัน</p>;
  return (
    <div className="space-y-2.5">
      <label className="flex min-h-8 items-center gap-3 text-xs">
        <span className="w-10 shrink-0 text-ed-muted">ยาว</span>
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Slider
            value={Math.min(tr.duration, maxTransition(cut.b))}
            min={TRANSITION_MIN}
            max={maxTransition(cut.b)}
            step={0.05}
            onStart={() => st().beginGesture()}
            onEnd={() => st().endGesture()}
            onChange={(v) => setTransitionLength(cut.b.id, v, true)}
            format={(v) => `${v.toFixed(2)} วิ`}
          />
        </div>
      </label>
      <div className="flex flex-wrap items-center gap-x-1 gap-y-1">
        <button type="button" className={cx(btn.line, "min-h-9 pointer-coarse:min-h-11")} onClick={() => previewCut(cut.b.id)}>
          <Play size={14} fill="currentColor" aria-hidden />
          ดูตัวอย่าง
        </button>
        <button
          type="button"
          className={cx(textAction, "text-n-700")}
          onClick={() => {
            const n = applyTransitionEverywhere(type, tr.duration);
            setSaid(`ใส่ “${TRANSITION_LABELS[type]}” ครบ ${n} รอยต่อแล้ว`);
          }}
        >
          ใช้กับทุกรอยต่อ
        </button>
        <button type="button" className={cx(textAction, "text-ed-muted hover:text-bad")} onClick={() => applyTransition("none")}>
          เอาออก
        </button>
      </div>
      {said && (
        <p role="status" className="text-xs text-ed-muted">
          {said}
        </p>
      )}
    </div>
  );
}

function CutHead({ cut, index, total }: { cut: Cut; index: number; total: number }) {
  return (
    <div className="flex items-center gap-1">
      <button type="button" aria-label="รอยต่อก่อนหน้า" disabled={index <= 0} onClick={() => stepCut(-1)} className={cx("grid size-8 shrink-0 place-items-center rounded-full text-n-700 hover:bg-n-100 disabled:opacity-35 pointer-coarse:size-11", press)}>
        <ChevronLeft size={16} aria-hidden />
      </button>
      <p className="min-w-0 flex-1 text-center text-xs leading-snug text-ed-text">
        <span className="block font-medium">
          รอยต่อที่ {index + 1} จาก {total}
        </span>
        <span className="block tabular-nums text-ed-muted">
          {fmtTime(cut.t, true)} {TRANSITION_LABELS[typeOf(cut)]}
        </span>
      </p>
      <button type="button" aria-label="รอยต่อถัดไป" disabled={index >= total - 1} onClick={() => stepCut(1)} className={cx("grid size-8 shrink-0 place-items-center rounded-full text-n-700 hover:bg-n-100 disabled:opacity-35 pointer-coarse:size-11", press)}>
        <ChevronRight size={16} aria-hidden />
      </button>
    </div>
  );
}

/** the shelf page */
export function TransitionsTab({ title }: { title: ReactNode }) {
  const { cut, index, total } = useCut();
  const [said, setSaid] = useState("");
  const now = typeOf(cut);
  const pick = (type: TransitionType) => {
    const on = applyTransition(type);
    if (!on) return setSaid("ยังไม่มีคลิปวิดีโอหรือรูปในไทม์ไลน์ ลากคลิปลงมาก่อน");
    setSaid(cutInto(st().project, on.id) ? "" : `ใส่ “${TRANSITION_LABELS[type]}” ที่ต้นคลิปแล้ว คลิปนี้ไม่มีคลิปอื่นชิดอยู่ข้างหน้า จึงเข้ามาจากพื้นหลัง`);
  };
  return (
    <div className="pb-4">
      {title}
      <div className="mx-4 mb-3 rounded-2xl bg-n-50 p-3">
        {cut ? (
          <div className="space-y-2.5">
            <CutHead cut={cut} index={index} total={total} />
            <CutControls cut={cut} />
          </div>
        ) : (
          <p className="text-xs leading-relaxed text-ed-muted">
            ทรานสิชันอยู่ตรงรอยต่อของสองคลิปที่วางชิดกัน ตอนนี้ยังไม่มีรอยต่อ ลองวางคลิปที่สองต่อท้าย หรือกด “แยก” เพื่อตัดคลิปเป็นสองท่อน
          </p>
        )}
      </div>
      <div className="space-y-3 px-4">
        <button
          type="button"
          aria-pressed={now === "none"}
          onClick={() => pick("none")}
          className={cx("min-h-11 w-full rounded-2xl px-3 text-left text-xs", press, now === "none" ? "bg-ed-text font-medium text-white" : "bg-n-100 text-ed-text hover:bg-n-200")}
        >
          {TRANSITION_LABELS.none}
        </button>
        {TRANSITION_GROUPS.map((g) => (
          <div key={g.label}>
            <h4 className="mb-1.5 text-xs text-ed-muted">{g.label}</h4>
            <div className="grid grid-cols-2 gap-2">
              {g.items.map((k) => {
                const Icon = ICON[k] ?? Blend;
                const on = now === k;
                return (
                  <button
                    key={k}
                    type="button"
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData(TRANSITION_MIME, k);
                      e.dataTransfer.effectAllowed = "copy";
                    }}
                    aria-pressed={on}
                    onClick={() => pick(k as TransitionType)}
                    className={cx("flex min-h-12 items-center gap-2 rounded-2xl px-3 py-2 text-left text-xs", press, on ? "bg-ed-text font-medium text-white" : "bg-n-100 text-ed-text hover:bg-n-200")}
                  >
                    <Icon size={16} aria-hidden className="shrink-0" />
                    <span className="min-w-0">{TRANSITION_LABELS[k]}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      {said && (
        <p role="status" className="px-4 pt-3 text-xs leading-relaxed text-ed-muted">
          {said}
        </p>
      )}
    </div>
  );
}

/** the inspector while a cut is picked */
export function CutPanel() {
  const { cut, index, total } = useCut();
  if (!cut) return null;
  return (
    <div className="h-full overflow-y-auto">
      <Section title="ทรานสิชันของรอยต่อ">
        <CutHead cut={cut} index={index} total={total} />
        <CutControls cut={cut} />
        <button type="button" className={cx(btn.line, "min-h-9 w-full pointer-coarse:min-h-11")} onClick={() => editorApi.openPage?.("transitions")}>
          เลือกแบบทรานสิชัน
        </button>
      </Section>
    </div>
  );
}

/** the buttons on the cuts of one timeline row, and a strip showing how long each transition runs */
export function CutMarkers({ track, project, pps, origin, x0, x1, height }: { track: Track; project: Project; pps: number; origin: number; x0: number; x1: number; height: number }) {
  const picked = useEditor((s) => s.cut);
  if (track.kind !== "video" && track.kind !== "overlay") return null;
  const cuts = cutsOf(project).filter((c) => c.b.trackId === track.id);
  if (!cuts.length) return null;
  return (
    <>
      {cuts.map((cut) => {
        const x = (cut.t - origin) * pps;
        if (x < x0 - 16 || x > x1 + 16) return null;
        // on a timeline zoomed far out the clips are slivers: a button on every cut would bury them
        if (Math.min(cut.a.duration, cut.b.duration) * pps < 26) return null;
        const type = typeOf(cut);
        const on = type !== "none";
        const Icon = on ? (ICON[type] ?? Blend) : Plus;
        const sel = picked === cut.b.id;
        const put = (k: string) => {
          st().selectCut(cut.b.id);
          applyTransition(k as TransitionType, cut.b.transition?.duration ?? TRANSITION_DEFAULT);
        };
        return (
          <span key={cut.b.id}>
            {on && <span aria-hidden className="pointer-events-none absolute bottom-0 z-[18] h-1 rounded-full bg-ed-text/70" style={{ left: x, width: Math.max(4, transitionSpan(cut.b) * pps) }} />}
            <button
              type="button"
              data-cut={cut.b.id}
              aria-pressed={sel}
              aria-label={on ? `ทรานสิชัน ${TRANSITION_LABELS[type]} ${transitionSpan(cut.b).toFixed(2)} วินาที ที่ ${fmtTime(cut.t, true)}` : `ใส่ทรานสิชันที่รอยต่อ ${fmtTime(cut.t, true)}`}
              title={on ? `${TRANSITION_LABELS[type]} (${transitionSpan(cut.b).toFixed(2)} วิ)` : "ใส่ทรานสิชัน"}
              disabled={track.locked}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                st().selectCut(cut.b.id);
                st().setTime(cut.t);
                editorApi.openPage?.("transitions");
              }}
              onDragOver={(e) => {
                if (e.dataTransfer.types.includes(TRANSITION_MIME)) e.preventDefault();
              }}
              onDrop={(e) => {
                const k = e.dataTransfer.getData(TRANSITION_MIME);
                if (!k) return;
                e.preventDefault();
                e.stopPropagation();
                put(k);
              }}
              className={cx(
                "absolute z-[19] grid size-6 -translate-x-1/2 place-items-center rounded-full shadow-sm outline-offset-2 before:absolute before:-inset-1.5 before:content-[''] pointer-coarse:before:-inset-2.5 disabled:pointer-events-none disabled:opacity-40",
                press,
                on ? "bg-ed-text text-white" : "bg-white text-n-700 hover:text-ed-text",
                sel ? "ring-2 ring-ed-accent" : "ring-1 ring-n-300",
              )}
              style={{ left: x, top: (height - 24) / 2 }}
            >
              <Icon size={13} aria-hidden />
            </button>
          </span>
        );
      })}
    </>
  );
}
