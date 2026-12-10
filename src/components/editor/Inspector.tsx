"use client";

import { MousePointerClick, Sparkles } from "lucide-react";
import { useEditor } from "@/lib/editor/store";
import type { AnimationType, Clip, ClipAnimation, EffectKind, FilterSettings, ImageFrame, LoopMotion, LoopMotionType, TextStyle, Transform, TransitionType } from "@/lib/editor/types";
import { ANIMATION_LABELS, EFFECT_LABELS, FILTER_PRESETS, FRAME_LABELS, MOTION_DEFAULTS, MOTION_LABELS, TEXT_PRESETS, TRANSITION_LABELS } from "@/lib/editor/presets";
import { VIDEO_FONTS } from "@/app/fonts";
import { setSpeed, updateClip } from "@/lib/editor/ops";
import { ColorField, NumberField, Row, Section, Select, Slider, Toggle } from "./ui";
import { SlotFiller } from "./SlotFiller";

const animOptions = Object.entries(ANIMATION_LABELS).map(([value, label]) => ({ value: value as AnimationType, label }));

export function Inspector() {
  const clip = useEditor((s) => (s.selection.length === 1 ? s.project.clips.find((c) => c.id === s.selection[0]) : undefined));
  const count = useEditor((s) => s.selection.length);

  if (!clip) {
    return (
      <div className="grid h-full place-items-center p-6 text-center text-xs text-ed-muted">
        <div>
          <MousePointerClick className="mx-auto mb-2" size={22} />
          {count > 1 ? `เลือกอยู่ ${count} ชิ้น — เลือกทีละชิ้นเพื่อแก้คุณสมบัติ` : "คลิกคลิปในไทม์ไลน์หรือในจอพรีวิวเพื่อแก้คุณสมบัติ"}
        </div>
      </div>
    );
  }
  return <ClipInspector key={clip.id} clip={clip} />;
}

function ClipInspector({ clip }: { clip: Clip }) {
  const s = useEditor.getState;
  const patch = (p: Partial<Clip>) => s().commit((proj) => updateClip(proj, clip.id, p));
  // slider-style edits: one undo step per drag
  const livePatch = (p: Partial<Clip>) => s().live((proj) => updateClip(proj, clip.id, p));
  const begin = () => s().beginGesture();
  const end = () => s().endGesture();

  const tf = "transform" in clip ? clip.transform : null;
  const setTf = (p: Partial<Transform>, live = false) => (live ? livePatch : patch)({ transform: { ...tf!, ...p } } as Partial<Clip>);

  return (
    <div className="ed-scroll h-full overflow-y-auto pb-10 text-ed-text">
      {clip.type === "image" && <SlotFiller clip={clip} />}
      {clip.aiNote && (
        <div className="m-3 flex gap-2 rounded-lg bg-ed-accent/10 p-2.5 text-[11px] leading-relaxed text-ed-accent ring-1 ring-ed-accent/30">
          <Sparkles size={14} className="mt-0.5 shrink-0" />
          <span>AI: {clip.aiNote}</span>
        </div>
      )}

      <Section title="เวลา">
        <Row label="เริ่ม (วิ)">
          <NumberField value={clip.start} min={0} onChange={(v) => patch({ start: Math.max(0, v) })} />
        </Row>
        <Row label="ยาว (วิ)">
          <NumberField value={clip.duration} min={0.1} onChange={(v) => patch({ duration: Math.max(0.1, v) })} />
        </Row>
      </Section>

      {clip.type === "text" && <TextSection clip={clip} patch={patch} />}
      {clip.type === "sticker" && (
        <Section title="สติกเกอร์">
          <Row label="อีโมจิ">
            <input
              value={clip.emoji}
              onChange={(e) => patch({ emoji: e.target.value } as Partial<Clip>)}
              className="w-20 rounded-md bg-ed-panel-2 px-2 py-1 text-lg outline-none ring-1 ring-ed-line"
            />
          </Row>
          <Row label="ขนาด">
            <Slider value={clip.size} min={40} max={600} step={1} onStart={begin} onEnd={end} onChange={(v) => livePatch({ size: v } as Partial<Clip>)} format={(v) => `${v}`} />
          </Row>
        </Section>
      )}

      {tf && (
        <Section title="ตำแหน่งและขนาด">
          <Row label="X (%)">
            <Slider value={tf.x * 100} min={-20} max={120} step={0.5} onStart={begin} onEnd={end} onChange={(v) => setTf({ x: v / 100 }, true)} format={(v) => v.toFixed(0)} />
          </Row>
          <Row label="Y (%)">
            <Slider value={tf.y * 100} min={-20} max={120} step={0.5} onStart={begin} onEnd={end} onChange={(v) => setTf({ y: v / 100 }, true)} format={(v) => v.toFixed(0)} />
          </Row>
          <Row label="สเกล">
            <Slider value={tf.scale} min={0.1} max={4} onStart={begin} onEnd={end} onChange={(v) => setTf({ scale: v }, true)} format={(v) => `${v.toFixed(2)}×`} />
          </Row>
          <Row label="หมุน">
            <Slider value={tf.rotation} min={-180} max={180} step={1} onStart={begin} onEnd={end} onChange={(v) => setTf({ rotation: v }, true)} format={(v) => `${v}°`} />
          </Row>
          <Row label="ทึบแสง">
            <Slider value={tf.opacity} min={0} max={1} onStart={begin} onEnd={end} onChange={(v) => setTf({ opacity: v }, true)} format={(v) => `${Math.round(v * 100)}%`} />
          </Row>
          {(clip.type === "video" || clip.type === "image") && (
            <Row label="การเต็มจอ">
              <Select
                value={clip.fit}
                options={[
                  { value: "cover", label: "เต็มจอ (ครอป)" },
                  { value: "contain", label: "พอดีจอ (ไม่ครอป)" },
                ]}
                onChange={(v) => patch({ fit: v } as Partial<Clip>)}
              />
            </Row>
          )}
          <button type="button" onClick={() => setTf({ x: 0.5, y: clip.type === "video" || clip.type === "image" ? 0.5 : tf.y, scale: 1, rotation: 0 })} className="text-[11px] text-ed-muted underline-offset-2 hover:text-white hover:underline">
            รีเซ็ตตำแหน่ง
          </button>
        </Section>
      )}

      {(clip.type === "video" || clip.type === "audio") && (
        <Section title="เสียงและความเร็ว">
          <Row label="ความเร็ว">
            <Select
              value={String(clip.speed)}
              options={["0.5", "0.75", "1", "1.25", "1.5", "2", "3"].map((v) => ({ value: v, label: `${v}×` }))}
              onChange={(v) => s().commit((p) => setSpeed(p, clip.id, parseFloat(v)))}
            />
          </Row>
          <Row label="ระดับเสียง">
            <Slider value={clip.volume} min={0} max={2} onStart={begin} onEnd={end} onChange={(v) => livePatch({ volume: v } as Partial<Clip>)} format={(v) => `${Math.round(v * 100)}%`} />
          </Row>
          <Row label="เฟดเข้า">
            <Slider value={clip.fadeIn} min={0} max={5} step={0.1} onStart={begin} onEnd={end} onChange={(v) => livePatch({ fadeIn: v } as Partial<Clip>)} format={(v) => `${v.toFixed(1)}s`} />
          </Row>
          <Row label="เฟดออก">
            <Slider value={clip.fadeOut} min={0} max={5} step={0.1} onStart={begin} onEnd={end} onChange={(v) => livePatch({ fadeOut: v } as Partial<Clip>)} format={(v) => `${v.toFixed(1)}s`} />
          </Row>
          <Row label="ปิดเสียง">
            <Toggle label="ปิดเสียง" checked={clip.muted} onChange={(v) => patch({ muted: v } as Partial<Clip>)} />
          </Row>
          {clip.type === "audio" && (
            <>
              <Row label="วนซ้ำ">
                <Toggle label="วนซ้ำ" checked={!!clip.loop} onChange={(v) => patch({ loop: v } as Partial<Clip>)} />
              </Row>
              <Row label="ลดเมื่อพูด">
                <Toggle label="ลดเสียงเพลงอัตโนมัติตอนมีเสียงพูด" checked={!!clip.duck} onChange={(v) => patch({ duck: v } as Partial<Clip>)} />
              </Row>
            </>
          )}
        </Section>
      )}

      {(clip.type === "video" || clip.type === "image") && (
        <>
          <FilterSection filter={clip.filter} onChange={(f, live) => (live ? livePatch : patch)({ filter: f } as Partial<Clip>)} begin={begin} end={end} />
          <Section title="ทรานสิชัน (ต้นคลิป)">
            <Row label="แบบ">
              <Select
                value={clip.transition?.type ?? "none"}
                options={Object.entries(TRANSITION_LABELS).map(([value, label]) => ({ value: value as TransitionType, label }))}
                onChange={(v) => patch({ transition: v === "none" ? undefined : { type: v, duration: clip.transition?.duration ?? 0.4 } } as Partial<Clip>)}
              />
            </Row>
            {clip.transition && (
              <Row label="ยาว">
                <Slider value={clip.transition.duration} min={0.1} max={2} step={0.05} onChange={(v) => patch({ transition: { ...clip.transition!, duration: v } } as Partial<Clip>)} format={(v) => `${v.toFixed(2)}s`} />
              </Row>
            )}
          </Section>
          {clip.zoom && clip.zoom.length > 0 && (
            <Section title="ซูมเน้น (keyframe)">
              <p className="text-[11px] text-ed-muted">{clip.zoom.length} คีย์ · สูงสุด {Math.max(...clip.zoom.map((z) => z.scale)).toFixed(2)}×</p>
              <button type="button" onClick={() => patch({ zoom: undefined } as Partial<Clip>)} className="text-[11px] text-rose-300 hover:underline">
                ลบซูม
              </button>
            </Section>
          )}
        </>
      )}

      {(clip.type === "text" || clip.type === "sticker" || clip.type === "video" || clip.type === "image") && (
        <Section title="แอนิเมชัน">
          <AnimRow label="เข้า" value={clip.animationIn} onChange={(a) => patch({ animationIn: a } as Partial<Clip>)} />
          <AnimRow label="ออก" value={clip.animationOut} onChange={(a) => patch({ animationOut: a } as Partial<Clip>)} />
          {(clip.type === "text" || clip.type === "sticker" || (clip.type === "image" && clip.trackId !== "main")) && (
            <MotionRow value={clip.motion} onChange={(m) => patch({ motion: m } as Partial<Clip>)} />
          )}
        </Section>
      )}

      {clip.type === "image" && clip.trackId !== "main" && (
        <Section title="กรอบภาพ">
          <Row label="แบบ">
            <Select
              value={clip.frame ?? "none"}
              options={Object.entries(FRAME_LABELS).map(([value, label]) => ({ value: value as ImageFrame, label }))}
              onChange={(v) => patch({ frame: v === "none" ? undefined : v } as Partial<Clip>)}
            />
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
            <Slider value={clip.intensity} min={0} max={1} onStart={begin} onEnd={end} onChange={(v) => livePatch({ intensity: v } as Partial<Clip>)} format={(v) => `${Math.round(v * 100)}%`} />
          </Row>
        </Section>
      )}
    </div>
  );
}

/** keeps moving while on screen (float, sway, pulse…) */
function MotionRow({ value, onChange }: { value?: LoopMotion; onChange: (m?: LoopMotion) => void }) {
  return (
    <>
      <Row label="ขยับค้าง">
        <Select
          value={value?.type ?? "none"}
          options={Object.entries(MOTION_LABELS).map(([v, label]) => ({ value: v as LoopMotionType, label }))}
          onChange={(v) => onChange(v === "none" ? undefined : { type: v, ...MOTION_DEFAULTS[v as Exclude<LoopMotionType, "none">] })}
        />
      </Row>
      {value && (
        <Row label="แรง">
          <Slider value={value.amount} min={0.05} max={1} onChange={(v) => onChange({ ...value, amount: v })} format={(v) => `${Math.round(v * 100)}%`} />
        </Row>
      )}
    </>
  );
}

function AnimRow({ label, value, onChange }: { label: string; value?: ClipAnimation; onChange: (a?: ClipAnimation) => void }) {
  return (
    <Row label={label}>
      <Select
        value={value?.type ?? "none"}
        options={animOptions}
        onChange={(v) => onChange(v === "none" ? undefined : { type: v, duration: value?.duration ?? 0.4 })}
      />
      {value && (
        <div className="w-16 shrink-0">
          <NumberField value={value.duration} step={0.05} min={0.05} suffix="s" onChange={(d) => onChange({ ...value, duration: Math.max(0.05, d) })} />
        </div>
      )}
    </Row>
  );
}

function FilterSection({
  filter,
  onChange,
  begin,
  end,
}: {
  filter: FilterSettings;
  onChange: (f: FilterSettings, live?: boolean) => void;
  begin: () => void;
  end: () => void;
}) {
  const set = (p: Partial<FilterSettings>) => onChange({ ...filter, ...p, preset: "custom" }, true);
  return (
    <Section title="ฟิลเตอร์และปรับภาพ">
      <Row label="พรีเซ็ต">
        <Select
          value={FILTER_PRESETS[filter.preset] ? filter.preset : "none"}
          options={Object.entries(FILTER_PRESETS).map(([value, f]) => ({ value, label: f.label }))}
          onChange={(v) => onChange({ preset: v, ...FILTER_PRESETS[v].values })}
        />
      </Row>
      <Row label="ความสว่าง">
        <Slider value={filter.brightness} min={0.5} max={1.6} onStart={begin} onEnd={end} onChange={(v) => set({ brightness: v })} />
      </Row>
      <Row label="คอนทราสต์">
        <Slider value={filter.contrast} min={0.5} max={1.6} onStart={begin} onEnd={end} onChange={(v) => set({ contrast: v })} />
      </Row>
      <Row label="ความสด">
        <Slider value={filter.saturation} min={0} max={2} onStart={begin} onEnd={end} onChange={(v) => set({ saturation: v })} />
      </Row>
      <Row label="อุณหภูมิ">
        <Slider value={filter.temperature} min={-1} max={1} onStart={begin} onEnd={end} onChange={(v) => set({ temperature: v })} />
      </Row>
      <Row label="ขอบมืด">
        <Slider value={filter.vignette} min={0} max={1} onStart={begin} onEnd={end} onChange={(v) => set({ vignette: v })} />
      </Row>
      <Row label="เบลอ">
        <Slider value={filter.blur} min={0} max={20} step={0.5} onStart={begin} onEnd={end} onChange={(v) => set({ blur: v })} format={(v) => v.toFixed(1)} />
      </Row>
    </Section>
  );
}

function TextSection({ clip, patch }: { clip: Extract<Clip, { type: "text" }>; patch: (p: Partial<Clip>) => void }) {
  const st = clip.style;
  const setStyle = (p: Partial<TextStyle>) => patch({ style: { ...st, ...p } } as Partial<Clip>);
  return (
    <>
      <Section title="ข้อความ">
        <textarea
          value={clip.text}
          onChange={(e) => patch({ text: e.target.value, name: e.target.value.slice(0, 24) } as Partial<Clip>)}
          rows={3}
          className="w-full resize-none rounded-md bg-ed-panel-2 p-2 text-sm outline-none ring-1 ring-ed-line focus:ring-ed-accent/60"
        />
        <Row label="เน้นคำ">
          <input
            value={(clip.highlights ?? []).join(", ")}
            placeholder="คั่นด้วย , เช่น ติดทน, 290.-"
            onChange={(e) => patch({ highlights: e.target.value.split(",").map((x) => x.trim()).filter(Boolean) } as Partial<Clip>)}
            className="w-full rounded-md bg-ed-panel-2 px-2 py-1 text-xs outline-none ring-1 ring-ed-line"
          />
        </Row>
        <Row label="สไตล์">
          <Select
            value={""}
            options={[{ value: "", label: "เลือกพรีเซ็ต…" }, ...Object.entries(TEXT_PRESETS).map(([value, p]) => ({ value, label: p.label }))]}
            onChange={(v) => v && patch({ style: { ...TEXT_PRESETS[v].style }, role: TEXT_PRESETS[v].role } as Partial<Clip>)}
          />
        </Row>
      </Section>
      <Section title="ตัวอักษร">
        <Row label="ฟอนต์">
          <Select value={st.font} options={Object.entries(VIDEO_FONTS).map(([value, f]) => ({ value, label: f.label }))} onChange={(v) => setStyle({ font: v })} />
        </Row>
        <Row label="ขนาด">
          <Slider value={st.size} min={20} max={200} step={1} onChange={(v) => setStyle({ size: v })} format={(v) => `${v}`} />
        </Row>
        <Row label="น้ำหนัก">
          <Select
            value={String(st.weight)}
            options={["400", "600", "800"].map((v) => ({ value: v, label: { "400": "ปกติ", "600": "หนา", "800": "หนามาก" }[v]! }))}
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
          <Slider value={st.maxWidth} min={0.3} max={1} onChange={(v) => setStyle({ maxWidth: v })} format={(v) => `${Math.round(v * 100)}%`} />
        </Row>
        <Row label="สีตัว">
          <ColorField value={st.color} onChange={(v) => setStyle({ color: v })} />
        </Row>
        <Row label="สีเน้น">
          <ColorField value={st.highlightColor} onChange={(v) => setStyle({ highlightColor: v })} />
        </Row>
        <Row label="ขีดเส้นใต้">
          <Toggle label="ขีดเส้นใต้บรรทัดสุดท้าย" checked={!!st.underline} onChange={(v) => setStyle({ underline: v || undefined })} />
        </Row>
        <Row label="โค้ง">
          <Slider value={st.arc ?? 0} min={-60} max={60} step={1} onChange={(v) => setStyle({ arc: Math.abs(v) < 3 ? undefined : v })} format={(v) => (Math.abs(v) < 3 ? "ตรง" : `${Math.round(v)}°`)} />
        </Row>
      </Section>
      <Section title="ขอบ พื้นหลัง เงา">
        <Row label="ขอบ">
          <Slider value={st.strokeWidth} min={0} max={20} step={0.5} onChange={(v) => setStyle({ strokeWidth: v })} format={(v) => v.toFixed(1)} />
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
