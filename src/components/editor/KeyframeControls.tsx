"use client";

import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Diamond } from "lucide-react";
import { useEditor } from "@/lib/editor/store";
import type { Clip, KeyProp } from "@/lib/editor/types";
import { KEY_EPS, clearKeys, clipTime, curveAt, easeAt, hasKeys, hiddenKeyCount, keyAt, keyTimes, propAt, toggleKey, writeValues } from "@/lib/editor/keyframes";
import { CurveIcon, GraphPicker, easeLabel } from "./Graph";
import { IconButton, Row, Slider, cx, textAction } from "./ui";

const st = () => useEditor.getState();
const mapClip = (id: string, fn: (c: Clip) => Clip) => (p: ReturnType<typeof st>["project"]) => ({ ...p, clips: p.clips.map((c) => (c.id === id ? fn(c) : c)) });

/** the playhead's place inside the clip, right now (for edits) */
export const nowIn = (clip: Clip) => clipTime(clip, st().currentTime);

/**
 * The playhead's place inside the clip, for showing values. A clip without keyframes never
 * re-renders with the playhead; one with keyframes follows it thirty times a second while it
 * plays, and reads the exact time when it stops: keys sit anywhere (a pause, a dragged diamond),
 * and one between two frames must still show as set, and the arrows must step past it.
 */
export function useClipTime(clip: Clip, props: readonly KeyProp[]) {
  const live = props.some((p) => hasKeys(clip, p));
  return useEditor((s) => {
    if (!live) return 0;
    const lt = clipTime(clip, s.currentTime);
    return s.playing ? Math.round(lt * 30) / 30 : lt;
  });
}

/** applies an edit to one clip: `live` during a drag (one undo step for the whole drag), a step of its own otherwise */
export function editClip(id: string, fn: (c: Clip) => Clip, live = false) {
  if (live) st().live(mapClip(id, fn));
  else st().commit(mapClip(id, fn));
}

/** the diamond: adds a keyframe of this value at the playhead, or takes away the one sitting there */
export function KeyButton({ clip, prop, name }: { clip: Clip; prop: KeyProp; name: string }) {
  const lt = useClipTime(clip, [prop]);
  const keyed = hasKeys(clip, prop);
  const on = keyed && !!keyAt(clip.keys, prop, lt);
  return (
    <IconButton
      label={on ? `ลบคีย์เฟรม${name}ที่หัวอ่าน` : `เพิ่มคีย์เฟรม${name}ที่หัวอ่าน`}
      active={on}
      className={cx("mouse:h-7 mouse:min-w-7", keyed && !on && "text-sky-deep")}
      onClick={() => editClip(clip.id, (c) => toggleKey(c, prop, nowIn(c)))}
    >
      <Diamond size={13} fill={on ? "currentColor" : "none"} aria-hidden />
    </IconButton>
  );
}

/** shown under a value that has keyframes: step between them, shape the move, or drop them all */
function KeyNav({ clip, prop, name }: { clip: Clip; prop: KeyProp; name: string }) {
  const lt = useClipTime(clip, [prop]);
  const times = keyTimes(clip, [prop]);
  const prev = [...times].reverse().find((t) => t < lt - KEY_EPS);
  const next = times.find((t) => t > lt + KEY_EPS);
  const hidden = hiddenKeyCount(clip, prop);
  const go = (t: number | undefined) => t !== undefined && st().setTime(clip.start + t);
  const [open, setOpen] = useState(false);
  const ease = easeAt(clip, prop, lt);
  return (
    <div className="flex flex-wrap items-center gap-x-1 gap-y-0.5 rounded-xl bg-n-100 px-1.5 py-1 text-xs">
      <IconButton label={`ไปคีย์เฟรม${name}ก่อนหน้า`} disabled={prev === undefined} className="mouse:h-7 mouse:min-w-7" onClick={() => go(prev)}>
        <ChevronLeft size={14} aria-hidden />
      </IconButton>
      <span className="whitespace-nowrap tabular-nums text-ed-muted" aria-label={`คีย์เฟรม${name} ${times.length} จุด`}>
        {times.length} คีย์
      </span>
      <IconButton label={`ไปคีย์เฟรม${name}ถัดไป`} disabled={next === undefined} className="mouse:h-7 mouse:min-w-7" onClick={() => go(next)}>
        <ChevronRight size={14} aria-hidden />
      </IconButton>
      <button
        type="button"
        aria-expanded={open}
        aria-label={`กราฟการเคลื่อนของ${name} ตอนนี้ ${easeLabel(ease)}`}
        onClick={() => setOpen(!open)}
        className={cx("flex h-7 min-w-24 flex-1 items-center gap-1.5 rounded-lg px-1.5 text-left pointer-coarse:h-11", open ? "bg-ed-text text-white" : "bg-white text-ed-text hover:bg-n-200")}
      >
        <CurveIcon ease={ease} curve={curveAt(clip, prop, lt)} w={22} h={16} />
        <span className="min-w-0 truncate">{easeLabel(ease)}</span>
      </button>
      <button type="button" onClick={() => editClip(clip.id, (c) => clearKeys(c, prop, nowIn(c)))} className={cx(textAction, "whitespace-nowrap text-ed-muted hover:text-bad")}>
        ล้างคีย์
      </button>
      {hidden > 0 && <p className="basis-full leading-relaxed text-ed-muted">อีก {hidden} คีย์อยู่ในช่วงที่ตัดออกไป ยังมีผลกับการเคลื่อนของส่วนที่เหลือ</p>}
      {open && <GraphPicker clip={clip} prop={prop} />}
    </div>
  );
}

/**
 * A slider for a value that can be keyframed. Without keyframes it edits the clip's value as before.
 * With keyframes it shows the value under the playhead, and moving it writes a keyframe there.
 */
export function KeyedSlider({
  clip,
  prop,
  label,
  name,
  min,
  max,
  step,
  scale = 1,
  format,
}: {
  clip: Clip;
  prop: KeyProp;
  label: string;
  /** how the value is called inside a sentence, e.g. "ตำแหน่งซ้าย–ขวา" */
  name: string;
  min: number;
  max: number;
  step?: number;
  /** slider units per model unit (100 for values shown as a percentage) */
  scale?: number;
  format: (v: number) => string;
}) {
  const lt = useClipTime(clip, [prop]);
  const value = (propAt(clip, prop, lt) ?? 0) * scale;
  // the moment a drag writes to: fixed when it starts, so a drag never leaves a trail of keys
  const held = useRef<number | null>(null);
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1">
        <div className="min-w-0 flex-1">
          <Row label={label}>
            <Slider
              value={Math.max(min, Math.min(max, value))}
              min={min}
              max={max}
              step={step}
              onStart={() => {
                const s = st();
                if (s.playing && hasKeys(clip, prop)) s.setPlaying(false);
                held.current = nowIn(clip);
                s.beginGesture();
              }}
              onEnd={() => {
                held.current = null;
                st().endGesture();
              }}
              onChange={(v) => editClip(clip.id, (c) => writeValues(c, held.current ?? nowIn(c), { [prop]: v / scale }), true)}
              format={format}
            />
          </Row>
        </div>
        <KeyButton clip={clip} prop={prop} name={name} />
      </div>
      {hasKeys(clip, prop) && <KeyNav clip={clip} prop={prop} name={name} />}
    </div>
  );
}
