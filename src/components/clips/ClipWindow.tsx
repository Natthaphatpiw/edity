"use client";

/** one clip of the library, opened: watch it, then choose the one thing to do with it next */
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ChevronRight, Download, PencilLine, Star, Trash2 } from "lucide-react";
import { api } from "@/lib/api/client";
import { TOOL_CREDITS, type CreatorVideo } from "@/lib/api/types";
import { editClip } from "@/lib/clips/library";
import { fileSize } from "@/lib/market/labels";
import { thDate } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/workspace/Modal";
import { HooksTool } from "./HooksTool";
import { Lemon8Tool } from "./Lemon8Tool";
import { ReviewForm } from "./ReviewForm";
import { JobStatus, useJob } from "./useJob";
import { Facts } from "@/components/ui/Facts";

export type ClipView = "home" | "review" | "hooks" | "lemon8";
const TITLE: Record<Exclude<ClipView, "home">, string> = { review: "ส่งลิงก์ให้ลูกค้าตรวจ", hooks: "ทำ 3 แบบเปิด", lemon8: "ทำเวอร์ชัน Lemon8" };

export function ClipWindow({
  video,
  parent,
  variants,
  shown,
  orderId,
  initial = "home",
  onClose,
  onOpen,
  onAdded,
  onRenamed,
  onRemoved,
  onLinked,
}: {
  video: CreatorVideo;
  parent?: CreatorVideo;
  variants: CreatorVideo[];
  /** already on the creator's profile */
  shown: boolean;
  orderId?: string;
  initial?: ClipView;
  onClose: () => void;
  onOpen: (v: CreatorVideo) => void;
  onAdded: (v: CreatorVideo) => void;
  onRenamed: (v: CreatorVideo) => void;
  onRemoved: (v: CreatorVideo) => void;
  onLinked: () => void;
}) {
  const router = useRouter();
  const [view, setView] = useState<ClipView>(initial);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const { job, error, run, cancel } = useJob(setBusy);

  const rename = (title: string) => {
    const t = title.trim();
    if (t && t !== video.title) void run("กำลังบันทึกชื่อ", async () => onRenamed({ ...video, ...(await api<{ video: CreatorVideo }>(`/v1/hub/videos/${video.id}`, { method: "PATCH", body: { title: t } })).video, hasProject: video.hasProject }));
  };
  const openEditor = () =>
    void run("กำลังเปิดใน Editor", async ({ step }) => {
      step("กำลังเปิดใน Editor", 40);
      await editClip(video);
      router.push("/editor");
    });
  const remove = () =>
    void run("กำลังลบ", async () => {
      await api(`/v1/hub/videos/${video.id}`, { method: "DELETE" });
      onRemoved(video);
    });

  return (
    <Modal
      wide
      busy={busy}
      onClose={onClose}
      title={view === "home" ? video.title : TITLE[view]}
      sub={
        view === "home" ? (
          <Facts as="span" className="tnum text-sm">
            {video.variantLabel}
            {`${Math.round(video.duration)} วินาที`}
            {fileSize(video.bytes)}
            {thDate(video.createdAt)}
          </Facts>
        ) : (
          <button type="button" disabled={busy} onClick={() => setView("home")} className="inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-ink-2 hover:text-ink disabled:opacity-40">
            <ArrowLeft size={15} /> {video.title}
          </button>
        )
      }
    >
      {view === "review" && <ReviewForm video={video} orderId={orderId} onBusy={setBusy} onMade={onLinked} />}
      {view === "hooks" && <HooksTool video={video} onBusy={setBusy} onAdded={onAdded} />}
      {view === "lemon8" && <Lemon8Tool video={video} onBusy={setBusy} onAdded={onAdded} />}
      {view === "home" && (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-[minmax(0,260px)_minmax(0,1fr)]">
          <video src={video.url} poster={video.thumb} controls playsInline preload="metadata" className="mx-auto max-h-[56dvh] w-full rounded-2xl bg-n-900 object-contain" style={{ aspectRatio: video.width && video.height ? `${video.width}/${video.height}` : "9/16" }} />
          <div className="min-w-0">
            <ul className="divide-y divide-line-2 border-y border-line-2">
              <Choice title={orderId ? "ส่งร่างให้ผู้จ้างตรวจ" : "ส่งลิงก์ให้ลูกค้าตรวจ"} onClick={() => setView("review")}>
                ปักคอมเมนต์ตามวินาทีได้ มีลายน้ำจนกว่างานจะผ่าน
              </Choice>
              <Choice title="ทำ 3 แบบเปิดไว้ยิงแอด" price={TOOL_CREDITS.hooks} onClick={() => setView("hooks")}>
                เปลี่ยนช่วงเปิด เนื้อคลิปเดิม ได้ 3 คลิปเต็ม
              </Choice>
              {video.aspectRatio !== "3:4" && (
                <Choice title="ทำเวอร์ชัน Lemon8" price={TOOL_CREDITS.lemon8} onClick={() => setView("lemon8")}>
                  คลิป 3:4 รูปปก และแคปชัน
                </Choice>
              )}
            </ul>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button size="sm" variant="line" disabled={busy} onClick={openEditor}>
                <PencilLine size={15} /> แก้ใน Editor
              </Button>
              <a href={video.url} download={`${video.title}.mp4`} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3.5 text-sm font-medium hover:border-n-400">
                <Download size={15} /> ดาวน์โหลด
              </a>
              {shown ? (
                <span className="inline-flex h-9 items-center gap-1.5 px-2 text-sm text-ink-2">
                  <Star size={15} /> โชว์ในโปรไฟล์อยู่
                </span>
              ) : (
                <Link href={`/hub/portfolio?video=${encodeURIComponent(video.id)}`} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3.5 text-sm font-medium hover:border-n-400">
                  <Star size={15} /> โชว์ในโปรไฟล์
                </Link>
              )}
            </div>
            <div className="mt-4">
              <JobStatus job={job} error={error} cancel={cancel} />
            </div>

            {(parent || variants.length > 0) && (
              <div className="mt-5">
                <p className="text-sm font-semibold">คลิปที่มาจากต้นฉบับเดียวกัน</p>
                <ul className="mt-1.5 grid gap-0.5">
                  {[...(parent ? [parent] : []), ...variants].map((v) => (
                    <li key={v.id}>
                      <button type="button" disabled={busy} onClick={() => onOpen(v)} className="flex min-h-10 w-full items-center gap-2 text-left text-sm text-sky-deep hover:underline disabled:opacity-40">
                        <span className="truncate">{v === parent ? `ต้นฉบับ: ${v.title}` : v.variantLabel || v.title}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <details className="mt-5 border-t border-line-2 pt-3 text-sm">
              <summary className="inline-flex min-h-10 cursor-pointer items-center text-ink-2 hover:text-ink">เปลี่ยนชื่อหรือลบ</summary>
              <input
                key={video.title}
                defaultValue={video.title}
                maxLength={100}
                aria-label="ชื่อคลิป"
                disabled={busy}
                onBlur={(e) => rename(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                className="mt-2 block h-11 w-full rounded-xl border border-line px-3.5 text-base outline-none focus:border-sky-deep"
              />
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {asking ? (
                  <>
                    <span>ลบไฟล์นี้ถาวร กู้คืนไม่ได้</span>
                    <Button size="sm" variant="danger" disabled={busy} onClick={remove}>
                      ลบคลิป
                    </Button>
                    <Button size="sm" variant="quiet" onClick={() => setAsking(false)}>
                      ไม่ลบ
                    </Button>
                  </>
                ) : (
                  <Button size="sm" variant="quiet" disabled={busy} onClick={() => setAsking(true)}>
                    <Trash2 size={15} /> ลบคลิปนี้
                  </Button>
                )}
              </div>
            </details>
          </div>
        </div>
      )}
    </Modal>
  );
}

function Choice({ title, price, children, onClick }: { title: string; price?: number; children: ReactNode; onClick: () => void }) {
  return (
    <li>
      <button type="button" onClick={onClick} className="group flex min-h-16 w-full items-center gap-3 py-3 text-left">
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold group-hover:underline">{title}</span>
          <span className="mt-0.5 block text-sm text-ink-2">{children}</span>
        </span>
        {price && <span className="tnum shrink-0 text-sm text-ink-2">{price} เครดิต</span>}
        <ChevronRight size={18} className="shrink-0 text-n-400 transition-transform group-hover:translate-x-0.5" />
      </button>
    </li>
  );
}
