"use client";

/** the 3:4 version of a clip for Lemon8, with its cover picture and the words to post with it */
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import { useSession } from "@/lib/api/session";
import { TOOL_CREDITS, type CreatorVideo, type Lemon8Copy } from "@/lib/api/types";
import { clipFile, clipProject, saveClip } from "@/lib/clips/library";
import { forget, renderProject, tempAsset } from "@/lib/clips/render";
import { lemon8Cover, lemon8Project, linesOf } from "@/lib/clips/variants";
import type { MediaAsset, Project } from "@/lib/editor/types";
import { Button, buttonClass } from "@/components/ui/Button";
import { Duo } from "@/components/ui/Duo";
import { Field, inputClass } from "@/components/workspace/form";
import { CopyButton } from "@/components/ui/CopyButton";
import { JobStatus, useJob } from "./useJob";

export function Lemon8Tool({ video, onBusy, onAdded }: { video: CreatorVideo; onBusy: (b: boolean) => void; onAdded: (v: CreatorVideo) => void }) {
  const user = useSession((s) => s.user);
  const detail = useApi<{ video: CreatorVideo }>(`/v1/hub/videos/${video.id}`);
  const [product, setProduct] = useState("");
  const [copy, setCopy] = useState<Lemon8Copy | null>(null);
  const [made, setMade] = useState<CreatorVideo | null>(null);
  const [title, setTitle] = useState("");
  const [at, setAt] = useState(Math.min(1, video.duration / 2));
  const [cover, setCover] = useState<string | null>(null);
  const asset = useRef<MediaAsset | null>(null);
  const { job, error, run, cancel } = useJob(onBusy);

  useEffect(
    () => () => {
      if (asset.current) forget([asset.current]);
    },
    [],
  );
  useEffect(() => () => void (cover && URL.revokeObjectURL(cover)), [cover]);

  const source = async (signal?: AbortSignal, onProgress?: (pct: number) => void) => (asset.current ??= await tempAsset(await clipFile(video, signal, onProgress)));
  const draw = async (words: string, sec: number) => setCover(URL.createObjectURL(await lemon8Cover(await source(), words, sec)));

  const make = () => {
    if (!user) return;
    void run("กำลังเขียนข้อความ", async ({ signal, step }) => {
      let words = copy;
      if (!words) {
        const stored = detail.data?.video.projectJson as unknown as Project | undefined;
        const script = stored && Array.isArray(stored.clips) ? linesOf(stored).map((l) => l.text).join(" ") : "";
        words = await api<Lemon8Copy>("/v1/ai-tools/lemon8", { body: { title: video.title, product: product.trim(), script }, signal });
        setCopy(words);
        setTitle(words.coverTitle);
        void useSession.getState().refreshCredits();
      }
      const clip = await source(signal, (pct) => step("กำลังโหลดคลิป", 8 + pct * 0.2));
      step("กำลังจัดคลิปเป็น 3:4", 28);
      const editable = video.hasProject ? await clipProject(video.id).catch(() => null) : null;
      const name = `${video.title} Lemon8`;
      const r = await renderProject(lemon8Project(editable ? { project: editable } : { clip }, name), { fps: 30, signal, onProgress: (pct) => step("กำลังจัดคลิปเป็น 3:4", 28 + pct * 0.5) });
      const v = await saveClip({ blob: r.blob, name: `${name}.${r.ext}`, title: name, aspectRatio: "3:4", parentVideoId: video.id, variantLabel: "Lemon8 3:4", signal, onProgress: (pct) => step("กำลังเก็บเข้าคลัง", 78 + pct * 0.2) });
      onAdded(v);
      setMade(v);
      await draw(words.coverTitle, at);
    });
  };

  if (made && copy && !job)
    return (
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-[220px_minmax(0,1fr)]">
        <div className="max-sm:mx-auto max-sm:w-full max-sm:max-w-[240px]">
          {cover && (
            // eslint-disable-next-line @next/next/no-img-element -- drawn in this browser
            <img src={cover} alt={`รูปปก ${title}`} className="aspect-[3/4] w-full rounded-2xl bg-n-100 object-cover" />
          )}
          {cover && (
            <a href={cover} download={`${video.title}-cover.jpg`} className={buttonClass("line", "sm", "mt-2 w-full")}>
              <Duo name="download" size={18} /> ดาวน์โหลดรูปปก
            </a>
          )}
        </div>
        <div className="grid grid-cols-1 content-start gap-4">
          <Field label="ข้อความบนปก">
            <input value={title} onChange={(e) => setTitle(e.target.value)} onBlur={() => void draw(title, at)} maxLength={40} className={inputClass} />
          </Field>
          <Field label="ภาพปกจากวินาทีที่">
            <input type="range" min={0} max={Math.max(0.5, video.duration - 0.2)} step={0.1} value={at} onChange={(e) => setAt(Number(e.target.value))} onPointerUp={() => void draw(title, at)} onKeyUp={() => void draw(title, at)} className="h-11 w-full accent-[var(--ink)]" />
          </Field>
          <div>
            <p className="text-sm font-medium">แคปชัน</p>
            <p className="mt-1.5 whitespace-pre-line rounded-xl bg-n-100 px-4 py-3 text-sm">
              {copy.caption}
              {"\n\n"}
              {copy.tags.map((x) => `#${x.replace(/\s+/g, "")}`).join(" ")}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <CopyButton size="md" label="คัดลอกแคปชัน" text={`${copy.caption}\n\n${copy.tags.map((x) => `#${x.replace(/\s+/g, "")}`).join(" ")}`} />
            <a href={made.url} download={`${made.title}.mp4`} className={buttonClass("ink", "md")}>
              <Duo name="download" size={20} invert /> ดาวน์โหลดคลิป 3:4
            </a>
          </div>
        </div>
      </div>
    );

  return (
    <div className="grid grid-cols-1 gap-5">
      <p className="max-w-[60ch] text-ink-2">ได้คลิป 3:4 ที่ข้อความไม่หลุดกรอบ รูปปกพร้อมหัวเรื่อง และแคปชันสำหรับ Lemon8 เก็บแยกเป็นคลิปใหม่ ของเดิมไม่เปลี่ยน</p>
      <Field label="สินค้าหรือเรื่องในคลิป" optional>
        <input value={product} onChange={(e) => setProduct(e.target.value)} maxLength={160} disabled={!!job} placeholder="เช่น เซรั่มวิตามินซี" className={inputClass} />
      </Field>
      <JobStatus job={job} error={error} cancel={cancel} onPaid={make} />
      {!job && (
        <div>
          <Button onClick={make} disabled={detail.loading && !detail.data}>
            {copy ? "ทำคลิปต่อ" : `ทำเวอร์ชัน Lemon8 ใช้ ${TOOL_CREDITS.lemon8} เครดิต`}
          </Button>
        </div>
      )}
    </div>
  );
}
