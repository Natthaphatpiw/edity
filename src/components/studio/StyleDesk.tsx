"use client";

/**
 * The desk: reference clip → what Edity reads from it (notes) → new footage → result.
 * Used as the home page's working action and as the studio's compose step.
 */
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowRight, Film, Plus, Upload, X } from "lucide-react";
import { cn } from "@/lib/util/format";
import { isVideo, type DeskMode, type Intake } from "@/lib/studio/intake";
import { Note, type NoteTone } from "@/components/ui/Note";
import { Phone } from "@/components/ui/Phone";
import { SampleTag } from "@/components/ui/Marks";
import { Button } from "@/components/ui/Button";

/** what Edity read from the sample reference (illustrative, labelled ตัวอย่าง) */
const SAMPLE_TRAITS: { text: string; tone: NoteTone; tilt: number; region?: { top: string; left: string; width: string; height: string } }[] = [
  { text: "เฮดไลน์ขาวบนสุด ตัวเลขสำคัญเป็นสีเหลือง", tone: "sky", tilt: -1.6, region: { top: "10.5%", left: "18%", width: "64%", height: "7%" } },
  { text: "ซับคำสั้น ๆ ขาวขอบดำ วางกลางค่อนล่าง", tone: "lime", tilt: 1.2, region: { top: "69.5%", left: "36%", width: "28%", height: "7%" } },
  { text: "โลโก้เล็กมุมขวาบนตลอดคลิป", tone: "white", tilt: -0.8, region: { top: "3.5%", left: "70%", width: "27%", height: "5.5%" } },
  { text: "ตัดเงียบทิ้งหมด ช็อตละราว 2 วิ", tone: "sky", tilt: 1.8 },
];

const WILL_READ = ["เฮดไลน์และซับวางตรงไหน", "ฟอนต์ สี กรอบตัวหนังสือ", "จังหวะตัด ช็อตยาวแค่ไหน", "เพลง เสียงป๊อป ซูมกระแทก"];

export interface SavedStyleChip {
  id: string;
  name: string;
  notes: string[];
}

export function StyleDesk({
  onSubmit,
  initialMode = "reference",
  submitting,
  extra,
  compact,
  saved = [],
}: {
  onSubmit: (i: Intake) => void;
  initialMode?: DeskMode;
  submitting?: boolean;
  /** studio adds platform / length controls here */
  extra?: (mode: DeskMode) => ReactNode;
  compact?: boolean;
  /** styles the signed-in user saved before */
  saved?: SavedStyleChip[];
}) {
  const [mode, setMode] = useState<DeskMode>(initialMode);
  const [savedId, setSavedId] = useState<string | null>(null);
  const savedStyle = saved.find((x) => x.id === savedId) ?? null;
  const [reference, setReference] = useState<File | null>(null);
  const [footage, setFootage] = useState<File[]>([]);
  const [brief, setBrief] = useState("");
  const [hover, setHover] = useState<number | null>(null);
  const [nudge, setNudge] = useState<"reference" | "footage" | "brief" | null>(null);
  const refUrl = useObjectUrl(reference);
  const footUrl = useObjectUrl(footage[0] ?? null);
  const refInput = useRef<HTMLInputElement>(null);
  const footInput = useRef<HTMLInputElement>(null);
  const briefId = useId();

  const submit = () => {
    if (mode === "reference" && !reference && !savedStyle) return flag("reference");
    if (!footage.length) return flag("footage");
    if (mode === "brief" && !brief.trim()) return flag("brief");
    onSubmit({
      mode,
      reference: mode === "reference" && !savedStyle ? reference : null,
      savedStyleId: mode === "reference" ? (savedStyle?.id ?? null) : null,
      footage,
      brief: brief.trim(),
    });
  };
  const flag = (what: "reference" | "footage" | "brief") => {
    setNudge(what);
    if (what === "reference") refInput.current?.click();
    if (what === "footage") footInput.current?.click();
    window.setTimeout(() => setNudge(null), 2400);
  };

  const showingSample = mode === "reference" && !reference && !savedStyle;

  return (
    <div>
      <input
        ref={refInput}
        type="file"
        accept="video/*,.mov,.mp4,.m4v,.webm"
        hidden
        onChange={(e) => {
          const f = Array.from(e.target.files ?? []).find(isVideo);
          if (f) setReference(f);
          e.target.value = "";
        }}
      />
      <input
        ref={footInput}
        type="file"
        accept="video/*,.mov,.mp4,.m4v,.webm"
        multiple
        hidden
        onChange={(e) => {
          const fs = Array.from(e.target.files ?? []).filter(isVideo);
          if (fs.length) setFootage((cur) => [...cur, ...fs].slice(0, 6));
          e.target.value = "";
        }}
      />

      <div role="tablist" aria-label="วิธีบอก Edity" className="inline-flex rounded-full border border-line bg-white p-1">
        {(
          [
            ["reference", "ตัดตามคลิปที่เคยตัด"],
            ["brief", "พิมพ์บอกเอง"],
          ] as const
        ).map(([m, label]) => (
          <button
            key={m}
            role="tab"
            type="button"
            aria-selected={mode === m}
            onClick={() => setMode(m)}
            className={cn(
              "rounded-full px-4 py-1.5 text-sm font-medium transition-colors",
              mode === m ? "bg-ink text-white" : "text-ink-2 hover:text-ink",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {mode === "reference" && saved.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2 text-[13px]">
          <span className="text-ink-2">สไตล์ที่ Edity จำไว้</span>
          {saved.map((x) => (
            <button
              key={x.id}
              type="button"
              aria-pressed={savedId === x.id}
              onClick={() => setSavedId(savedId === x.id ? null : x.id)}
              className={cn(
                "rounded-full border px-3 py-1 font-medium transition-colors",
                savedId === x.id ? "border-ink bg-ink text-white" : "border-line bg-white text-ink hover:border-n-400",
              )}
            >
              {x.name}
            </button>
          ))}
        </div>
      )}

      {/* ---------------- the desk row ---------------- */}
      <div
        className={cn(
          "mt-6 grid items-start gap-x-6 gap-y-6 md:justify-between",
          mode === "reference"
            ? "grid-cols-2 md:grid-cols-[minmax(150px,210px)_minmax(200px,250px)_minmax(150px,210px)_auto_minmax(150px,210px)]"
            : "grid-cols-2 md:grid-cols-[minmax(260px,1fr)_minmax(150px,210px)_auto_minmax(150px,210px)]",
        )}
      >
        {mode === "reference" ? (
          <>
            {/* 1. reference clip */}
            <DropPhone
              label={
                <span className="flex items-center gap-1.5">
                  <b className="font-semibold text-ink">คลิปที่คุณเคยตัด</b>
                  {showingSample && <SampleTag />}
                </span>
              }
              hint="คลิปที่ชอบที่สุด 1 คลิป"
              empty={!reference}
              nudge={nudge === "reference"}
              onPick={() => refInput.current?.click()}
              onDropFiles={(fs) => {
                const f = fs.find(isVideo);
                if (f) setReference(f);
              }}
              onClear={savedStyle ? () => setSavedId(null) : reference ? () => setReference(null) : undefined}
              cta="ใช้คลิปของฉัน"
            >
              {savedStyle ? (
                <div className="flex h-full flex-col justify-end bg-ink p-4 text-white">
                  <span className="text-[12px] text-n-300">สไตล์ที่บันทึกไว้</span>
                  <span className="mt-1 text-lg font-semibold leading-snug">{savedStyle.name}</span>
                </div>
              ) : reference && refUrl ? (
                <video src={refUrl} muted loop autoPlay playsInline className="h-full w-full object-cover" />
              ) : (
                <>
                  <video
                    src="/brand/tpl/full.mp4"
                    poster="/brand/tpl/full.jpg"
                    muted
                    loop
                    autoPlay
                    playsInline
                    aria-hidden
                    className="h-full w-full object-cover opacity-[0.92]"
                  />
                  {hover !== null && SAMPLE_TRAITS[hover].region && (
                    <span
                      aria-hidden
                      className="pointer-events-none absolute rounded-[5px] outline-2 outline-offset-2 outline-lime transition-all duration-200"
                      style={{ ...SAMPLE_TRAITS[hover].region, outlineStyle: "solid", boxShadow: "0 0 0 9999px rgb(14 17 20 / 0.45)" }}
                    />
                  )}
                </>
              )}
            </DropPhone>

            {/* 2. what Edity reads */}
            <div className="col-span-2 row-start-2 md:col-span-1 md:row-start-auto md:pt-3">
              <p className="mb-3 text-[13px] font-medium text-ink-2">
                {showingSample ? "Edity อ่านจากคลิปนี้ได้ว่า" : savedStyle ? "Edity จำไว้ว่าคุณตัดแบบนี้" : "Edity จะอ่านจากคลิปของคุณ"}
              </p>
              <ul className="flex gap-3 overflow-x-auto pb-2 pt-3 md:flex-col md:gap-4 md:overflow-visible md:pb-0">
                {showingSample
                  ? SAMPLE_TRAITS.map((t, i) => (
                      <Note
                        as="li"
                        key={t.text}
                        tone={t.tone}
                        tilt={t.tilt}
                        className={cn(
                          "w-[180px] shrink-0 cursor-default md:w-auto",
                          t.region && "transition-transform duration-200 hover:-translate-y-0.5",
                        )}
                        style={{ outline: hover === i ? "2px solid var(--lime)" : undefined, outlineOffset: 3 }}
                      >
                        <span onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} className="block">
                          {t.text}
                        </span>
                      </Note>
                    ))
                  : savedStyle
                    ? savedStyle.notes.slice(0, 5).map((t, i) => (
                        <Note as="li" key={t} tone={i % 2 ? "lime" : "sky"} tilt={i % 2 ? 1.1 : -1.2} stick delay={i * 90} className="w-[180px] shrink-0 md:w-auto">
                          {t}
                        </Note>
                      ))
                    : WILL_READ.map((t, i) => (
                      <Note as="li" key={t} tone="white" tilt={i % 2 ? 1 : -1} tape={false} stick delay={i * 90} className="w-[180px] shrink-0 text-ink-2 md:w-auto">
                        {t}
                      </Note>
                    ))}
              </ul>
            </div>
          </>
        ) : (
          <div className="col-span-2 md:col-span-1">
            <label htmlFor={briefId} className="mb-3 block text-[13px] font-medium text-ink-2">
              บอก Edity ว่าอยากได้คลิปแบบไหน
            </label>
            <Note tone="lime" tilt={-0.6} className={cn("!p-0", nudge === "brief" && "outline-2 outline-bad outline-offset-2")}>
              <textarea
                id={briefId}
                value={brief}
                onChange={(e) => setBrief(e.target.value)}
                rows={7}
                placeholder={"เช่น ตัดรีวิวน้ำหอมให้วัยรุ่น เน้นว่ากลิ่นติดทน\nใส่ราคา 290 บาท ปิดท้ายชวนกดตะกร้า"}
                className="block w-full resize-none bg-transparent px-4 pb-4 pt-5 font-hand text-[17px] leading-relaxed text-note-ink outline-none placeholder:text-note-ink/45"
              />
            </Note>
          </div>
        )}

        {/* 3. new footage */}
        <DropPhone
          label={
            <span className="flex items-center gap-1.5">
              <b className="font-semibold text-ink">ฟุตเทจใหม่ที่จะตัด</b>
              {showingSample && !footage.length && <SampleTag />}
            </span>
          }
          cta={showingSample ? "ใช้ฟุตเทจของฉัน" : undefined}
          hint={footage.length > 1 ? `${footage.length} คลิป เรียงตามลำดับ` : "คลิปเดียวหรือหลายคลิปก็ได้"}
          empty={!footage.length}
          nudge={nudge === "footage"}
          onPick={() => footInput.current?.click()}
          onDropFiles={(fs) => setFootage((cur) => [...cur, ...fs.filter(isVideo)].slice(0, 6))}
          onClear={footage.length ? () => setFootage([]) : undefined}
          more={footage.length > 0 && footage.length < 6 ? () => footInput.current?.click() : undefined}
        >
          {footUrl ? (
            <video src={`${footUrl}#t=0.5`} muted playsInline preload="metadata" className="h-full w-full object-cover" />
          ) : showingSample ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src="/brand/home/before.jpg" alt="" className="h-full w-full object-cover opacity-90" />
          ) : (
            <div className="grid h-full place-items-center bg-n-50 text-center">
              <span className="flex flex-col items-center gap-2 px-4 text-[13px] text-ink-2">
                <span className="grid h-11 w-11 place-items-center rounded-full bg-white shadow-object ring-1 ring-line">
                  <Upload size={18} />
                </span>
                แตะเพื่อเลือก
                <br />
                หรือลากไฟล์มาวาง
              </span>
            </div>
          )}
        </DropPhone>

        <div className="hidden self-center pb-10 md:block" aria-hidden>
          <ArrowRight className="text-n-400" size={26} strokeWidth={1.6} />
        </div>

        {/* 4. result (preview of the promise) */}
        <div className="hidden md:block">
          <Phone
            dim
            label={
              <span className="flex items-center gap-1.5">
                <b className="font-semibold text-ink">คลิปที่ได้</b>
                {showingSample && !footage.length && <SampleTag />}
              </span>
            }
          >
            {showingSample && !footage.length ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src="/brand/home/after.jpg" alt="" className="h-full w-full object-cover" />
            ) : (
              <div className="grid h-full place-items-center bg-n-900 text-n-400">
                <Film size={26} strokeWidth={1.4} />
              </div>
            )}
          </Phone>
          <p className="mt-1 px-0.5 text-[12px] leading-snug text-muted">เปิดแก้ต่อใน Editor ได้ทุกชิ้น</p>
        </div>

        {/* 4 (phones). the result, smaller, under the two phones */}
        <div className="col-span-2 flex items-center gap-4 rounded-[16px] border border-line-2 bg-n-50 p-3 md:hidden">
          <div className="aspect-[9/16] w-[72px] shrink-0 overflow-hidden rounded-[12px] bg-n-900 ring-1 ring-ink/15">
            {showingSample && !footage.length ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src="/brand/home/after.jpg" alt="" className="h-full w-full object-cover" />
            ) : (
              <div className="grid h-full place-items-center text-n-400">
                <Film size={20} strokeWidth={1.4} />
              </div>
            )}
          </div>
          <p className="min-w-0 text-[14px] leading-snug">
            <span className="flex items-center gap-1.5 font-semibold">
              คลิปที่ได้ {showingSample && !footage.length && <SampleTag />}
            </span>
            <span className="mt-0.5 block text-[13px] text-ink-2">ตัดตามสไตล์ข้างบน แล้วเปิดแก้ต่อใน Editor ได้ทุกชิ้น</span>
          </p>
        </div>
      </div>

      {/* ---------------- brief + go ---------------- */}
      <div className={cn("mt-7 flex flex-col gap-3 sm:flex-row sm:items-center", compact ? "" : "max-w-[860px]")}>
        {mode === "reference" && (
          <input
            value={brief}
            onChange={(e) => setBrief(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) submit();
            }}
            aria-label="อยากบอกอะไรเพิ่ม"
            placeholder="บอกเพิ่มได้ เช่น ขอสั้นลงเหลือ 30 วิ"
            className="h-12 min-w-0 flex-1 rounded-full border border-line bg-white px-5 text-[15px] outline-none transition-colors placeholder:text-muted focus:border-sky-deep"
          />
        )}
        <Button size="lg" onClick={submit} disabled={submitting} className="h-12 shrink-0">
          {mode === "reference" ? "ตัดตามสไตล์นี้" : "ให้ Edity ตัด"}
          <ArrowRight size={18} />
        </Button>
      </div>
      {nudge && (
        <p role="status" className="mt-2 text-sm text-bad">
          {nudge === "reference" ? "เลือกคลิปที่คุณเคยตัดก่อน 1 คลิป" : nudge === "footage" ? "เลือกฟุตเทจใหม่ที่จะให้ตัดก่อน" : "พิมพ์บอกสั้น ๆ ว่าอยากได้แบบไหน"}
        </p>
      )}
      {brief.trim() && mode === "reference" && (
        <p className="mt-2 text-[13px] text-ink-2">มีคำสั่งเพิ่ม Edity จะถามกลับ 2–3 ข้อก่อนตัด เพื่อให้ตรงกับที่คุณต้องการ</p>
      )}
      {extra?.(mode)}
    </div>
  );
}

function DropPhone({
  children,
  label,
  hint,
  empty,
  nudge,
  onPick,
  onDropFiles,
  onClear,
  more,
  cta,
}: {
  cta?: string;
  children: ReactNode;
  label: ReactNode;
  hint: string;
  empty: boolean;
  nudge?: boolean;
  onPick: () => void;
  onDropFiles: (files: File[]) => void;
  onClear?: () => void;
  more?: () => void;
}) {
  const [over, setOver] = useState(false);
  return (
    <div>
      <div
        className={cn(
          "group relative rounded-[20px] transition-[outline-color] duration-150",
          over || nudge ? "outline-2 outline-offset-4" : "outline-0",
          over ? "outline-sky-deep" : nudge ? "outline-bad" : "outline-transparent",
        )}
        style={{ outlineStyle: "solid" }}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          onDropFiles(Array.from(e.dataTransfer.files));
        }}
      >
        <Phone>
          {children}
          <button
            type="button"
            onClick={onPick}
            aria-label={empty ? `เลือกไฟล์: ${typeof label === "string" ? label : hint}` : "เปลี่ยนไฟล์"}
            className="absolute inset-0 z-10 flex items-end justify-center bg-transparent pb-3 focus-visible:outline-offset-[-4px]"
          >
            {!empty && (
              <span className="rounded-full bg-white/90 px-3 py-1 text-[12px] font-medium text-ink opacity-0 shadow-object transition-opacity group-hover:opacity-100">
                เปลี่ยนคลิป
              </span>
            )}
            {empty && cta && (
              <span className="rounded-full bg-white px-3.5 py-1.5 text-[13px] font-semibold text-ink shadow-object ring-1 ring-line transition-transform group-hover:-translate-y-0.5">
                {cta}
              </span>
            )}
          </button>
          {onClear && (
            <button
              type="button"
              onClick={onClear}
              aria-label="เอาออก"
              className="absolute right-2 top-2 z-20 grid h-8 w-8 place-items-center rounded-full bg-ink/70 text-white hover:bg-ink"
            >
              <X size={15} />
            </button>
          )}
          {more && (
            <button
              type="button"
              onClick={more}
              className="absolute left-2 top-2 z-20 flex h-8 items-center gap-1 rounded-full bg-white/90 px-2.5 text-[12px] font-medium text-ink hover:bg-white"
            >
              <Plus size={13} /> เพิ่ม
            </button>
          )}
        </Phone>
      </div>
      <p className="mt-2 px-0.5 text-[13px] leading-tight">{label}</p>
      <p className="mt-0.5 px-0.5 text-[12px] leading-tight text-muted">{hint}</p>
    </div>
  );
}

function useObjectUrl(file: File | null) {
  const url = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  return url;
}
