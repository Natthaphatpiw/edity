"use client";

/**
 * /review/<token>: a client watches a draft, pins comments to moments, and approves it or asks for
 * changes. The same page is the creator's: their comments list, what to fix, and the next step.
 * What a viewer may see is decided by the server; a viewer's player loads the watermarked copy.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useParams, useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { api, ApiError, signInHref } from "@/lib/api/client";
import { useSession } from "@/lib/api/session";
import { REVIEW_TAGS, type CreatorVideo, type ReviewComment, type ReviewLink, type ReviewRoomData, type ReviewTag } from "@/lib/api/types";
import { editClip } from "@/lib/clips/library";
import { giveChat } from "@/lib/studio/handoff";
import { cn } from "@/lib/util/format";
import { Button, ButtonLink, buttonClass } from "@/components/ui/Button";
import { Card, IconTile } from "@/components/ui/Card";
import { Duo, type DuoName } from "@/components/ui/Duo";
import { Logo } from "@/components/ui/Logo";
import { PageHead } from "@/components/ui/PageHead";
import { SkyTop } from "@/components/ui/SkyTop";
import { CopyButton } from "@/components/clips/ReviewForm";
import { JobStatus, useJob } from "@/components/clips/useJob";
import { areaClass, Chips, Field, inputClass } from "@/components/workspace/form";
import { Modal, Problem } from "@/components/workspace/Modal";

const NAME_KEY = "edity:review-name";
const passKey = (token: string) => `edity:review-pass:${token}`;
const stored = (s: "local" | "session", key: string) => {
  try {
    return (s === "local" ? localStorage : sessionStorage).getItem(key) ?? "";
  } catch {
    return "";
  }
};
const store = (s: "local" | "session", key: string, v: string) => {
  try {
    (s === "local" ? localStorage : sessionStorage).setItem(key, v);
  } catch {
    /* private mode: asked again next time */
  }
};

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const TAGS = Object.entries(REVIEW_TAGS) as [ReviewTag, string][];
const CHECKS = ["เห็นสินค้าชัดและถูกตัว", "ชื่อแบรนด์ ราคา และโปรโมชันถูกต้อง", "ไม่มีคำกล่าวอ้างเกินจริง", "ซับไม่มีคำผิดและไม่บังสินค้า", "ช่วง 3 วินาทีแรกชวนดูต่อ"];

export function ReviewRoom() {
  const token = String(useParams<{ token: string }>().token ?? "");
  const ready = useSession((s) => s.ready);
  const user = useSession((s) => s.user);
  const [room, setRoom] = useState<ReviewRoomData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const call = useCallback(
    <T,>(path: string, opts: { method?: string; body?: unknown } = {}) => {
      const pass = stored("session", passKey(token));
      return api<T>(`/v1/reviews/${encodeURIComponent(token)}${path}`, { ...opts, ...(pass ? { headers: { "X-Review-Pass": pass } } : {}) });
    },
    [token],
  );

  const uid = user?.id;
  useEffect(() => {
    if (!ready) return;
    let live = true;
    const load = (first: boolean) =>
      call<ReviewRoomData>("").then(
        (r) => {
          if (!live) return;
          setError(null);
          // a signed address is new in every answer: keep the one that is playing unless the clip changed
          setRoom((cur) => (cur?.review && r.review && cur.review.round === r.review.round && cur.review.released === r.review.released && cur.role === r.role ? { ...r, streamUrl: cur.streamUrl } : r));
        },
        (e: unknown) => live && first && setError((e as Error).message),
      );
    void load(true);
    // the other side may be commenting right now
    const t = setInterval(() => document.visibilityState === "visible" && void load(false), 20_000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [ready, uid, call]);

  if (error && !room)
    return (
      <Plain icon="link" title="เปิดลิงก์ตรวจงานไม่ได้">
        <p className="text-ink-2">{error}</p>
      </Plain>
    );
  if (!room)
    return (
      <Plain title="กำลังเปิดคลิป…">
        <div className="h-40 animate-pulse rounded-2xl bg-n-100 motion-reduce:animate-none" aria-busy />
      </Plain>
    );
  if (room.locked || !room.review) return <Locked room={room} token={token} onOpen={setRoom} />;
  return <Room room={room as OpenRoom} token={token} call={call} onRoom={setRoom} />;
}

type OpenRoom = ReviewRoomData & { review: ReviewLink };
type Call = <T>(path: string, opts?: { method?: string; body?: unknown }) => Promise<T>;

/** one thing to say before (or instead of) the clip: a card in the middle of the sky */
function Plain({ title, icon, children }: { title: string; icon?: DuoName; children: ReactNode }) {
  return (
    <div className="relative isolate min-h-dvh">
      <SkyTop tall />
      <main className="mx-auto max-w-[480px] px-4 pb-12 pt-10 sm:pt-16 short:pt-5">
        <div className="flex justify-center">
          <Logo />
        </div>
        <section className="card mt-6 sm:!p-8 short:mt-3">
          {icon && <IconTile name={icon} size={52} className="mb-4 short:hidden" />}
          <h1 className="text-2xl font-semibold">{title}</h1>
          <div className="mt-2">{children}</div>
        </section>
      </main>
    </div>
  );
}

/* ---------------- before the room opens ---------------- */

function Locked({ room, token, onOpen }: { room: ReviewRoomData; token: string; onOpen: (r: ReviewRoomData) => void }) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const unlock = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ room: ReviewRoomData; pass?: string }>(`/v1/reviews/${encodeURIComponent(token)}/unlock`, { body: { password } });
      if (r.pass) store("session", passKey(token), r.pass);
      onOpen(r.room);
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  };
  if (room.locked === "expired")
    return (
      <Plain icon="clock" title="ลิงก์นี้หมดอายุแล้ว">
        <p className="text-ink-2">ขอลิงก์ใหม่จาก {room.ownerName} ได้เลย</p>
      </Plain>
    );
  if (room.locked === "signin")
    return (
      <Plain icon="user" title={`${room.ownerName} ส่งคลิปให้ตรวจ`}>
        <p className="text-ink-2">ลิงก์นี้เปิดได้เฉพาะอีเมลที่เจ้าของเลือกไว้ เข้าสู่ระบบด้วยอีเมลที่ได้รับเชิญ</p>
        <ButtonLink href={signInHref(`/review/${token}`)} size="lg" className="mt-6 w-full">
          เข้าสู่ระบบ
        </ButtonLink>
      </Plain>
    );
  if (room.locked === "forbidden")
    return (
      <Plain icon="user" title="บัญชีนี้ยังไม่ได้รับเชิญ">
        <p className="text-ink-2">เข้าสู่ระบบด้วยอีเมลที่ได้รับเชิญ หรือขอให้ {room.ownerName} เพิ่มอีเมลของคุณ</p>
      </Plain>
    );
  return (
    <Plain icon="shield" title={`${room.ownerName} ส่งคลิปให้ตรวจ`}>
      <form onSubmit={(e) => void unlock(e)} className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-5">
        <Field label="รหัสผ่าน" hint="ขอจากคนที่ส่งลิงก์ให้คุณ" error={err}>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus autoComplete="off" className={inputClass} />
        </Field>
        <Button type="submit" size="lg" disabled={busy || !password}>
          {busy ? "กำลังเปิด…" : "เปิดดูคลิป"}
        </Button>
      </form>
    </Plain>
  );
}

/* ---------------- the room ---------------- */

function Room({ room, token, call, onRoom }: { room: OpenRoom; token: string; call: Call; onRoom: (r: ReviewRoomData | ((cur: ReviewRoomData | null) => ReviewRoomData | null)) => void }) {
  const { review, role, order } = room;
  const owner = role === "owner";
  const video = useRef<HTMLVideoElement>(null);
  const [duration, setDuration] = useState(0);
  /** width over height; an upright clip until the file says otherwise */
  const [ratio, setRatio] = useState(9 / 16);
  const [now, setNow] = useState(0);
  const [lost, setLost] = useState(false);

  const current = useMemo(() => room.comments.filter((c) => c.round === review.round).sort((a, b) => a.timeSec - b.timeSec), [room.comments, review.round]);
  const earlier = room.comments.filter((c) => c.round < review.round);
  const seek = (t: number) => {
    const v = video.current;
    if (!v) return;
    v.currentTime = t;
    v.pause();
    v.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };
  const addComment = (c: ReviewComment) => onRoom((cur) => cur && { ...cur, comments: [...cur.comments.filter((x) => x.id !== c.id), c] });
  const answer = (r: ReviewRoomData) => onRoom((cur) => ({ ...r, streamUrl: r.review?.released ? r.streamUrl : (cur?.streamUrl ?? r.streamUrl) }));

  const backToJob = room.order && (owner || room.role === "buyer") ? room.order.id : null;
  const tools = (backToJob || owner) && (
    <>
      {backToJob && (
        <ButtonLink href={`/orders/${backToJob}`} variant={review.hideBranding ? "line" : "quiet"} size="sm" className="max-sm:!px-3">
          กลับไปหน้างาน
        </ButtonLink>
      )}
      {owner && <CopyButton size="sm" text={typeof window === "undefined" ? "" : `${window.location.origin}/review/${token}`} />}
    </>
  );

  return (
    <div className="relative isolate flow-root min-h-dvh pb-32 beside:pb-12">
      <SkyTop />
      {!review.hideBranding && (
        <header className="wrap sticky top-[max(1rem,env(safe-area-inset-top))] z-30 mt-4 short:static">
          <div className="flex h-17 items-center justify-end gap-2 rounded-full border-2 border-white bg-[rgb(246_248_250/0.95)] pl-5 pr-2.5 shadow-lift sm:pl-6 short:h-15">
            <Logo className="mr-auto" />
            {tools}
          </div>
        </header>
      )}

      <main className="wrap pt-5 md:pt-7 short:pt-3">
        <PageHead title={<span className="break-words">{review.title}</span>} sub={`โดย ${room.ownerName}${review.round > 1 ? ` รอบที่ ${review.round}` : ""}`} action={review.hideBranding ? tools : undefined} className="px-1 sm:px-2" />
        <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 md:mt-5 md:gap-5 beside:grid-cols-[minmax(0,1fr)_400px] short:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] short:gap-4 fold:grid-cols-2">
          <section aria-label="คลิป" className={cn("card min-w-0 beside:sticky beside:self-start short:top-3", review.hideBranding ? "beside:top-5" : "beside:top-28")}>
            {/* as large as fits the screen, in the clip's own shape, so the pins below line up with it */}
            <div className="mx-auto" style={{ width: `min(100%, calc(max(12rem, min(70dvh, 100dvh - ${review.hideBranding ? 17 : 21}rem)) * ${ratio}))` }}>
              <div className="overflow-hidden rounded-2xl bg-n-900" style={{ aspectRatio: ratio }}>
                {/* the watermark is in the picture itself, so the player needs no tricks. #t: an iPhone draws no first picture without it */}
                <video
                  key={room.streamUrl}
                  ref={video}
                  src={`${room.streamUrl}#t=0.001`}
                  controls
                  playsInline
                  controlsList="nodownload"
                  preload="metadata"
                  onLoadedMetadata={(e) => {
                    const v = e.currentTarget;
                    setDuration(v.duration || 0);
                    if (v.videoWidth && v.videoHeight) setRatio(v.videoWidth / v.videoHeight);
                  }}
                  onTimeUpdate={(e) => setNow(e.currentTarget.currentTime)}
                  onError={() => setLost(true)}
                  className="h-full w-full object-contain"
                />
              </div>
              {lost && (
                <p className="mt-2 text-sm text-ink-2">
                  เล่นคลิปไม่ได้{" "}
                  <button type="button" onClick={() => window.location.reload()} className="min-h-11 font-medium text-sky-deep hover:text-ink hover:underline">
                    โหลดใหม่
                  </button>
                </p>
              )}
              {current.length > 0 && duration > 0 && (
                <div className="relative mt-3 h-8" role="group" aria-label="จุดที่มีคอมเมนต์">
                  <span aria-hidden className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-n-200" />
                  <span aria-hidden className="absolute left-0 top-1/2 h-1 w-full origin-left -translate-y-1/2 rounded-full bg-n-400" style={{ transform: `scaleX(${Math.min(1, now / duration)})` }} />
                  {current.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => seek(c.timeSec)}
                      title={c.text}
                      aria-label={`ไปที่ ${mmss(c.timeSec)}: ${c.text}`}
                      style={{ left: `${Math.min(98, Math.max(2, (c.timeSec / duration) * 100))}%` }}
                      className="absolute top-0 grid h-8 w-8 -translate-x-1/2 place-items-center pointer-coarse:-top-1.5 pointer-coarse:size-11"
                    >
                      <span className={cn("block size-4 rounded-full ring-[3px] ring-white", c.resolved ? "bg-good" : "bg-sky-deep")} />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>

          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-4 md:gap-5 short:gap-4">
            {owner ? <OwnerPanel room={room} current={current} onRoom={answer} /> : <ViewerPanel room={room} token={token} current={current} call={call} onRoom={answer} />}
            <Comments room={room} current={current} earlier={earlier} call={call} at={now} seek={seek} pause={() => video.current?.pause()} onComment={addComment} canWrite={!review.released && !(order && ["completed", "refunded", "cancelled"].includes(order.status))} />
          </div>
        </div>
      </main>
    </div>
  );
}

/* ---------------- the client's side ---------------- */

function ViewerPanel({ room, token, current, call, onRoom }: { room: OpenRoom; token: string; current: ReviewComment[]; call: Call; onRoom: (r: ReviewRoomData) => void }) {
  const { review, role, order } = room;
  const user = useSession((s) => s.user);
  const [ask, setAsk] = useState<"approve" | "changes" | null>(null);
  const [name, setName] = useState(() => stored("local", NAME_KEY));
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const pins = current.filter((c) => c.authorRole === "client").length;
  const approved = !!review.approvedAt;

  const send = async () => {
    setBusy(true);
    setErr(null);
    try {
      if (name.trim()) store("local", NAME_KEY, name.trim());
      onRoom(ask === "approve" ? await call<ReviewRoomData>("/approve", { body: { name: name.trim() } }) : await call<ReviewRoomData>("/changes", { body: { note: note.trim() } }));
      setAsk(null);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (review.released && room.downloadUrl)
    return (
      <Card aria-label="ผลการตรวจ">
        <Passed>งานผ่านแล้ว ใช้ไฟล์จริงได้เลย</Passed>
        <div className="mt-4 flex flex-wrap gap-2">
          <a href={room.downloadUrl} download={`${review.title}.mp4`} className={buttonClass("ink", "md")}>
            <Duo name="download" size={20} invert /> ดาวน์โหลดไฟล์จริง
          </a>
          {order && role === "buyer" && (
            <ButtonLink href={`/orders/${order.id}`} variant="line">
              ไปขั้นต่อไปของงาน
            </ButtonLink>
          )}
        </div>
        {!order && room.ownerHandle && <Hire handle={room.ownerHandle} name={room.ownerName} />}
      </Card>
    );
  if (approved)
    return (
      <Card aria-label="ผลการตรวจ">
        <Passed>{review.approvedBy || "ลูกค้า"} อนุมัติแล้ว</Passed>
        <p className="mt-2 text-sm text-ink-2">รอ {room.ownerName} ปล่อยไฟล์จริง ลิงก์นี้จะมีปุ่มดาวน์โหลดขึ้นมาเอง</p>
        {room.ownerHandle && <Hire handle={room.ownerHandle} name={room.ownerName} />}
      </Card>
    );
  if (order && role !== "buyer")
    return (
      <Card aria-label="ผลการตรวจ">
        <p className="text-sm">งานนี้ผู้จ้างเป็นคนอนุมัติ คุณดูคลิปและปักคอมเมนต์ช่วยได้</p>
        {!user && (
          <ButtonLink href={signInHref(`/review/${token}`)} variant="line" size="sm" className="mt-3">
            ฉันคือผู้จ้าง เข้าสู่ระบบ
          </ButtonLink>
        )}
      </Card>
    );
  // an order that is past this step (paid out, disputed): the order page has the rest
  if (order && order.status !== "draft_submitted")
    return (
      <Card aria-labelledby="verdict-h">
        <h2 id="verdict-h" className="text-xl font-semibold">{order.status === "revision_requested" ? "ส่งให้ครีเอเตอร์แก้แล้ว" : "งานนี้ผ่านขั้นตรวจร่างแล้ว"}</h2>
        <p className="mt-1 text-sm text-ink-2">{order.status === "revision_requested" ? "แก้เสร็จแล้วเวอร์ชันใหม่จะมาอยู่ในลิงก์นี้" : "ดูขั้นต่อไปในหน้างาน"}</p>
        <ButtonLink href={`/orders/${order.id}`} variant="line" size="sm" className="mt-3">
          เปิดหน้างาน
        </ButtonLink>
      </Card>
    );
  return (
    <Card aria-labelledby="verdict-h">
      <h2 id="verdict-h" className="text-xl font-semibold">
        {review.changesRequestedAt ? "ส่งให้แก้แล้ว รอเวอร์ชันใหม่" : "ดูจบแล้ว เป็นอย่างไรบ้าง"}
      </h2>
      <details className="mt-1 text-sm">
        <summary className="flex min-h-11 cursor-pointer items-center text-ink-2 hover:text-ink">5 ข้อที่ควรเช็กก่อนอนุมัติ</summary>
        <ul className="grid">
          {CHECKS.map((c) => (
            <li key={c}>
              <label className="flex min-h-11 cursor-pointer items-center gap-3">
                <input type="checkbox" className="size-5 shrink-0 accent-[var(--ink)]" /> {c}
              </label>
            </li>
          ))}
        </ul>
      </details>
      {/* the two answers stay under the thumb on a phone, beside the clip on anything wider */}
      <div className="mt-3 flex gap-2 stacked:fixed stacked:inset-x-4 stacked:bottom-[max(1rem,env(safe-area-inset-bottom))] stacked:z-20 stacked:mx-auto stacked:mt-0 stacked:max-w-[520px] stacked:rounded-full stacked:border-[1.5px] stacked:border-white stacked:bg-white/95 stacked:p-2.5 stacked:shadow-lift">
        <Button size="lg" onClick={() => (setErr(null), setAsk("approve"))} className="flex-1">
          <Check size={17} /> อนุมัติ
        </Button>
        <Button size="lg" variant="line" onClick={() => (setErr(null), setAsk("changes"))} className="flex-1">
          ขอแก้{pins ? ` ${pins} จุด` : ""}
        </Button>
      </div>
      {ask && (
        <Modal
          title={ask === "approve" ? "อนุมัติคลิปนี้" : "ส่งให้แก้"}
          busy={busy}
          onClose={() => setAsk(null)}
          footer={
            <>
              <Button variant="quiet" onClick={() => setAsk(null)} disabled={busy}>
                ยังก่อน
              </Button>
              <Button onClick={() => void send()} disabled={busy || (ask === "approve" && !user && !name.trim()) || (ask === "changes" && !pins && note.trim().length < 5)}>
                {busy ? "กำลังส่ง…" : ask === "approve" ? "อนุมัติ" : "ส่งให้แก้"}
              </Button>
            </>
          }
        >
          {ask === "approve" ? (
            <p className="text-base">
              {order ? "อนุมัติแล้วไฟล์จริงจะเปิดให้ดาวน์โหลดทันที และงานไปขั้นถัดไป อนุมัติแล้วขอแก้เพิ่มในงานนี้ไม่ได้" : `แจ้ง ${room.ownerName} ว่าคลิปนี้ผ่าน ไฟล์จริงจะเปิดเมื่อเจ้าของคลิปได้รับเงินตามที่ตกลงกัน`}
            </p>
          ) : (
            <>
              <p className="text-base">
                {pins ? `คอมเมนต์ที่ปักไว้ ${pins} จุดจะส่งไปพร้อมกัน` : "ยังไม่ได้ปักคอมเมนต์ในคลิป เขียนสิ่งที่อยากให้แก้ตรงนี้ได้"}
                {order ? ` งานนี้ขอแก้ได้อีก ${order.revisionsLeft} ครั้ง` : ""}
              </p>
              <Field label="สรุปถึงครีเอเตอร์" optional={pins > 0} className="mt-4">
                <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={600} className={areaClass} />
              </Field>
            </>
          )}
          {ask === "approve" && !user && (
            <Field label="ชื่อของคุณ" className="mt-4">
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoComplete="name" className={inputClass} />
            </Field>
          )}
          <Problem className="mt-4">{err}</Problem>
        </Modal>
      )}
    </Card>
  );
}

/** the clip passed: said once, in green */
function Passed({ children }: { children: ReactNode }) {
  return (
    <h2 className="flex items-center gap-2.5 text-xl font-semibold">
      <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-good-tint text-good">
        <Check size={16} strokeWidth={3} />
      </span>
      {children}
    </h2>
  );
}

/** a draft sent without an order: how to hire this creator through Edity next time */
function Hire({ handle, name }: { handle: string; name: string }) {
  return (
    <p className="mt-4 border-t border-line-2 pt-3 text-sm text-ink-2">
      อยากจ้าง {name} อีก{" "}
      <a href={`/m/${handle}`} className="-my-2.5 inline-block py-2.5 font-medium text-sky-deep hover:text-ink hover:underline">
        ดูเรตและขอใบเสนอราคา
      </a>
    </p>
  );
}

/* ---------------- the creator's side ---------------- */

function OwnerPanel({ room, current, onRoom }: { room: OpenRoom; current: ReviewComment[]; onRoom: (r: ReviewRoomData) => void }) {
  const { review, order } = room;
  const router = useRouter();
  const { job, error, run, cancel } = useJob();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const todo = current.filter((c) => c.authorRole === "client" && !c.resolved);
  const next = `/hub/videos?clip=${encodeURIComponent(review.videoId ?? "")}${order ? `&order=${encodeURIComponent(order.id)}` : ""}`;

  const fix = () =>
    void run("กำลังเปิดใน Editor", async ({ step }) => {
      step("กำลังเปิดใน Editor", 40);
      const { video } = await api<{ video: CreatorVideo }>(`/v1/hub/videos/${review.videoId}`);
      const how = await editClip({ ...video, hasProject: !!video.projectJson });
      giveChat(
        `แก้ตามที่ลูกค้าคอมเมนต์ ${todo.length} จุด\n${todo.map((c) => `- วินาทีที่ ${mmss(c.timeSec)}${c.tag ? ` (${REVIEW_TAGS[c.tag as ReviewTag] ?? c.tag})` : ""}: ${c.text}`).join("\n")}${how === "clip" ? "\n(คลิปนี้เป็นไฟล์ที่เรนเดอร์แล้ว ข้อความเดิมอยู่ในภาพ)" : ""}`,
      );
      router.push("/editor");
    });
  const release = async (released: boolean) => {
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ review: ReviewLink }>(`/v1/reviews/${review.id}/release`, { body: { released } });
      onRoom({ ...room, review: { ...review, released: r.review.released } });
      setAsking(false);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "ทำไม่สำเร็จ ลองอีกครั้ง");
    } finally {
      setBusy(false);
    }
  };

  const state = review.released
    ? "ลูกค้าดาวน์โหลดไฟล์จริงได้แล้ว"
    : review.approvedAt
      ? `${review.approvedBy || "ลูกค้า"} อนุมัติแล้ว`
      : review.changesRequestedAt
        ? `ลูกค้าขอแก้${todo.length ? ` ${todo.length} จุด` : ""}`
        : review.openCount
          ? "ลูกค้าเปิดดูแล้ว รอความเห็น"
          : "ยังไม่มีใครเปิดลิงก์นี้";
  return (
    <Card aria-labelledby="state-h">
      <h2 id="state-h" className="text-xl font-semibold">
        {state}
      </h2>
      <p className="mt-1 text-sm text-ink-2">
        {review.released
          ? "ไฟล์นี้ไม่มีลายน้ำ"
          : review.approvedAt && !order
            ? "ได้รับเงินแล้วกดปล่อยไฟล์จริง ลูกค้าจะดาวน์โหลดจากลิงก์เดิม"
            : review.watermarked
              ? "ลูกค้าเห็นคลิปที่มีลายน้ำ คุณเห็นคลิปจริง"
              : "ลิงก์นี้ไม่มีลายน้ำ ลูกค้าเห็นคลิปจริง"}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {todo.length > 0 && !review.released && (
          <Button variant={review.approvedAt ? "line" : "ink"} onClick={fix} disabled={!!job}>
            ให้ Edity ช่วยแก้ {todo.length} จุด
          </Button>
        )}
        {!order && (review.released ? (
          <Button variant="line" onClick={() => void release(false)} disabled={busy}>
            หยุดปล่อยไฟล์จริง
          </Button>
        ) : (
          <Button variant={review.approvedAt ? "ink" : "quiet"} onClick={() => (setErr(null), setAsking(true))}>
            ปล่อยไฟล์จริง
          </Button>
        ))}
        {!review.released && (
          <ButtonLink href={next} variant="line">
            ส่งเวอร์ชันใหม่
          </ButtonLink>
        )}
        {order && (
          <ButtonLink href={`/orders/${order.id}`} variant="quiet">
            เปิดหน้างาน
          </ButtonLink>
        )}
      </div>
      <div className="mt-3 empty:hidden">
        <JobStatus job={job} error={error} cancel={cancel} />
      </div>
      {!asking && <Problem className="mt-3">{err}</Problem>}
      {asking && (
        <Modal
          title="ปล่อยไฟล์จริงให้ลูกค้า"
          busy={busy}
          onClose={() => setAsking(false)}
          footer={
            <>
              <Button variant="quiet" onClick={() => setAsking(false)} disabled={busy}>
                ยังก่อน
              </Button>
              <Button onClick={() => void release(true)} disabled={busy}>
                {busy ? "กำลังปล่อย…" : "ปล่อยไฟล์"}
              </Button>
            </>
          }
        >
          <p className="text-base">ทุกคนที่เปิดลิงก์นี้ได้จะดาวน์โหลดคลิปแบบไม่มีลายน้ำได้ทันที ควรทำหลังได้รับเงินครบแล้ว</p>
          <Problem className="mt-3">{err}</Problem>
        </Modal>
      )}
    </Card>
  );
}

/* ---------------- comments ---------------- */

function Comments({
  room,
  current,
  earlier,
  call,
  at,
  seek,
  pause,
  onComment,
  canWrite,
}: {
  room: OpenRoom;
  current: ReviewComment[];
  earlier: ReviewComment[];
  call: Call;
  at: number;
  seek: (t: number) => void;
  pause: () => void;
  onComment: (c: ReviewComment) => void;
  canWrite: boolean;
}) {
  const user = useSession((s) => s.user);
  const [text, setText] = useState("");
  const [tag, setTag] = useState<ReviewTag | "">("");
  const [time, setTime] = useState<number | null>(null);
  const [name, setName] = useState(() => stored("local", NAME_KEY));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const when = time ?? at;

  const send = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      if (name.trim()) store("local", NAME_KEY, name.trim());
      const r = await call<{ comment: ReviewComment }>("/comments", { body: { timeSec: when, authorName: name.trim(), tag, text: text.trim() } });
      onComment(r.comment);
      setText("");
      setTag("");
      setTime(null);
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const tick = async (c: ReviewComment) => {
    onComment({ ...c, resolved: !c.resolved });
    try {
      await call(`/comments/${c.id}`, { method: "PATCH", body: { resolved: !c.resolved } });
    } catch (x) {
      onComment(c);
      setErr((x as Error).message);
    }
  };

  const row = (c: ReviewComment) => (
    <li key={c.id} className="flex gap-3 py-3.5">
      <button type="button" onClick={() => seek(c.timeSec)} className="tnum h-9 shrink-0 rounded-full bg-note-sky px-3 text-sm font-medium text-sky-ink transition-colors hover:bg-[#cfe3f8] pointer-coarse:h-11 pointer-coarse:px-3.5" aria-label={`ไปที่ ${mmss(c.timeSec)}`}>
        {mmss(c.timeSec)}
      </button>
      <div className="min-w-0 flex-1">
        <p className={cn("whitespace-pre-line break-words", c.resolved && "text-ink-2")}>{c.text}</p>
        <p className="mt-0.5 text-sm text-ink-2">
          {c.authorName}
          {c.authorRole === "owner" ? " (เจ้าของคลิป)" : ""}
          {c.tag && c.tag in REVIEW_TAGS && <span className="ml-2">{REVIEW_TAGS[c.tag as ReviewTag]}</span>}
          {c.resolved && <span className="ml-2 text-good">แก้แล้ว</span>}
        </p>
      </div>
      {room.role === "owner" && c.authorRole === "client" && (
        <button
          type="button"
          onClick={() => void tick(c)}
          aria-pressed={c.resolved}
          aria-label={c.resolved ? "ยังไม่ได้แก้" : "แก้แล้ว"}
          title={c.resolved ? "ยังไม่ได้แก้" : "แก้แล้ว"}
          className={cn("grid size-11 shrink-0 place-items-center rounded-full transition-colors", c.resolved ? "bg-good-tint text-good" : "bg-raise text-n-500 hover:bg-raise-hover hover:text-ink")}
        >
          <Check size={16} />
        </button>
      )}
    </li>
  );

  return (
    <Card aria-labelledby="cm-h">
      <h2 id="cm-h" className="text-xl font-semibold">
        คอมเมนต์{current.length ? <span className="tnum font-medium text-ink-2"> {current.length}</span> : ""}
      </h2>
      {canWrite && (
        <form onSubmit={(e) => void send(e)} className="mt-3 rounded-2xl bg-n-100 p-4 [--raise-hover:var(--n-50)] [--raise:var(--n-0)]">
          <div className="flex min-h-8 flex-wrap items-center gap-x-3 text-sm">
            <span className="flex items-center gap-2">
              <Duo name="chat" size={20} />
              ที่วินาที <span className="tnum font-semibold">{mmss(when)}</span>
            </span>
            {time !== null && (
              <button type="button" onClick={() => setTime(null)} className="min-h-8 font-medium text-sky-deep hover:text-ink hover:underline pointer-coarse:min-h-11">
                ใช้ตำแหน่งที่เล่นอยู่
              </button>
            )}
          </div>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onFocus={() => {
              // the moment being talked about stays put while typing
              pause();
              if (time === null) setTime(Math.round(at * 10) / 10);
            }}
            rows={2}
            maxLength={600}
            placeholder="หยุดคลิปตรงจุดที่อยากพูดถึง แล้วพิมพ์ที่นี่"
            aria-label="คอมเมนต์"
            className={cn(areaClass, "mt-2 block")}
          />
          {room.role !== "owner" && (
            <div className="mt-2.5">
              <Chips label="เรื่องที่อยากให้แก้" options={TAGS} value={tag ? [tag] : []} onChange={(v) => setTag(v.at(-1) ?? "")} />
            </div>
          )}
          {!user && (
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="ชื่อของคุณ" aria-label="ชื่อของคุณ" autoComplete="name" className={cn(inputClass, "mt-2")} />
          )}
          <Problem className="mt-2">{err}</Problem>
          <Button type="submit" variant="sky" className="mt-3" disabled={busy || !text.trim() || (!user && !name.trim())}>
            {busy ? "กำลังส่ง…" : "ปักคอมเมนต์"}
          </Button>
        </form>
      )}
      {current.length > 0 ? <ul className="mt-2 divide-y divide-line-2">{current.map(row)}</ul> : !canWrite ? <p className="mt-2 text-sm text-ink-2">ไม่มีคอมเมนต์ในรอบนี้</p> : null}
      {earlier.length > 0 && (
        <details className="mt-3 border-t border-line-2 pt-2">
          <summary className="flex min-h-11 cursor-pointer items-center text-sm text-ink-2 hover:text-ink">คอมเมนต์รอบก่อน {earlier.length}</summary>
          <ul className="divide-y divide-line-2">{earlier.map(row)}</ul>
        </details>
      )}
    </Card>
  );
}
