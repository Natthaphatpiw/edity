"use client";

import { Techniques } from "./Techniques";
import { CutPanel } from "./Transitions";
import { TRANSITION_DEFAULT, TRANSITION_MIN, cutInto, maxTransition } from "@/lib/editor/transitions";
import { useEffect, useMemo, useRef, useState } from "react";
import { Copy, Flag, FlipHorizontal2, FlipVertical2, Layers, Plus, RotateCw, Trash2 } from "lucide-react";
import { useEditor, type InspectorTab } from "@/lib/editor/store";
import {
  ASPECT_SIZES,
  type AnimationType,
  type AspectRatio,
  type BlendMode,
  type Clip,
  type ClipAnimation,
  type CropRect,
  type EffectKind,
  type FilterSettings,
  type ImageClip,
  type ImageFrame,
  type LoopMotion,
  type LoopMotionType,
  type TextStyle,
  type TransitionType,
  type VideoClip,
  type ZoomKey,
} from "@/lib/editor/types";
import {
  ANIMATION_GROUPS,
  ANIMATION_LABELS,
  DEFAULT_FILTER,
  EFFECT_LABELS,
  FILTER_PRESETS,
  FRAME_LABELS,
  MOTION_DEFAULTS,
  MOTION_LABELS,
  TEXT_PRESETS,
  TRANSITION_LABELS,
} from "@/lib/editor/presets";
import { VIDEO_FONTS } from "@/app/fonts";
import { mainTrack, projectDuration, removeMarker, setSpeed, updateClip, updateMarker } from "@/lib/editor/ops";
import { addMarkerAtPlayhead, copySelection, deleteSelection, duplicateSelection, fitMain } from "./actions";
import { Chip, ColorField, IconButton, NumberField, Row, Section, Select, Slider, Tabs, Toggle, btn, cx, fmtTime, textAction } from "./ui";
import { SlotFiller } from "./SlotFiller";
import { KeyedSlider, editClip, nowIn } from "./KeyframeControls";
import { clearKeys, propAt, writeValues } from "@/lib/editor/keyframes";
import { needsStage } from "@/lib/editor/stage";
import { typedAccents, typedAccentsLabel } from "@/lib/editor/accents";
import { BeatSection, DetachSection, MotionBlurRow, PictureHelpers, SpeedCurveSection, VoiceSection } from "./ClipTools";
import { ColorFamilies, GreenScreen, LightDetailRows, MaskSection, SharpGrainRows, StageMissing, ToneCurve, useStageSupport } from "./StageControls";

const animOptions = Object.entries(ANIMATION_LABELS).map(([value, label]) => ({ value: value as AnimationType, label }));

const TAB_LABEL: Record<InspectorTab, string> = {
  basic: "พื้นฐาน",
  text: "ข้อความ",
  audio: "เสียง",
  speed: "ความเร็ว",
  animation: "แอนิเมชัน",
  adjust: "ปรับสี",
};

/** which tabs a clip of each kind gets, in order */
const TABS_FOR: Record<Clip["type"], InspectorTab[]> = {
  video: ["basic", "audio", "speed", "animation", "adjust"],
  image: ["basic", "animation", "adjust"],
  text: ["text", "animation"],
  audio: ["audio", "speed"],
  sticker: ["basic", "animation"],
  effect: ["basic"],
};

const KIND_LABEL: Record<Clip["type"], string> = {
  video: "วิดีโอ",
  image: "รูปภาพ",
  text: "ข้อความ",
  audio: "เสียง",
  sticker: "สติกเกอร์",
  effect: "เอฟเฟกต์",
};

const BLEND_LABELS: Record<BlendMode, string> = {
  normal: "ปกติ",
  screen: "สกรีน (สว่างขึ้น)",
  lighten: "เอาส่วนสว่าง",
  multiply: "คูณ (มืดลง)",
  darken: "เอาส่วนมืด",
  overlay: "โอเวอร์เลย์",
  "soft-light": "แสงนุ่ม",
  "hard-light": "แสงจัด",
  difference: "ส่วนต่างสี",
};

export function Inspector() {
  const clip = useEditor((s) => (s.selection.length === 1 ? s.project.clips.find((c) => c.id === s.selection[0]) : undefined));
  const count = useEditor((s) => s.selection.length);
  const cut = useEditor((s) => (s.cut && cutInto(s.project, s.cut) ? s.cut : null));
  if (clip) return <ClipInspector key={clip.id} clip={clip} />;
  if (count > 1) return <ManySelected count={count} />;
  if (cut) return <CutPanel />;
  return <ProjectDetails />;
}

function PanelHead({ title, note }: { title: string; note?: string }) {
  return (
    <div className="hidden shrink-0 items-baseline justify-between gap-2 px-4 pb-1 pt-4 dock:flex">
      <h2 className="text-base font-semibold text-ed-text">{title}</h2>
      {note && <span className="truncate text-xs text-ed-muted">{note}</span>}
    </div>
  );
}

/* ------------------------------ nothing selected: the project ------------------------------ */

/** what shows around a clip that does not fill the frame (used here and on the library's "พื้นหลัง" page) */
export function BackgroundControls() {
  const bg = useEditor((s) => s.project.background);
  const commit = useEditor((s) => s.commit);
  const swatches = [
    { v: "blur", l: "เบลอจากคลิป" },
    { v: "#000000", l: "ดำ" },
    { v: "#ffffff", l: "ขาว" },
  ];
  return (
    <>
      <p className="text-xs text-ed-muted">เห็นเมื่อวิดีโอไม่เต็มจอ เช่น คลิปแนวนอนในจอแนวตั้ง</p>
      <div className="flex flex-wrap gap-1.5">
        {swatches.map((o) => (
          <Chip key={o.v} active={bg === o.v} onClick={() => commit((p) => ({ ...p, background: o.v }))}>
            {o.l}
          </Chip>
        ))}
      </div>
      <Row label="สีอื่น">
        <ColorField value={bg === "blur" ? "#000000" : bg} onChange={(v) => /^#[0-9a-f]{6}$/i.test(v) && commit((p) => ({ ...p, background: v }))} />
      </Row>
    </>
  );
}

function ProjectDetails() {
  const project = useEditor((s) => s.project);
  const commit = useEditor((s) => s.commit);
  const setTime = useEditor((s) => s.setTime);
  const size = ASPECT_SIZES[project.aspectRatio];
  const markers = project.markers ?? [];
  return (
    <div className="flex h-full flex-col">
      <PanelHead title="รายละเอียดโปรเจกต์" />
      <div className="ed-scroll min-h-0 flex-1 overflow-y-auto pb-8">
        <Section title="ภาพรวม">
          <dl className="space-y-2 text-xs">
            {[
              ["ชื่อ", project.name || "ยังไม่ตั้งชื่อ"],
              ["ความยาว", fmtTime(projectDuration(project), true)],
              ["ขนาดภาพ", `${size.w} × ${size.h} พิกเซล`],
              ["ชิ้นบนไทม์ไลน์", `${project.clips.length} ชิ้น ใน ${project.tracks.length} แทร็ก`],
            ].map(([k, v]) => (
              <div key={k} className="flex gap-3">
                <dt className="w-24 shrink-0 text-ed-muted">{k}</dt>
                <dd className="min-w-0 flex-1 truncate tabular-nums text-ed-text">{v}</dd>
              </div>
            ))}
          </dl>
          <Row label="สัดส่วนภาพ">
            <Select
              value={project.aspectRatio}
              options={Object.entries(ASPECT_SIZES).map(([value, v]) => ({ value: value as AspectRatio, label: v.label }))}
              onChange={(v) => commit((p) => ({ ...p, aspectRatio: v }))}
            />
          </Row>
        </Section>

        <Section title="พื้นหลัง">
          <BackgroundControls />
        </Section>

        <Section
          title="หมุดบนไทม์ไลน์"
          right={
            <button type="button" onClick={addMarkerAtPlayhead} className={cx(btn.line, "h-8 px-2.5 text-xs pointer-coarse:h-11")}>
              <Plus size={13} aria-hidden /> ปักที่หัวอ่าน
            </button>
          }
        >
          {markers.length === 0 ? (
            <p className="text-xs leading-relaxed text-ed-muted">ยังไม่มีหมุด ปักไว้ตรงจุดที่จะกลับมาแก้ เช่น จังหวะเพลงหรือคำที่ต้องใส่ข้อความ แล้วคลิปจะดูดเข้าหาหมุดตอนลาก</p>
          ) : (
            <ul className="space-y-1.5">
              {markers.map((m, i) => (
                <li key={m.id} className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setTime(m.t)}
                    title="ไปที่หมุดนี้"
                    className="flex h-8 shrink-0 items-center gap-1 rounded-full px-2 text-xs tabular-nums text-sky-deep hover:bg-n-100 pointer-coarse:h-11"
                  >
                    <Flag size={12} fill="currentColor" aria-hidden /> {fmtTime(m.t, true)}
                  </button>
                  <input
                    aria-label={`ชื่อหมุดที่ ${fmtTime(m.t, true)}`}
                    value={m.label ?? ""}
                    placeholder={`หมุด ${i + 1}`}
                    maxLength={40}
                    onChange={(e) => commit((p) => updateMarker(p, m.id, { label: e.target.value || undefined }))}
                    className="h-8 min-w-0 flex-1 rounded-lg bg-n-100 px-2.5 text-xs text-ed-text outline-none ring-1 ring-transparent placeholder:text-n-600 focus:bg-white focus:ring-ed-accent pointer-coarse:h-11"
                  />
                  <IconButton label={`ลบหมุดที่ ${fmtTime(m.t, true)}`} onClick={() => commit((p) => removeMarker(p, m.id))}>
                    <Trash2 size={14} />
                  </IconButton>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <p className="px-4 pt-3.5 text-xs leading-relaxed text-ed-muted">คลิกคลิปในไทม์ไลน์หรือในจอพรีวิว แผงนี้จะเปลี่ยนเป็นเครื่องมือของคลิปนั้น</p>
      </div>
    </div>
  );
}

function ManySelected({ count }: { count: number }) {
  return (
    <div className="flex h-full flex-col">
      <PanelHead title={`เลือกอยู่ ${count} ชิ้น`} />
      <div className="space-y-3 p-4">
        <p className="text-xs leading-relaxed text-ed-muted">ลากชิ้นใดชิ้นหนึ่งเพื่อย้ายทั้งหมดไปด้วยกัน จะแก้คุณสมบัติให้เลือกทีละชิ้น</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={duplicateSelection} className={cx(btn.line, "h-9 pointer-coarse:h-11")}>
            <Layers size={14} aria-hidden /> ทำสำเนา
          </button>
          <button type="button" onClick={copySelection} className={cx(btn.line, "h-9 pointer-coarse:h-11")}>
            <Copy size={14} aria-hidden /> คัดลอก
          </button>
          <button type="button" onClick={deleteSelection} className={cx(btn.line, "h-9 border-bad/30 text-bad hover:border-bad/60 hover:bg-bad-tint pointer-coarse:h-11")}>
            <Trash2 size={14} aria-hidden /> ลบ
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------ one clip ------------------------------ */

function ClipInspector({ clip }: { clip: Clip }) {
  const s = useEditor.getState;
  const stored = useEditor((st) => st.inspectorTab);
  const isMain = useEditor((st) => mainTrack(st.project).id === clip.trackId);
  const magnet = useEditor((st) => st.magnet);
  const tabs = TABS_FOR[clip.type];
  const tab = tabs.includes(stored) ? stored : tabs[0];

  const patch = (p: Partial<Clip>) => s().commit((proj) => updateClip(proj, clip.id, p));
  // slider-style edits: one undo step per drag
  const livePatch = (p: Partial<Clip>) => s().live((proj) => updateClip(proj, clip.id, p));
  const begin = () => s().beginGesture();
  const end = () => s().endGesture();
  const g = { onStart: begin, onEnd: end };

  const tf = "transform" in clip ? clip.transform : null;
  const media = clip.type === "video" || clip.type === "image" ? clip : null;

  const position = tf && (
    <Section
      title="ตำแหน่งและขนาด"
      right={
        <button
          type="button"
          onClick={() =>
            editClip(clip.id, (c) => {
              // back to the middle at full size, and no keyframes left on these values
              let n = c;
              for (const p of ["x", "y", "scale", "rotation"] as const) n = clearKeys(n, p, nowIn(c));
              return "transform" in n ? ({ ...n, transform: { ...n.transform, x: 0.5, y: media ? 0.5 : n.transform.y, scale: 1, rotation: 0 } } as Clip) : n;
            })
          }
          className={cx(textAction, "text-ed-muted hover:text-ed-text")}
        >
          คืนค่าเดิม
        </button>
      }
    >
      <KeyedSlider clip={clip} prop="x" label="ซ้าย–ขวา" name="ตำแหน่งซ้าย–ขวา" min={-20} max={120} step={0.5} scale={100} format={(v) => `${v.toFixed(0)}%`} />
      <KeyedSlider clip={clip} prop="y" label="บน–ล่าง" name="ตำแหน่งบน–ล่าง" min={-20} max={120} step={0.5} scale={100} format={(v) => `${v.toFixed(0)}%`} />
      <KeyedSlider clip={clip} prop="scale" label="ขนาด" name="ขนาด" min={0.1} max={4} format={(v) => `${v.toFixed(2)}×`} />
      <KeyedSlider clip={clip} prop="rotation" label="หมุน" name="การหมุน" min={-180} max={180} step={1} format={(v) => `${Math.round(v)}°`} />
      <div className="flex flex-wrap gap-1.5">
        <Chip onClick={() => editClip(clip.id, (c) => writeValues(c, nowIn(c), { rotation: ((Math.round((propAt(c, "rotation", nowIn(c)) ?? 0) / 90) + 1) * 90) % 360 }))}>
          <span className="inline-flex items-center gap-1">
            <RotateCw size={13} aria-hidden /> หมุน 90°
          </span>
        </Chip>
        {media && (
          <>
            <Chip active={!!media.flipH} onClick={() => patch({ flipH: !media.flipH } as Partial<Clip>)}>
              <span className="inline-flex items-center gap-1">
                <FlipHorizontal2 size={13} aria-hidden /> กลับซ้ายขวา
              </span>
            </Chip>
            <Chip active={!!media.flipV} onClick={() => patch({ flipV: !media.flipV } as Partial<Clip>)}>
              <span className="inline-flex items-center gap-1">
                <FlipVertical2 size={13} aria-hidden /> กลับบนล่าง
              </span>
            </Chip>
          </>
        )}
      </div>
      <KeyedSlider clip={clip} prop="opacity" label="ทึบแสง" name="ความทึบแสง" min={0} max={1} format={(v) => `${Math.round(v * 100)}%`} />
      {media && (
        <>
          <Row label="การเต็มจอ">
            <Select
              value={media.fit}
              options={[
                { value: "cover", label: "เต็มจอ (ตัดขอบที่เกิน)" },
                { value: "contain", label: "พอดีจอ (เห็นทั้งภาพ)" },
              ]}
              onChange={(v) => patch({ fit: v } as Partial<Clip>)}
            />
          </Row>
          <Row label="ผสมกับชั้นล่าง">
            <Select
              value={media.blend ?? "normal"}
              options={Object.entries(BLEND_LABELS).map(([value, label]) => ({ value: value as BlendMode, label }))}
              onChange={(v) => patch({ blend: v === "normal" ? undefined : v } as Partial<Clip>)}
            />
          </Row>
        </>
      )}
    </Section>
  );

  const timing = (
    <Section title="เวลา">
      <Row label="เริ่มที่">
        {isMain && magnet ? (
          <span className="text-xs tabular-nums text-ed-text" title="แทร็กหลักชิดกันเอง ลากคลิปเพื่อสลับลำดับ">
            {fmtTime(clip.start, true)}
          </span>
        ) : (
          <NumberField value={clip.start} min={0} decimals={6} suffix="วิ" onChange={(v) => patch({ start: Math.max(0, v) })} />
        )}
      </Row>
      <Row label="ยาว">
        <NumberField value={clip.duration} min={0.1} decimals={6} suffix="วิ" onChange={(v) => s().commit((p) => fitMain(updateClip(p, clip.id, { duration: Math.max(0.1, v) }), clip.id))} />
      </Row>
    </Section>
  );

  return (
    <div className="flex h-full flex-col text-ed-text">
      <PanelHead title={KIND_LABEL[clip.type]} note={clip.type === "text" ? clip.text : (clip.name ?? "")} />
      {tabs.length > 1 && <Tabs label="เครื่องมือของคลิป" value={tab} options={tabs.map((t) => ({ value: t, label: TAB_LABEL[t] }))} onChange={(t) => s().setInspectorTab(t)} />}
      <div className="ed-scroll min-h-0 flex-1 overflow-y-auto pb-10">
        {clip.type === "image" && <SlotFiller clip={clip} />}
        {clip.aiNote && (
          <p className="mx-4 my-2 rounded-xl bg-note-sky px-3 py-2.5 text-xs leading-relaxed text-sky-ink">น้อง Edity ใส่ให้: {clip.aiNote}</p>
        )}

        {tab === "basic" && (
          <>
            {clip.type === "sticker" && (
              <Section title="สติกเกอร์">
                <Row label="อีโมจิ">
                  <input
                    value={clip.emoji}
                    aria-label="อีโมจิของสติกเกอร์"
                    onChange={(e) => patch({ emoji: e.target.value } as Partial<Clip>)}
                    className="w-20 rounded-lg bg-n-100 px-2 py-1 text-lg outline-none ring-1 ring-transparent focus:bg-white focus:ring-ed-accent pointer-coarse:min-h-11"
                  />
                </Row>
                <Row label="ขนาด">
                  <Slider value={clip.size} min={40} max={600} step={1} {...g} onChange={(v) => livePatch({ size: v } as Partial<Clip>)} format={(v) => `${v}`} />
                </Row>
              </Section>
            )}
            {clip.type === "effect" && (
              <Section title="เอฟเฟกต์">
                <Row label="แบบ">
                  <Select
                    value={clip.effect}
                    options={Object.entries(EFFECT_LABELS).map(([value, label]) => ({ value: value as EffectKind, label }))}
                    onChange={(v) => patch({ effect: v } as Partial<Clip>)}
                  />
                </Row>
                <Row label="ความแรง">
                  <Slider value={clip.intensity} min={0} max={1} {...g} onChange={(v) => livePatch({ intensity: v } as Partial<Clip>)} format={(v) => `${Math.round(v * 100)}%`} />
                </Row>
              </Section>
            )}
            {position}
            {media && <CropSection clip={media} patch={patch} livePatch={livePatch} g={g} />}
            {(clip.type === "image" || clip.type === "video") && !isMain && (
              <Section title="กรอบภาพ / PiP">
                <Row label="แบบ">
                  <Select
                    value={clip.frame ?? "none"}
                    options={Object.entries(FRAME_LABELS).map(([value, label]) => ({ value: value as ImageFrame, label }))}
                    onChange={(v) => patch({ frame: v === "none" ? undefined : v } as Partial<Clip>)}
                  />
                </Row>
              </Section>
            )}
            {media && <PictureHelpers clip={media} />}
            {timing}
          </>
        )}

        {tab === "text" && clip.type === "text" && (
          <>
            <TextSection clip={clip} patch={patch} livePatch={livePatch} g={g} />
            {position}
            {timing}
          </>
        )}

        {tab === "audio" && (clip.type === "video" || clip.type === "audio") && (
          <Section title="เสียงของคลิป">
            <KeyedSlider clip={clip} prop="volume" label="ระดับเสียง" name="ระดับเสียง" min={0} max={2} format={(v) => `${Math.round(v * 100)}%`} />
            <Row label="ค่อย ๆ ดังขึ้น">
              <Slider value={clip.fadeIn} min={0} max={5} step={0.1} {...g} onChange={(v) => livePatch({ fadeIn: v } as Partial<Clip>)} format={(v) => `${v.toFixed(1)} วิ`} />
            </Row>
            <Row label="ค่อย ๆ เบาลง">
              <Slider value={clip.fadeOut} min={0} max={5} step={0.1} {...g} onChange={(v) => livePatch({ fadeOut: v } as Partial<Clip>)} format={(v) => `${v.toFixed(1)} วิ`} />
            </Row>
            <Row label="ปิดเสียง">
              <Toggle label="ปิดเสียงคลิปนี้" checked={clip.muted} onChange={(v) => patch({ muted: v } as Partial<Clip>)} />
            </Row>
            {clip.type === "audio" && (
              <>
                <Row label="วนซ้ำ">
                  <Toggle label="วนซ้ำเมื่อคลิปยาวกว่าไฟล์เสียง" checked={!!clip.loop} onChange={(v) => patch({ loop: v } as Partial<Clip>)} />
                </Row>
                <Row label="เบาลงตอนพูด">
                  <Toggle label="ลดเสียงเพลงเองตอนมีเสียงพูด" checked={!!clip.duck} onChange={(v) => patch({ duck: v } as Partial<Clip>)} />
                </Row>
              </>
            )}
          </Section>
        )}
        {tab === "audio" && clip.type === "video" && <DetachSection clip={clip} />}
        {tab === "audio" && clip.type === "audio" && <BeatSection clip={clip} />}
        {tab === "audio" && (clip.type === "video" || clip.type === "audio") && <VoiceSection clip={clip} />}
        {tab === "audio" && clip.type === "audio" && timing}

        {tab === "speed" && (clip.type === "video" || clip.type === "audio") && (
          <Section title="ความเร็ว">
            <Row label={clip.speedCurve ? "ความเร็วเฉลี่ย" : "ความเร็ว"}>
              <Slider
                value={clip.speed}
                min={0.25}
                max={4}
                step={0.05}
                {...g}
                onChange={(v) => s().live((p) => fitMain(setSpeed(p, clip.id, v), clip.id))}
                format={(v) => `${v.toFixed(2)}×`}
              />
            </Row>
            <div className="flex flex-wrap gap-1.5">
              {[0.5, 0.75, 1, 1.25, 1.5, 2, 3].map((v) => (
                <Chip key={v} active={Math.abs(clip.speed - v) < 0.001} onClick={() => s().commit((p) => fitMain(setSpeed(p, clip.id, v), clip.id))}>
                  {v}×
                </Chip>
              ))}
            </div>
            <p className="text-xs leading-relaxed text-ed-muted">
              คลิปนี้จะยาว {fmtTime(clip.duration, true)} เสียงจะแหลมขึ้นเมื่อเร่ง และทุ้มลงเมื่อหน่วง ทั้งตอนดูตัวอย่างและในไฟล์ที่ส่งออก
            </p>
          </Section>
        )}
        {tab === "speed" && clip.type === "video" && <SpeedCurveSection clip={clip} />}

        {tab === "animation" && (clip.type === "text" || clip.type === "sticker" || clip.type === "video" || clip.type === "image") && (
          <>
            <Techniques clip={clip} isMain={isMain} />
            {media && <MotionBlurRow clip={media} />}
            <Section title="ตอนเข้าและตอนออก">
              <AnimRow label="เข้า" value={clip.animationIn} showGroups={clip.type === "text"} onChange={(a) => patch({ animationIn: a } as Partial<Clip>)} />
              <AnimRow label="ออก" value={clip.animationOut} onChange={(a) => patch({ animationOut: a } as Partial<Clip>)} />
            </Section>
            <Section title="ขยับระหว่างอยู่บนจอ">
              <MotionRow value={clip.motion} onChange={(m, live) => (live ? livePatch : patch)({ motion: m } as Partial<Clip>)} g={g} />
            </Section>
            {media && (
              <>
                <Section title="ทรานสิชันตอนเริ่มคลิป">
                  <Row label="แบบ">
                    <Select
                      value={media.transition?.type ?? "none"}
                      options={Object.entries(TRANSITION_LABELS).map(([value, label]) => ({ value: value as TransitionType, label }))}
                      onChange={(v) =>
                        patch({ transition: v === "none" ? undefined : { type: v, duration: Math.min(maxTransition(media), media.transition?.duration ?? TRANSITION_DEFAULT) } } as Partial<Clip>)
                      }
                    />
                  </Row>
                  {media.transition && (
                    <Row label="ยาว">
                      <Slider
                        value={Math.min(media.transition.duration, maxTransition(media))}
                        min={TRANSITION_MIN}
                        max={maxTransition(media)}
                        step={0.05}
                        {...g}
                        onChange={(v) => livePatch({ transition: { ...media.transition!, duration: v } } as Partial<Clip>)}
                        format={(v) => `${v.toFixed(2)} วิ`}
                      />
                    </Row>
                  )}
                  <p className="text-xs leading-relaxed text-ed-muted">
                    {cutInto(useEditor.getState().project, media.id)
                      ? "ผสมกับคลิปที่อยู่ชิดข้างหน้า กดปุ่มกลมบนรอยต่อในไทม์ไลน์เพื่อเลือกจากรายการเต็ม"
                      : "คลิปนี้ไม่มีคลิปอื่นชิดอยู่ข้างหน้า จึงเข้ามาจากพื้นหลัง"}
                  </p>
                </Section>
                <ZoomKeys clip={media} patch={patch} />
              </>
            )}
          </>
        )}

        {tab === "adjust" && media && <AdjustTab clip={media} patch={patch} livePatch={livePatch} g={g} />}
      </div>
    </div>
  );
}

type Gesture = { onStart: () => void; onEnd: () => void };

/** cut the picture's edges away; the frame presets cut evenly from both sides */
function CropSection({ clip, patch, livePatch, g }: { clip: VideoClip | ImageClip; patch: (p: Partial<Clip>) => void; livePatch: (p: Partial<Clip>) => void; g: Gesture }) {
  const ref = useRef<HTMLDivElement>(null);
  const asset = useEditor((s) => s.project.assets.find((a) => a.id === clip.assetId));
  const open = useEditor((s) => s.cropOpen);
  useEffect(() => {
    if (!open) return;
    ref.current?.scrollIntoView({ block: "start", behavior: "smooth" });
    const id = setTimeout(() => useEditor.setState({ cropOpen: false }), 1600);
    return () => clearTimeout(id);
  }, [open]);

  const crop: CropRect = clip.crop ?? { left: 0, top: 0, right: 0, bottom: 0 };
  const set = (p: Partial<CropRect>, live = true) => {
    const next = { ...crop, ...p };
    const none = next.left + next.top + next.right + next.bottom < 0.002;
    (live ? livePatch : patch)({ crop: none ? undefined : next } as Partial<Clip>);
  };
  const ratio = asset?.width && asset.height ? asset.width / asset.height : null;
  const toRatio = (r: number) => {
    if (!ratio) return;
    if (ratio > r) {
      const cut = (1 - r / ratio) / 2;
      patch({ crop: { left: cut, right: cut, top: 0, bottom: 0 } } as Partial<Clip>);
    } else {
      const cut = (1 - ratio / r) / 2;
      patch({ crop: { left: 0, right: 0, top: cut, bottom: cut } } as Partial<Clip>);
    }
  };
  const side = (label: string, key: keyof CropRect, opposite: keyof CropRect) => (
    <Row label={label}>
      <Slider value={crop[key] * 100} min={0} max={Math.max(0, 90 - crop[opposite] * 100)} step={0.5} {...g} onChange={(v) => set({ [key]: v / 100 })} format={(v) => `${v.toFixed(0)}%`} />
    </Row>
  );
  return (
    <div ref={ref} className={cx("transition-colors duration-500", open && "bg-note-sky/60")}>
      <Section
        title="ครอป"
        right={
          clip.crop && (
            <button type="button" onClick={() => patch({ crop: undefined } as Partial<Clip>)} className={cx(textAction, "text-ed-muted hover:text-ed-text")}>
              ไม่ครอป
            </button>
          )
        }
      >
        {ratio && (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="ครอปให้ได้สัดส่วน">
            {(
              [
                ["9:16", 9 / 16],
                ["4:5", 4 / 5],
                ["1:1", 1],
                ["16:9", 16 / 9],
              ] as const
            ).map(([l, r]) => (
              <Chip key={l} onClick={() => toRatio(r)}>
                {l}
              </Chip>
            ))}
          </div>
        )}
        {side("ตัดซ้าย", "left", "right")}
        {side("ตัดขวา", "right", "left")}
        {side("ตัดบน", "top", "bottom")}
        {side("ตัดล่าง", "bottom", "top")}
      </Section>
    </div>
  );
}

/** zoom keyframes: the picture eases from one key to the next; before the first and after the last it holds */
function ZoomKeys({ clip, patch }: { clip: VideoClip | ImageClip; patch: (p: Partial<Clip>) => void }) {
  const keys = [...(clip.zoom ?? [])].sort((a, b) => a.t - b.t);
  const set = (next: ZoomKey[]) => patch({ zoom: next.length ? [...next].sort((a, b) => a.t - b.t) : undefined } as Partial<Clip>);
  const add = () => {
    const st = useEditor.getState();
    const t = Math.max(0, Math.min(clip.duration, st.currentTime - clip.start));
    if (keys.some((k) => Math.abs(k.t - t) < 0.03)) return st.say("มีคีย์ซูมอยู่ที่หัวอ่านแล้ว");
    // the first key keeps the picture as it is; later ones push in
    set([...keys, { t, scale: keys.length ? 1.3 : 1, x: 0.5, y: 0.5 }]);
  };
  const edit = (i: number, p: Partial<ZoomKey>) => set(keys.map((k, j) => (j === i ? { ...k, ...p } : k)));
  return (
    <Section
      title="ซูมตามจังหวะ (คีย์เฟรม)"
      right={
        <button type="button" onClick={add} className={cx(btn.line, "h-8 px-2.5 text-xs pointer-coarse:h-11")}>
          <Plus size={13} aria-hidden /> คีย์ที่หัวอ่าน
        </button>
      }
    >
      {keys.length === 0 ? (
        <p className="text-xs leading-relaxed text-ed-muted">วางหัวอ่านตรงจุดเริ่มซูมแล้วเพิ่มคีย์ จากนั้นเลื่อนไปจุดที่อยากให้ซูมสุดแล้วเพิ่มอีกคีย์ ภาพจะค่อย ๆ ขยายจากคีย์แรกไปคีย์ที่สอง</p>
      ) : (
        <>
          <div className="grid grid-cols-[1fr_1fr_1fr_1fr_auto] items-center gap-1.5 text-xs text-ed-muted">
            <span>วินาทีที่</span>
            <span>ซูม (เท่า)</span>
            <span>จุดเน้น X%</span>
            <span>จุดเน้น Y%</span>
            <span className="w-8" />
            {keys.map((k, i) => (
              <div key={i} className="contents">
                <NumberField value={k.t} min={0} max={clip.duration} step={0.1} decimals={6} onChange={(v) => edit(i, { t: Math.max(0, Math.min(clip.duration, v)) })} />
                <NumberField value={k.scale} min={1} max={4} step={0.05} onChange={(v) => edit(i, { scale: Math.max(1, Math.min(4, v)) })} />
                <NumberField value={k.x * 100} min={0} max={100} step={1} onChange={(v) => edit(i, { x: Math.max(0, Math.min(100, v)) / 100 })} />
                <NumberField value={k.y * 100} min={0} max={100} step={1} onChange={(v) => edit(i, { y: Math.max(0, Math.min(100, v)) / 100 })} />
                <IconButton label={`ลบคีย์ซูมที่ ${k.t.toFixed(1)} วินาที`} onClick={() => set(keys.filter((_, j) => j !== i))}>
                  <Trash2 size={14} />
                </IconButton>
              </div>
            ))}
          </div>
          <button type="button" onClick={() => set([])} className={cx(textAction, "text-bad")}>
            ลบซูมทั้งหมด
          </button>
        </>
      )}
    </Section>
  );
}

/** keeps moving while on screen (float, sway, pulse…) */
function MotionRow({ value, onChange, g }: { value?: LoopMotion; onChange: (m: LoopMotion | undefined, live?: boolean) => void; g: Gesture }) {
  return (
    <>
      <Row label="แบบ">
        <Select
          value={value?.type ?? "none"}
          options={Object.entries(MOTION_LABELS).map(([v, label]) => ({ value: v as LoopMotionType, label }))}
          onChange={(v) => onChange(v === "none" ? undefined : { type: v, ...MOTION_DEFAULTS[v as Exclude<LoopMotionType, "none">] })}
        />
      </Row>
      {value && (
        <>
          <Row label="แรง">
            <Slider value={value.amount} min={0.05} max={1} {...g} onChange={(v) => onChange({ ...value, amount: v }, true)} format={(v) => `${Math.round(v * 100)}%`} />
          </Row>
          <Row label="รอบต่อวินาที">
            <Slider value={value.speed} min={0.05} max={3} step={0.05} {...g} onChange={(v) => onChange({ ...value, speed: v }, true)} format={(v) => v.toFixed(2)} />
          </Row>
        </>
      )}
    </>
  );
}

function AnimRow({ label, value, showGroups, onChange }: { label: string; value?: ClipAnimation; showGroups?: boolean; onChange: (a?: ClipAnimation) => void }) {
  const active = value?.type ?? "none";
  const pick = (v: AnimationType) => onChange(v === "none" ? undefined : { type: v, duration: value?.duration ?? (v === "tracking-in" || v === "wave" || v === "letter-pop" ? 0.42 : 0.32) });
  return (
    <div className="space-y-2">
      <Row label={label}>
        <Select value={active} options={animOptions} onChange={pick} />
        {value && (
          <div className="w-20 shrink-0">
            <NumberField value={value.duration} step={0.05} min={0.05} suffix="วิ" onChange={(d) => onChange({ ...value, duration: Math.max(0.05, d) })} />
          </div>
        )}
      </Row>
      {showGroups && (
        <div className="space-y-2 rounded-xl bg-n-100 p-2.5 [&_input[type=number]]:bg-white">
          {ANIMATION_GROUPS.map((grp) => (
            <div key={grp.id}>
              <p className="mb-1 text-xs font-medium text-ed-muted">{grp.label}</p>
              <div className="flex flex-wrap gap-1">
                {grp.items.map((id) => (
                  <Chip key={id} active={active === id} onClick={() => pick(id as AnimationType)}>
                    {ANIMATION_LABELS[id]}
                  </Chip>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** colour tab: the plain settings, then the per-pixel tools when this browser can draw them */
function AdjustTab({ clip, patch, livePatch, g }: { clip: VideoClip | ImageClip; patch: (p: Partial<Clip>) => void; livePatch: (p: Partial<Clip>) => void; g: Gesture }) {
  const stage = useStageSupport();
  const onFilter = (f: FilterSettings, live?: boolean) => (live ? livePatch : patch)({ filter: f } as Partial<Clip>);
  return (
    <>
      <FilterSection filter={clip.filter} onChange={onFilter} g={g} stage={stage} />
      {stage ? (
        <>
          <ToneCurve filter={clip.filter} onChange={onFilter} g={g} />
          <ColorFamilies filter={clip.filter} onChange={onFilter} g={g} />
          <GreenScreen clip={clip} patch={patch} livePatch={livePatch} g={g} />
          <MaskSection clip={clip} patch={patch} livePatch={livePatch} g={g} />
        </>
      ) : (
        <StageMissing inUse={needsStage(clip)} />
      )}
    </>
  );
}

function FilterSection({ filter, onChange, g, stage }: { filter: FilterSettings; onChange: (f: FilterSettings, live?: boolean) => void; g: Gesture; stage: boolean }) {
  const set = (p: Partial<FilterSettings>) => onChange({ ...filter, ...p, preset: "custom" }, true);
  const changed = JSON.stringify({ ...DEFAULT_FILTER, ...filter, preset: "none" }) !== JSON.stringify({ ...DEFAULT_FILTER, preset: "none" });
  const pct = (v: number) => `${v > 0 ? "+" : ""}${Math.round(v * 100)}`;
  return (
    <>
      <Section
        title="ฟิลเตอร์สำเร็จรูป"
        right={
          changed && (
            <button type="button" onClick={() => onChange({ ...DEFAULT_FILTER })} className={cx(textAction, "text-ed-muted hover:text-ed-text")}>
              คืนค่าเดิม
            </button>
          )
        }
      >
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(FILTER_PRESETS).map(([id, f]) => (
            <Chip key={id} active={filter.preset === id} onClick={() => onChange({ preset: id, ...f.values })}>
              {f.label}
            </Chip>
          ))}
        </div>
      </Section>
      <Section title="แสง">
        <Row label="ความสว่าง">
          <Slider value={filter.brightness} min={0.5} max={1.6} {...g} onChange={(v) => set({ brightness: v })} format={(v) => pct(v - 1)} />
        </Row>
        <Row label="คอนทราสต์">
          <Slider value={filter.contrast} min={0.5} max={1.6} {...g} onChange={(v) => set({ contrast: v })} format={(v) => pct(v - 1)} />
        </Row>
        {stage && <LightDetailRows filter={filter} set={set} g={g} />}
        <Row label="ซีดจาง">
          <Slider value={filter.fade ?? 0} min={0} max={1} {...g} onChange={(v) => set({ fade: v < 0.01 ? undefined : v })} format={(v) => `${Math.round(v * 100)}`} />
        </Row>
        <Row label="ขอบมืด">
          <Slider value={filter.vignette} min={0} max={1} {...g} onChange={(v) => set({ vignette: v })} format={(v) => `${Math.round(v * 100)}`} />
        </Row>
      </Section>
      <Section title="สี">
        <Row label="ความสด">
          <Slider value={filter.saturation} min={0} max={2} {...g} onChange={(v) => set({ saturation: v })} format={(v) => pct(v - 1)} />
        </Row>
        <Row label="เย็น–อุ่น">
          <Slider value={filter.temperature} min={-1} max={1} {...g} onChange={(v) => set({ temperature: v })} format={pct} />
        </Row>
        <Row label="เขียว–ชมพู">
          <Slider value={filter.tint ?? 0} min={-1} max={1} {...g} onChange={(v) => set({ tint: Math.abs(v) < 0.01 ? undefined : v })} format={pct} />
        </Row>
        <Row label="เฉดสี">
          <Slider value={filter.hue ?? 0} min={-180} max={180} step={1} {...g} onChange={(v) => set({ hue: Math.abs(v) < 1 ? undefined : v })} format={(v) => `${Math.round(v)}°`} />
        </Row>
      </Section>
      <Section title="ความคมและเนื้อภาพ">
        {stage && <SharpGrainRows filter={filter} set={set} g={g} />}
        <Row label="เบลอ">
          <Slider value={filter.blur} min={0} max={20} step={0.5} {...g} onChange={(v) => set({ blur: v })} format={(v) => v.toFixed(1)} />
        </Row>
      </Section>
    </>
  );
}

/** weights each video font really ships; any other value would be faked or snapped by the browser */
const FONT_WEIGHTS: Record<string, number[]> = {
  kanit: [400, 500, 600, 700, 800],
  prompt: [400, 500, 600, 700, 800],
  pridi: [400, 500, 600, 700],
  "noto-sans-thai": [400, 500, 600, 700, 800],
  "chakra-petch": [400, 600, 700],
  mitr: [400, 600],
  itim: [400],
  sriracha: [400],
};
const WEIGHT_LABEL: Record<number, string> = { 400: "ปกติ", 500: "กลาง", 600: "หนา", 700: "หนามาก", 800: "หนาสุด" };
function weightOptions(font: string, current: number) {
  const list = FONT_WEIGHTS[font] ?? [400, 600, 800];
  const all = list.includes(current) ? list : [...list, current].sort((a, b) => a - b);
  return all.map((w) => ({ value: String(w), label: WEIGHT_LABEL[w] ?? String(w) }));
}

/** letters for French, Italian, Spanish, German and Vietnamese names that a Thai keyboard cannot type */
const ACCENT_GROUPS: { label: string; chars: string }[] = [
  { label: "a", chars: "àáâäãå" },
  { label: "e", chars: "èéêë" },
  { label: "i o u", chars: "ìíîïòóôöõùúûü" },
  { label: "อื่น ๆ", chars: "çñßœæÿ" },
];
/** "senae'" typed on a Thai keyboard: offer the letter with its mark, never change it unasked */
function TypedAccentFix({ text, onFix }: { text: string; onFix: (text: string) => void }) {
  const fix = useMemo(() => typedAccents(text), [text]);
  if (!fix.pairs.length) return null;
  return (
    <button
      type="button"
      onClick={() => onFix(fix.result)}
      className="mt-1.5 w-full rounded-xl bg-n-100 px-3 py-2 text-left text-xs text-ed-text hover:bg-n-200 pointer-coarse:min-h-11"
    >
      เปลี่ยน {typedAccentsLabel(fix.pairs)}
    </button>
  );
}

function AccentKeys({ onPick }: { onPick: (ch: string) => void }) {
  const [open, setOpen] = useState(false);
  const [upper, setUpper] = useState(false);
  return (
    <div className="mt-1.5">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="rounded-md px-1.5 py-1 text-xs text-ed-muted underline-offset-2 hover:text-ed-text hover:underline pointer-coarse:min-h-11"
      >
        {open ? "ซ่อนตัวอักษรมีเครื่องหมาย" : "ใส่ é à ç ñ"}
      </button>
      {open && (
        <div className="mt-1 grid grid-cols-1 gap-1.5 rounded-xl bg-n-100 p-2.5">
          <label className="flex items-center gap-2 text-xs text-ed-muted pointer-coarse:min-h-11">
            <input type="checkbox" checked={upper} onChange={(e) => setUpper(e.target.checked)} className="size-4 pointer-coarse:size-5" />
            ตัวพิมพ์ใหญ่
          </label>
          {ACCENT_GROUPS.map((g) => (
            <div key={g.label} className="flex flex-wrap gap-1" role="group" aria-label={`ตัวอักษรกลุ่ม ${g.label}`}>
              {[...g.chars].map((c) => {
                const ch = upper && c !== "ß" ? c.toLocaleUpperCase("fr") : c;
                return (
                  <button
                    key={c}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => onPick(ch)}
                    aria-label={`ใส่ ${ch}`}
                    className="grid h-8 min-w-8 place-items-center rounded-lg bg-white px-1 text-sm text-ed-text hover:bg-n-200 pointer-coarse:h-11 pointer-coarse:min-w-11"
                  >
                    {ch}
                  </button>
                );
              })}
            </div>
          ))}
          <p className="text-xs text-ed-muted">พิมพ์ {"e'"} แล้วกดปุ่มเปลี่ยนเป็น é ที่ขึ้นใต้ช่องข้อความก็ได้ บน Mac กด Option ค้างแล้วกดตัวอักษร หรือกดตัวอักษรค้างไว้ก็เลือกได้เช่นกัน</p>
        </div>
      )}
    </div>
  );
}

function TextSection({
  clip,
  patch,
  livePatch,
  g,
}: {
  clip: Extract<Clip, { type: "text" }>;
  patch: (p: Partial<Clip>) => void;
  livePatch: (p: Partial<Clip>) => void;
  g: Gesture;
}) {
  const st = clip.style;
  const setStyle = (p: Partial<TextStyle>) => patch({ style: { ...st, ...p } } as Partial<Clip>);
  const liveStyle = (p: Partial<TextStyle>) => livePatch({ style: { ...st, ...p } } as Partial<Clip>);
  const input = "w-full rounded-lg bg-n-100 px-2.5 text-ed-text outline-none ring-1 ring-transparent placeholder:text-n-600 focus:bg-white focus:ring-ed-accent";
  const textRef = useRef<HTMLTextAreaElement>(null);
  // composed form: "e" + a combining acute becomes one "é", so it measures and draws as one letter
  const setText = (v: string) => {
    const text = v.normalize("NFC");
    patch({ text, name: text.slice(0, 24) } as Partial<Clip>);
  };
  const insertChar = (ch: string) => {
    const el = textRef.current;
    const at = el ? el.selectionStart : clip.text.length;
    const end = el ? el.selectionEnd : at;
    setText(clip.text.slice(0, at) + ch + clip.text.slice(end));
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      el.setSelectionRange(at + ch.length, at + ch.length);
    });
  };
  return (
    <>
      <Section title="ข้อความ">
        <textarea
          ref={textRef}
          aria-label="ข้อความ"
          value={clip.text}
          onChange={(e) => setText(e.target.value)}
          rows={3}
          className={cx(input, "resize-none py-2 text-sm")}
        />
        <TypedAccentFix text={clip.text} onFix={setText} />
        <AccentKeys onPick={insertChar} />
        <Row label="เน้นคำ">
          <input
            value={(clip.highlights ?? []).join(", ")}
            placeholder="คั่นด้วย , เช่น ติดทน, 290.-"
            onChange={(e) => patch({ highlights: e.target.value.split(",").map((x) => x.trim()).filter(Boolean) } as Partial<Clip>)}
            className={cx(input, "py-1.5 text-xs pointer-coarse:min-h-11")}
          />
        </Row>
        <Row label="สไตล์">
          <Select
            value={""}
            options={[{ value: "", label: "เลือกสไตล์สำเร็จรูป…" }, ...Object.entries(TEXT_PRESETS).map(([value, p]) => ({ value, label: p.label }))]}
            onChange={(v) => v && patch({ style: { ...TEXT_PRESETS[v].style }, role: TEXT_PRESETS[v].role } as Partial<Clip>)}
          />
        </Row>
      </Section>
      <Section title="ตัวอักษร">
        <Row label="ฟอนต์">
          <Select value={st.font} options={Object.entries(VIDEO_FONTS).map(([value, f]) => ({ value, label: f.label }))} onChange={(v) => setStyle({ font: v })} />
        </Row>
        <Row label="ขนาด">
          <Slider value={st.size} min={20} max={200} step={1} {...g} onChange={(v) => liveStyle({ size: v })} format={(v) => `${v}`} />
        </Row>
        <Row label="น้ำหนัก">
          <Select
            value={String(st.weight)}
            options={weightOptions(st.font, st.weight)}
            onChange={(v) => setStyle({ weight: parseInt(v) })}
          />
        </Row>
        <Row label="จัดวาง">
          <Select
            value={st.align}
            options={[
              { value: "left", label: "ชิดซ้าย" },
              { value: "center", label: "กึ่งกลาง" },
              { value: "right", label: "ชิดขวา" },
            ]}
            onChange={(v) => setStyle({ align: v })}
          />
        </Row>
        <Row label="กว้างสุด">
          <Slider value={st.maxWidth} min={0.3} max={1} {...g} onChange={(v) => liveStyle({ maxWidth: v })} format={(v) => `${Math.round(v * 100)}%`} />
        </Row>
        <Row label="สีตัวอักษร">
          <ColorField value={st.color} onChange={(v) => setStyle({ color: v })} />
        </Row>
        <Row label="สีคำเน้น">
          <ColorField value={st.highlightColor} onChange={(v) => setStyle({ highlightColor: v })} />
        </Row>
        <Row label="ขีดเส้นใต้">
          <Toggle label="ขีดเส้นใต้บรรทัดสุดท้าย" checked={!!st.underline} onChange={(v) => setStyle({ underline: v || undefined })} />
        </Row>
        <Row label="โค้ง">
          <Slider value={st.arc ?? 0} min={-60} max={60} step={1} {...g} onChange={(v) => liveStyle({ arc: Math.abs(v) < 3 ? undefined : v })} format={(v) => (Math.abs(v) < 3 ? "ตรง" : `${Math.round(v)}°`)} />
        </Row>
      </Section>
      <Section title="ขอบ พื้นหลัง เงา">
        <Row label="ขอบ">
          <Slider value={st.strokeWidth} min={0} max={20} step={0.5} {...g} onChange={(v) => liveStyle({ strokeWidth: v })} format={(v) => v.toFixed(1)} />
        </Row>
        {st.strokeWidth > 0 && (
          <Row label="สีขอบ">
            <ColorField value={st.strokeColor} onChange={(v) => setStyle({ strokeColor: v })} />
          </Row>
        )}
        <Row label="พื้นหลัง">
          <Toggle label="พื้นหลังข้อความ" checked={!!st.background} onChange={(v) => setStyle({ background: v ? "#ffd6e7" : null })} />
        </Row>
        {st.background && (
          <Row label="สีพื้น">
            <ColorField value={st.background} onChange={(v) => setStyle({ background: v })} />
          </Row>
        )}
        <Row label="เงา">
          <Toggle label="เงาข้อความ" checked={st.shadow} onChange={(v) => setStyle({ shadow: v })} />
        </Row>
      </Section>
    </>
  );
}
