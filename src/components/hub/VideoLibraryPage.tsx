"use client";

/**
 * /hub/videos: every clip kept in Edity, and the links clients check drafts with. A clip opens in
 * a window (?clip=<id>) with what can be done with it; ?order=<id> goes straight to sending a
 * draft for that job.
 */
import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Trash2 } from "lucide-react";
import { api } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import { fresh, usePages } from "@/lib/api/pages";
import { VIDEO_TYPES } from "@/lib/api/media";
import { useSession } from "@/lib/api/session";
import type { CreatorVideo, HubProfile, PlanState, ReviewLink } from "@/lib/api/types";
import { useCheckout } from "@/lib/billing/checkout-store";
import { openHeld, saveClip } from "@/lib/clips/library";
import { fileSize } from "@/lib/market/labels";
import { clock, cn, thDate } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card, IconTile, Tag } from "@/components/ui/Card";
import { Duo } from "@/components/ui/Duo";
import { Facts } from "@/components/ui/Facts";
import { LoadMore } from "@/components/ui/LoadMore";
import { chipClass } from "@/components/ui/Pick";
import { HeldRuns } from "@/components/ai/HeldRuns";
import { ClipWindow, type ClipView } from "@/components/clips/ClipWindow";
import { CopyButton, reviewUrl } from "@/components/clips/ReviewForm";
import { JobStatus, useJob } from "@/components/clips/useJob";
import { Empty } from "@/components/workspace/form";
import { Modal, Problem } from "@/components/workspace/Modal";
import { Page, PageHead } from "@/components/workspace/WorkspaceShell";

export function VideoLibraryPage() {
  const user = useSession((s) => s.user);
  const router = useRouter();
  const params = useSearchParams();
  const openCheckout = useCheckout((s) => s.openCheckout);
  const vids = usePages<CreatorVideo>("/v1/hub/videos", [user?.id]);
  const plan = useApi<PlanState>("/v1/hub/plan", [user?.id, user?.plan]);
  const links = usePages<ReviewLink>("/v1/reviews/mine", [user?.id]);
  const profile = useApi<HubProfile>("/v1/hub/profile", [user?.id]);
  const input = useRef<HTMLInputElement>(null);
  const { job, error, run, cancel } = useJob();

  const order = params.get("order") ?? undefined;
  const tab = params.get("tab") === "links" ? "links" : "clips";
  const videos = vids.data?.items ?? [];
  const clip = params.get("clip");
  const listed = videos.find((v) => v.id === clip);
  // a link can lead to a clip further down than what is loaded
  const one = useApi<{ video: CreatorVideo }>(clip && vids.data && !listed ? `/v1/hub/videos/${encodeURIComponent(clip)}` : null, [user?.id]);
  const open = listed ?? (one.data?.video.id === clip ? one.data?.video : undefined);
  // the same goes for the clip it was made from and the versions made from it
  const family = useApi<{ items: CreatorVideo[] }>(open ? `/v1/hub/videos?family=${encodeURIComponent(open.parentVideoId ?? open.id)}` : null, [user?.id]);
  const near = [...videos, ...fresh(videos, family.data?.items ?? [])];
  const shown = new Set((profile.data?.creator?.portfolio ?? []).map((p) => p.videoUrl).filter(Boolean));

  const go = (next: { clip?: string; tab?: string; order?: string | null }) => {
    const q = new URLSearchParams();
    if (next.tab === "links") q.set("tab", "links");
    if (next.clip) q.set("clip", next.clip);
    const o = next.order === undefined ? order : next.order;
    if (o) q.set("order", o);
    const s = q.toString();
    router.replace(s ? `/hub/videos?${s}` : "/hub/videos", { scroll: false });
  };
  const add = (v: CreatorVideo) => {
    if (vids.data) vids.setItems((items) => [v, ...items.filter((x) => x.id !== v.id)]);
    else vids.reload();
    plan.reload();
  };

  const upload = (file: File | undefined) => {
    if (!file || !user) return;
    const info = plan.data;
    void run("กำลังอัปโหลด", async ({ signal, step }) => {
      // say why before any byte is sent
      if (!VIDEO_TYPES.includes(file.type)) throw new Error("ใช้ได้เฉพาะไฟล์ MP4 MOV หรือ WebM");
      if (info) {
        const max = info.plans[info.plan].maxVideoBytes;
        if (file.size > max) throw new Error(`ไฟล์นี้ ${fileSize(file.size)} แพ็กเกจของคุณเก็บได้ไฟล์ละไม่เกิน ${fileSize(max)}`);
        if (info.storage.usedBytes + file.size > info.storage.limitBytes) throw new Error(`พื้นที่เหลือ ${fileSize(Math.max(0, info.storage.limitBytes - info.storage.usedBytes))} ไม่พอสำหรับไฟล์นี้ ลบคลิปที่ไม่ใช้ก่อน`);
      }
      add(await saveClip({ blob: file, name: file.name, title: file.name.replace(/\.\w+$/, ""), userId: user.id, source: "upload", signal, onProgress: (pct) => step(`กำลังอัปโหลด ${file.name}`, pct) }));
    });
  };

  if (!user) return null;
  const st = plan.data?.storage;
  const used = st ? Math.min(1, st.usedBytes / Math.max(1, st.limitBytes)) : 0;
  const startView: ClipView = order ? "review" : "home";

  return (
    <Page>
      <PageHead
        title="คลังวิดีโอ"
        sub={order ? "เลือกคลิปที่จะส่งให้ผู้จ้างตรวจ" : "คลิปทุกตัวที่ทำเสร็จอยู่ที่นี่ แตะคลิปเพื่อส่งตรวจหรือทำเวอร์ชันใหม่"}
        action={
          <Button variant={videos.length ? "ink" : "line"} onClick={() => input.current?.click()} disabled={!!job}>
            <Duo name="upload" size={19} invert={videos.length > 0 && !job} /> อัปโหลดคลิป
          </Button>
        }
      />
      <input
        ref={input}
        type="file"
        accept={VIDEO_TYPES.join(",")}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          upload(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {order && (
        <p className="mt-5 flex flex-wrap items-center gap-x-4 rounded-2xl bg-note-sky py-1 pl-4 pr-2 text-[0.9375rem]">
          <span className="font-medium">กำลังส่งร่างให้งานที่รับไว้</span>
          <Link href={`/orders/${order}`} className="inline-flex min-h-11 items-center text-sm text-sky-deep hover:text-ink hover:underline">
            ดูรายละเอียดงาน
          </Link>
          <button type="button" onClick={() => go({ order: null })} className="ml-auto min-h-11 rounded-full px-3 text-sm text-n-700 hover:bg-white/70 hover:text-ink">
            ยกเลิก
          </button>
        </p>
      )}

      <HeldRuns className="mt-5" onGo={(v) => void run("กำลังเปิดคลิป", () => openHeld(v, router))} />

      <div className="mt-5 flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
        <div className="flex gap-1.5" role="tablist" aria-label="คลังวิดีโอ">
          {(
            [
              ["clips", "คลิป", vids.data?.total ?? 0],
              ["links", "ลิงก์ตรวจงาน", links.data?.total ?? 0],
            ] as const
          ).map(([k, label, n]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => go({ tab: k })} className={chipClass(tab === k, "text-[0.9375rem]")}>
              {label}
              {n > 0 && <span className={cn("tnum font-normal", tab === k ? "text-white/70" : "text-ink-2")}>{n.toLocaleString("th-TH")}</span>}
            </button>
          ))}
        </div>
        {st && (
          <div className="w-full text-sm sm:w-auto sm:min-w-72">
            <div className="flex items-baseline justify-between gap-4">
              <span className="tnum text-n-700">
                <span className="text-[0.9375rem] font-semibold text-ink">{fileSize(st.usedBytes)}</span> จาก {fileSize(st.limitBytes)}
              </span>
              {st.maxVideos ? (
                <span className="tnum text-ink-2">
                  เก็บแล้ว {st.videos} จาก {st.maxVideos} คลิป
                </span>
              ) : null}
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-n-200" role="meter" aria-label="พื้นที่ที่ใช้ไป" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(used * 100)}>
              {/* a sliver stays visible however little is used */}
              <div className={cn("h-full rounded-full", used > 0.9 ? "bg-warn" : "bg-ink")} style={{ width: `${Math.max(used * 100, used > 0 ? 3 : 0)}%` }} />
            </div>
            {user.plan !== "pro" && (used > 0.7 || (st.maxVideos && st.videos >= st.maxVideos - 1)) && (
              <button type="button" onClick={() => openCheckout({ kind: "pro_plan", heading: "Edity Pro", sub: "คลังวิดีโอใหญ่ขึ้น" })} className="-mb-2 min-h-11 font-medium text-sky-deep hover:text-ink hover:underline">
                เพิ่มพื้นที่
              </button>
            )}
          </div>
        )}
      </div>

      <div className="mt-4 empty:hidden">
        <JobStatus job={job} error={error} cancel={cancel} />
      </div>

      {tab === "links" ? (
        <Links list={links} />
      ) : vids.error && !vids.data ? (
        <div className="mt-5 grid justify-items-start gap-3">
          <Problem>{vids.error}</Problem>
          <Button variant="line" size="sm" onClick={vids.reload}>
            ลองอีกครั้ง
          </Button>
        </div>
      ) : !vids.data ? (
        <div className="mt-6 grid grid-cols-2 gap-4 @md:grid-cols-3 @2xl:grid-cols-4 @4xl:grid-cols-5" aria-busy>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="aspect-[9/16] animate-pulse rounded-[1.25rem] bg-ink/5" />
          ))}
        </div>
      ) : videos.length === 0 ? (
        <div className="mt-5">
          <Empty icon="video" title="ยังไม่มีคลิปในคลัง" action={<ButtonLink href={order ? `/studio?order=${encodeURIComponent(order)}` : "/studio"}>ตัดคลิปแรก</ButtonLink>}>
            ตัดคลิปเสร็จแล้วกด “เก็บเข้าคลังวิดีโอ” หรืออัปโหลดคลิปที่มีอยู่แล้ว
          </Empty>
        </div>
      ) : (
        <>
          <ul className="mt-5 grid grid-cols-2 gap-x-3.5 gap-y-5 sm:gap-x-5 sm:gap-y-6 @md:grid-cols-3 @2xl:grid-cols-4 @4xl:grid-cols-5">
            {videos.map((v) => (
              <li key={v.id}>
                <button type="button" onClick={() => go({ clip: v.id })} className="group block w-full rounded-[1.25rem] text-left">
                  <span className="relative grid aspect-[9/16] w-full place-items-center overflow-hidden rounded-[1.25rem] bg-n-900 shadow-note transition-[translate,box-shadow] duration-200 group-hover:-translate-y-0.5 group-hover:shadow-lift motion-reduce:group-hover:translate-y-0">
                    {v.thumb ? (
                      // eslint-disable-next-line @next/next/no-img-element -- a poster frame the browser made at upload, served from the API
                      <img src={v.thumb} alt="" loading="lazy" className="h-full w-full object-contain" />
                    ) : (
                      <video src={`${v.url}#t=0.5`} muted playsInline preload="metadata" className="h-full w-full object-contain" aria-hidden tabIndex={-1} />
                    )}
                    {v.duration > 0 && <span className="tnum absolute bottom-2.5 right-2.5 rounded-full bg-ink/75 px-2 py-0.5 text-xs text-white">{clock(v.duration)}</span>}
                  </span>
                  <span className="mt-2.5 block truncate px-1 text-[0.9375rem] font-medium">{v.title}</span>
                  <span className="block truncate px-1 text-sm text-ink-2">{v.variantLabel || thDate(v.createdAt)}</span>
                </button>
              </li>
            ))}
          </ul>
          <LoadMore more={vids.more} unit="คลิป" />
        </>
      )}

      {open && (
        <ClipWindow
          key={open.id}
          video={open}
          parent={near.find((v) => v.id === open.parentVideoId)}
          variants={near.filter((v) => v.id !== open.id && (v.parentVideoId === open.id || (!!open.parentVideoId && v.parentVideoId === open.parentVideoId)))}
          shown={shown.has(open.url)}
          orderId={order}
          initial={startView}
          onClose={() => go({})}
          onOpen={(v) => go({ clip: v.id })}
          onAdded={add}
          onRenamed={(v) => vids.setItems((items) => items.map((x) => (x.id === v.id ? v : x)))}
          onRemoved={(v) => {
            vids.setItems((items) => items.filter((x) => x.id !== v.id));
            plan.reload();
            go({});
          }}
          onLinked={links.reload}
        />
      )}
    </Page>
  );
}

const ACCESS: Record<ReviewLink["accessMode"], string> = { public: "ทุกคนที่มีลิงก์", password: "ต้องใส่รหัส", emails: "เฉพาะอีเมลที่เลือก" };

/** the colour of a link's state: done, the client wants something, or nothing new */
const toneOf = (r: ReviewLink) => (r.released || r.approvedAt ? "good" : r.changesRequestedAt && !(r.expiresAt && Date.parse(r.expiresAt) < Date.now()) ? "warn" : "plain");

function stateOf(r: ReviewLink): string {
  if (r.released) return "ปล่อยไฟล์จริงแล้ว";
  if (r.approvedAt) return `${r.approvedBy || "ลูกค้า"} อนุมัติแล้ว`;
  if (r.expiresAt && Date.parse(r.expiresAt) < Date.now()) return "หมดอายุแล้ว";
  if (r.changesRequestedAt) return "ลูกค้าขอแก้";
  return r.openCount ? "เปิดดูแล้ว รอความเห็น" : "ยังไม่มีคนเปิด";
}

function Links({ list }: { list: ReturnType<typeof usePages<ReviewLink>> }) {
  const { error, reload } = list;
  const data = list.data?.items;
  const [asking, setAsking] = useState<ReviewLink | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (error && !data)
    return (
      <div className="mt-5 grid justify-items-start gap-3">
        <Problem>โหลดลิงก์ไม่ได้ {error}</Problem>
        <Button variant="line" size="sm" onClick={reload}>
          ลองอีกครั้ง
        </Button>
      </div>
    );
  if (!data) return <div className="mt-5 h-40 animate-pulse rounded-3xl bg-ink/5" aria-busy />;
  if (!data.length)
    return (
      <div className="mt-5">
        <Empty icon="link" title="ยังไม่มีลิงก์ตรวจงาน">เปิดคลิปในคลังแล้วกด “ส่งลิงก์ให้ลูกค้าตรวจ”</Empty>
      </div>
    );
  const remove = async () => {
    if (!asking) return;
    setBusy(true);
    setErr(null);
    try {
      await api(`/v1/reviews/${asking.id}`, { method: "DELETE" });
      setAsking(null);
      reload();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Card as="div" className="mt-5 !py-2 sm:!py-3">
        <ul className="divide-y divide-line-2">
          {data.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2.5 py-3.5">
              <IconTile name="chatCheck" className="max-sm:hidden" />
              <div className="min-w-0 flex-1 basis-60">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <Link href={`/review/${r.token}`} className="-my-2.5 max-w-full truncate py-2.5 font-medium hover:text-sky-deep">
                    {r.title}
                  </Link>
                  <Tag tone={toneOf(r)}>{stateOf(r)}</Tag>
                </div>
                <Facts className="tnum mt-0.5 text-sm text-ink-2">
                  {`รอบที่ ${r.round}`}
                  {r.orderId ? "ผูกกับออเดอร์" : ACCESS[r.accessMode]}
                  {r.expiresAt && `ถึง ${thDate(r.expiresAt)}`}
                  {!!r.commentCount && <span className="font-medium text-ink">{r.commentCount} จุดที่ยังไม่แก้</span>}
                </Facts>
              </div>
              <div className="flex items-center gap-1">
                <CopyButton size="sm" text={reviewUrl(r.token)} />
                <button type="button" onClick={() => (setErr(null), setAsking(r))} aria-label={`ลบลิงก์ ${r.title}`} className="grid size-11 place-items-center rounded-full text-ink-2 transition-colors hover:bg-bad-tint hover:text-bad">
                  <Trash2 size={18} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      </Card>
      <LoadMore more={list.more} unit="ลิงก์" />
      {asking && (
        <Modal
          title="ลบลิงก์ตรวจงานนี้"
          onClose={() => setAsking(null)}
          busy={busy}
          footer={
            <>
              <Button variant="quiet" onClick={() => setAsking(null)} disabled={busy}>
                ไม่ลบ
              </Button>
              <Button variant="delete" onClick={() => void remove()} disabled={busy}>
                {busy ? "กำลังลบ…" : "ลบลิงก์"}
              </Button>
            </>
          }
        >
          <p className="text-base">ลูกค้าจะเปิด “{asking.title}” ไม่ได้อีก และคอมเมนต์ในลิงก์นี้หายไปด้วย คลิปในคลังยังอยู่</p>
          <Problem className="mt-3">{err}</Problem>
        </Modal>
      )}
    </>
  );
}
