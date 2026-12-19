"use client";

/**
 * The tools that work on a whole clip: speed that changes along it, playing it backwards, a voice on its sound,
 * the beats of a song, camera shake, the background behind people, and blur along a move.
 */
import { useRef, useState } from "react";
import { useEditor } from "@/lib/editor/store";
import type { AudioClip, Clip, ImageClip, SpeedPoint, VideoClip } from "@/lib/editor/types";
import { SPEED_CURVE_MAX, SPEED_CURVE_MIN, SPEED_PRESETS, cleanPoints } from "@/lib/editor/speed";
import { VOICES } from "@/lib/editor/bake";
import { mainTrack, updateClip } from "@/lib/editor/ops";
import { loadCutout } from "@/lib/editor/cutout";
import { addParallax, applySpeedCurve, detachAudio, findBeats, reverseSelected, setVoice, stabilizeClip, useWork, voiceOf } from "./actions";
import { Chip, Row, Section, Slider, Toggle, btn, cx, fmtTime, textAction } from "./ui";
import { press } from "@/components/ui/Button";

const tile = cx("flex min-h-14 flex-col items-start justify-center gap-0.5 rounded-2xl px-3 py-2 text-left", press);

/** the line under a tool while the editor is making something for this clip */
function Working({ id }: { id: string }) {
  const job = useWork((w) => w.jobs[id]);
  return job ? (
    <p role="status" className="text-xs leading-relaxed text-ed-text">
      {job} รอสักครู่ ปิดหน้านี้ไม่ได้ระหว่างทำ
    </p>
  ) : null;
}

/* ------------------------------ speed curve ------------------------------ */

const GW = 240, GH = 96, PAD = 10;
// height is the speed on a log scale: 1x sits in the middle, 0.1x at the bottom, 10x at the top
const yOf = (v: number) => PAD + (1 - (Math.log10(Math.max(SPEED_CURVE_MIN, Math.min(SPEED_CURVE_MAX, v))) + 1) / 2) * (GH - PAD * 2);
const vOf = (y: number) => 10 ** ((1 - (y - PAD) / (GH - PAD * 2)) * 2 - 1);
const xOf = (x: number) => x * GW;

function SpeedGraph({ clip }: { clip: VideoClip }) {
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<number | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const now = useEditor((s) => (clip.duration > 0 ? (s.currentTime - clip.start) / clip.duration : 0));
  const points = cleanPoints(clip.speedCurve?.points);
  const write = (next: SpeedPoint[], live: boolean) => applySpeedCurve(clip.id, { points: next.map(([x, v]) => [Math.round(x * 1e3) / 1e3, Math.round(v * 100) / 100] as SpeedPoint) }, live);
  const move = (i: number, x: number, v: number, live: boolean) => {
    const next = points.map((p) => [...p] as SpeedPoint);
    const first = i === 0, last = i === points.length - 1;
    // the end points stay on the ends; the others stay between their neighbours
    next[i] = [first ? 0 : last ? 1 : Math.max(points[i - 1][0] + 0.02, Math.min(points[i + 1][0] - 0.02, x)), Math.max(SPEED_CURVE_MIN, Math.min(SPEED_CURVE_MAX, v))];
    write(next, live);
  };
  const at = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, v: vOf(((e.clientY - r.top) / r.height) * GH) };
  };
  const s = useEditor.getState;
  const line = points.map(([x, v], i) => `${i ? "L" : "M"}${xOf(x).toFixed(1)} ${yOf(v).toFixed(1)}`).join(" ");
  return (
    <div className="rounded-xl bg-white p-2">
      <svg ref={svg} viewBox={`-8 0 ${GW + 16} ${GH}`} className="block w-full select-none text-ed-text" role="group" aria-label="เส้นโค้งความเร็ว">
        <rect x={0} y={PAD} width={GW} height={GH - PAD * 2} rx={6} className="fill-n-50 stroke-n-200" strokeWidth={1} />
        <line x1={0} y1={yOf(1)} x2={GW} y2={yOf(1)} className="stroke-n-300" strokeWidth={1} strokeDasharray="4 4" />
        {now >= 0 && now <= 1 && <line x1={xOf(now)} y1={PAD} x2={xOf(now)} y2={GH - PAD} className="stroke-lime" strokeWidth={1.5} />}
        <path d={line} fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
        {points.map(([x, v], i) => (
          <circle
            key={i}
            cx={xOf(x)}
            cy={yOf(v)}
            r={picked === i ? 8 : 6.5}
            tabIndex={0}
            role="slider"
            aria-label={`จุดที่ ${i + 1} ความเร็ว`}
            aria-valuetext={`${v.toFixed(1)} เท่า ที่ ${Math.round(x * 100)}% ของคลิป`}
            aria-valuenow={Math.round(v * 10) / 10}
            aria-valuemin={SPEED_CURVE_MIN}
            aria-valuemax={SPEED_CURVE_MAX}
            className={cx("cursor-grab stroke-white outline-none focus-visible:stroke-ed-accent", picked === i ? "fill-ed-accent" : "fill-ed-text")}
            strokeWidth={2.5}
            style={{ touchAction: "none" }}
            onPointerDown={(e) => {
              e.preventDefault();
              (e.target as Element).setPointerCapture(e.pointerId);
              drag.current = i;
              setPicked(i);
              s().beginGesture();
            }}
            onPointerMove={(e) => {
              if (drag.current !== i) return;
              const p = at(e);
              move(i, p.x, p.v, true);
            }}
            onPointerUp={() => {
              if (drag.current !== i) return;
              drag.current = null;
              s().endGesture();
            }}
            onPointerCancel={() => {
              if (drag.current !== i) return;
              drag.current = null;
              s().endGesture();
            }}
            onFocus={() => setPicked(i)}
            onKeyDown={(e) => {
              const up = e.key === "ArrowUp" ? 1 : e.key === "ArrowDown" ? -1 : 0;
              const side = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
              if (!up && !side) return;
              e.preventDefault();
              move(i, x + side * 0.02, v * (up > 0 ? 1.1 : up < 0 ? 1 / 1.1 : 1), false);
            }}
          />
        ))}
      </svg>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 pt-1 text-xs text-ed-muted">
        <span className="min-w-0 flex-1">ลากจุดขึ้นเพื่อเร่ง ลงเพื่อหน่วง เส้นประคือความเร็วปกติ</span>
        <button
          type="button"
          className={cx(textAction, "text-ed-text")}
          disabled={now <= 0.02 || now >= 0.98 || points.some((p) => Math.abs(p[0] - now) < 0.03)}
          onClick={() => {
            const v = points.reduce((best, p) => (Math.abs(p[0] - now) < Math.abs(best[0] - now) ? p : best))[1];
            const next = [...points, [now, v] as SpeedPoint].sort((a, b) => a[0] - b[0]);
            write(next, false);
            setPicked(next.findIndex((p) => p[0] === now));
          }}
        >
          เพิ่มจุดที่หัวอ่าน
        </button>
        <button
          type="button"
          className={cx(textAction, "text-ed-text")}
          disabled={picked === null || picked === 0 || picked >= points.length - 1}
          onClick={() => {
            write(points.filter((_, i) => i !== picked), false);
            setPicked(null);
          }}
        >
          ลบจุดที่เลือก
        </button>
      </div>
    </div>
  );
}

export function SpeedCurveSection({ clip }: { clip: VideoClip }) {
  const curve = clip.speedCurve;
  const working = useWork((w) => clip.id in w.jobs);
  const reversed = useEditor((s) => s.project.assets.find((a) => a.id === clip.assetId)?.madeFrom?.how === "reverse");
  return (
    <>
      <Section
        title="เส้นโค้งความเร็ว"
        right={
          curve ? (
            <button type="button" onClick={() => applySpeedCurve(clip.id, null)} className={cx(textAction, "text-ed-muted hover:text-ed-text")}>
              เอาออก
            </button>
          ) : undefined
        }
      >
        <p className="text-xs leading-relaxed text-ed-muted">ให้ความเร็วเปลี่ยนระหว่างคลิป เช่น เร่งแล้วหน่วงตรงจังหวะเด็ด คลิปจะยาวหรือสั้นลงตามเส้นที่เลือก</p>
        <div className="flex flex-wrap gap-1.5">
          <Chip active={!curve} onClick={() => applySpeedCurve(clip.id, null)}>
            คงที่
          </Chip>
          {SPEED_PRESETS.map((p) => (
            <Chip key={p.id} active={curve?.preset === p.id} onClick={() => applySpeedCurve(clip.id, p.id)}>
              {p.label}
            </Chip>
          ))}
          <Chip active={!!curve && !curve.preset} onClick={() => !curve && applySpeedCurve(clip.id, { points: [[0, 1], [0.5, 1], [1, 1]] })}>
            กำหนดเอง
          </Chip>
        </div>
        {curve && <SpeedGraph clip={clip} />}
        {curve && <p className="text-xs leading-relaxed text-ed-muted">คลิปนี้ยาว {fmtTime(clip.duration, true)} เฉลี่ย {clip.speed.toFixed(2)}× เสียงเร่งและหน่วงตามภาพ</p>}
      </Section>
      <Section title="เล่นถอยหลัง">
        <p className="text-xs leading-relaxed text-ed-muted">
          {reversed ? "คลิปนี้เล่นถอยหลังอยู่ กดอีกครั้งเพื่อกลับเป็นปกติ" : "ระบบทำไฟล์ใหม่ที่ภาพและเสียงเดินถอยหลัง ใช้เวลาประมาณเท่าความยาวคลิป"}
        </p>
        <button type="button" disabled={working} onClick={() => void reverseSelected()} className={cx(btn.line, "h-9 self-start disabled:opacity-50 pointer-coarse:h-11")}>
          {reversed ? "กลับเป็นเล่นปกติ" : "เล่นถอยหลัง"}
        </button>
        <Working id={clip.id} />
      </Section>
    </>
  );
}

/* ------------------------------ sound ------------------------------ */

export function VoiceSection({ clip }: { clip: VideoClip | AudioClip }) {
  const voice = useEditor((s) => voiceOf(s.project, clip));
  const hasSound = useEditor((s) => s.project.assets.find((a) => a.id === clip.assetId)?.hasAudio !== false);
  const working = useWork((w) => Object.keys(w.jobs).length > 0);
  if (!hasSound) return null;
  return (
    <Section title="เปลี่ยนเสียง">
      <p className="text-xs leading-relaxed text-ed-muted">
        {clip.type === "video" ? "เสียงของคลิปจะถูกแยกลงแถวเสียงก่อน แล้วเปลี่ยนเสียงที่คลิปเสียงนั้น" : "ความยาวและจังหวะของเสียงคงเดิม เปลี่ยนกลับเป็นเสียงเดิมได้ทุกเมื่อ"}
      </p>
      <div className="grid grid-cols-2 gap-2">
        {clip.type === "audio" && (
          <button type="button" disabled={working} aria-pressed={!voice} onClick={() => void setVoice(clip.id, null)} className={cx(tile, !voice ? "bg-ed-text text-white" : "bg-n-100 hover:bg-n-200", "disabled:opacity-50")}>
            <span className="text-xs font-medium">เสียงเดิม</span>
            <span className={cx("text-xs leading-snug", !voice ? "text-white/75" : "text-ed-muted")}>ไม่เปลี่ยนอะไร</span>
          </button>
        )}
        {VOICES.map((v) => (
          <button key={v.id} type="button" disabled={working} aria-pressed={voice === v.id} onClick={() => void setVoice(clip.id, v.id)} className={cx(tile, voice === v.id ? "bg-ed-text text-white" : "bg-n-100 hover:bg-n-200", "disabled:opacity-50")}>
            <span className="text-xs font-medium">{v.label}</span>
            <span className={cx("text-xs leading-snug", voice === v.id ? "text-white/75" : "text-ed-muted")}>{v.hint}</span>
          </button>
        ))}
      </div>
      <Working id={clip.id} />
    </Section>
  );
}

export function DetachSection({ clip }: { clip: VideoClip }) {
  const hasSound = useEditor((s) => s.project.assets.find((a) => a.id === clip.assetId)?.hasAudio !== false);
  if (!hasSound) return null;
  return (
    <Section title="แยกเสียงออกจากคลิป">
      <p className="text-xs leading-relaxed text-ed-muted">
        {clip.muted ? "คลิปนี้ปิดเสียงอยู่ ถ้าแยกเสียงไปแล้ว เสียงอยู่ที่แถวเสียงด้านล่าง" : "เสียงจะลงไปเป็นคลิปของตัวเองที่แถวเสียง ตรงเวลาเดิม ย้าย ตัด หรือลบแยกจากภาพได้"}
      </p>
      <button
        type="button"
        disabled={clip.muted}
        onClick={() => {
          useEditor.getState().select([clip.id]);
          detachAudio();
        }}
        className={cx(btn.line, "h-9 self-start disabled:opacity-50 pointer-coarse:h-11")}
      >
        แยกเสียงลงแถวเสียง
      </button>
    </Section>
  );
}

export function BeatSection({ clip }: { clip: AudioClip }) {
  const working = useWork((w) => clip.id in w.jobs);
  const count = clip.beats?.length ?? 0;
  return (
    <Section
      title="จังหวะเพลง"
      right={
        count ? (
          <button type="button" onClick={() => void findBeats(clip.id, true)} className={cx(textAction, "text-ed-muted hover:text-ed-text")}>
            ล้างจุด
          </button>
        ) : undefined
      }
    >
      <p className="text-xs leading-relaxed text-ed-muted">
        {count ? `มี ${count} จุดจังหวะบนคลิปนี้ คลิปอื่นและหัวอ่านจะดูดเข้าหาจุดเมื่อเปิดดูดขอบ` : "ให้ระบบฟังเพลงแล้วปักจุดตามจังหวะ จะได้ตัดและวางคลิปให้ลงจังหวะง่ายขึ้น"}
      </p>
      <button type="button" disabled={working} onClick={() => void findBeats(clip.id)} className={cx(btn.line, "h-9 self-start disabled:opacity-50 pointer-coarse:h-11")}>
        {count ? "หาจังหวะใหม่" : "หาจังหวะให้"}
      </button>
      <Working id={clip.id} />
    </Section>
  );
}

/* ------------------------------ picture ------------------------------ */

const LEVELS = ["ปิด", "เบา", "กลาง", "แรง"];

export function PictureHelpers({ clip }: { clip: VideoClip | ImageClip }) {
  const s = useEditor.getState;
  const working = useWork((w) => clip.id in w.jobs);
  const isMain = useEditor((st) => mainTrack(st.project).id === clip.trackId);
  const [depth, setDepth] = useState(1);
  const patch = (p: Partial<Clip>) => s().commit((proj) => updateClip(proj, clip.id, p));
  return (
    <>
      {clip.type === "video" && (
        <Section title="กันสั่น">
          <p className="text-xs leading-relaxed text-ed-muted">
            {clip.stabilize
              ? `ภาพขยายเข้า ${Math.round((clip.stabilize.zoom - 1) * 100)}% เพื่อซ่อนขอบ ถ้ายืดคลิปออกไปไกลกว่าเดิมให้กดระดับเดิมอีกครั้ง`
              : "ลดการสั่นซ้ายขวาและขึ้นลงของกล้องถือมือ ภาพจะถูกขยายเข้าเล็กน้อย การเอียงหมุนของกล้องยังแก้ไม่ได้"}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {LEVELS.map((l, i) => (
              <Chip key={l} active={(clip.stabilize?.level ?? 0) === i} disabled={working} onClick={() => void stabilizeClip(clip.id, i)}>
                {l}
              </Chip>
            ))}
          </div>
          <Working id={clip.id} />
        </Section>
      )}
      <Section title="ลบพื้นหลัง">
        <Row label="เหลือแต่คน">
          <Toggle
            label="ลบพื้นหลังหลังตัวคน"
            checked={!!clip.cutout}
            onChange={(v) => {
              if (v) void loadCutout();
              patch({ cutout: v || undefined } as Partial<Clip>);
            }}
          />
        </Row>
        <p className="text-xs leading-relaxed text-ed-muted">
          ใช้ได้กับภาพที่มีคน ทำงานในเครื่องนี้ ไม่ส่งวิดีโอไปที่ไหน{isMain ? " วางรูปหรือวิดีโอไว้แถวล่างกว่าเพื่อเป็นพื้นหลังใหม่ หรือย้ายคลิปนี้ขึ้นแถวซ้อนภาพ" : ""} เครื่องที่ช้าพรีวิวอาจกระตุก ไฟล์ที่ส่งออกยังลื่นตามปกติ
        </p>
      </Section>
      <Section title="พารัลแลกซ์">
        <p className="text-xs leading-relaxed text-ed-muted">ทำภาพให้มีมิติ: คนขยับเข้าหากล้องช้า ๆ ส่วนฉากหลังถอยออก ระบบทำสำเนาคลิปที่ลบพื้นหลังไว้แถวบนให้</p>
        <div className="flex min-h-8 items-center gap-3 text-xs">
          <span className="w-20 shrink-0 text-ed-muted">ความแรง</span>
          <div className="flex flex-wrap gap-1.5">
            {LEVELS.slice(1).map((l, i) => (
              <Chip key={l} active={depth === i} onClick={() => setDepth(i)}>
                {l}
              </Chip>
            ))}
          </div>
        </div>
        <button type="button" onClick={() => addParallax(clip.id, depth)} className={cx(btn.line, "h-9 self-start pointer-coarse:h-11")}>
          ทำพารัลแลกซ์กับคลิปนี้
        </button>
      </Section>
    </>
  );
}

export function MotionBlurRow({ clip }: { clip: VideoClip | ImageClip }) {
  const s = useEditor.getState;
  return (
    <Section title="เบลอตามการเคลื่อนไหว">
      <Row label="ความเบลอ">
        <Slider
          value={clip.motionBlur ?? 0}
          min={0}
          max={1}
          step={0.05}
          onStart={() => s().beginGesture()}
          onEnd={() => s().endGesture()}
          onChange={(v) => s().live((p) => updateClip(p, clip.id, { motionBlur: v > 0 ? v : undefined } as Partial<Clip>))}
          format={(v) => (v > 0 ? `${Math.round(v * 100)}%` : "ปิด")}
        />
      </Row>
      <p className="text-xs leading-relaxed text-ed-muted">ภาพจะเบลอตามทางที่มันขยับ เฉพาะช่วงที่ซูม เลื่อน หรือหมุนด้วยคีย์เฟรม เทคนิค หรือแอนิเมชัน ตอนภาพอยู่นิ่งไม่เบลอ</p>
    </Section>
  );
}
