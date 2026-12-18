"use client";

/**
 * Making the link a client checks a draft with. The copy they see gets its watermark here, in the
 * creator's browser, before anything is sent: the real file never leaves the library until it is
 * released.
 */
import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { api } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import { usePages } from "@/lib/api/pages";
import { useSession } from "@/lib/api/session";
import type { CreatorVideo, Order, ReviewAccessMode, ReviewLink } from "@/lib/api/types";
import { clipFile, uploadReviewCopy } from "@/lib/clips/library";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Duo } from "@/components/ui/Duo";
import { LoadMore } from "@/components/ui/LoadMore";
import { areaClass, Chips, Dropdown, Field, inputClass, Switch } from "@/components/workspace/form";
import { JobStatus, useJob } from "./useJob";

const ACCESS: readonly (readonly [ReviewAccessMode, string])[] = [
  ["public", "ทุกคนที่มีลิงก์"],
  ["password", "ต้องใส่รหัส"],
  ["emails", "เฉพาะอีเมลที่เลือก"],
];
const EXPIRES = [
  ["7", "7 วัน"],
  ["30", "30 วัน"],
  ["90", "90 วัน"],
  ["0", "ไม่หมดอายุ"],
] as const;

export const reviewUrl = (token: string) => `${window.location.origin}/review/${token}`;

export function CopyButton({ text, label = "คัดลอกลิงก์", size = "md" }: { text: string; label?: string; size?: "sm" | "md" }) {
  const [done, setDone] = useState<"ok" | "no" | null>(null);
  return (
    <Button
      size={size}
      variant="line"
      onClick={() =>
        void navigator.clipboard.writeText(text).then(
          () => {
            setDone("ok");
            setTimeout(() => setDone(null), 1800);
          },
          () => setDone("no"),
        )
      }
    >
      {done === "ok" ? <Check size={16} className="text-good" /> : <Copy size={16} />}
      {done === "ok" ? "คัดลอกแล้ว" : done === "no" ? "คัดลอกไม่ได้ กดค้างที่ลิงก์แทน" : label}
    </Button>
  );
}

export function ReviewForm({ video, orderId, onBusy, onMade }: { video: CreatorVideo; orderId?: string; onBusy: (b: boolean) => void; onMade: () => void }) {
  const user = useSession((s) => s.user);
  // only jobs this account works on, at the step where a draft is expected
  const orders = usePages<Order>("/v1/market/orders?side=creator&state=drafting", [user?.id], 50);
  const listed = orders.data?.items ?? [];
  // the job this was opened for can be further down the list than what is loaded
  const far = !!orderId && orders.more.left && !listed.some((o) => o.id === orderId);
  const one = useApi<{ order: Order }>(far ? `/v1/market/orders/${encodeURIComponent(orderId)}?messages=1` : null).data?.order;
  const jobs = one && one.buyerId !== user?.id && ["in_progress", "revision_requested"].includes(one.status) ? [one, ...listed.filter((o) => o.id !== one.id)] : listed;
  // links a new round can go to
  const links = usePages<ReviewLink>("/v1/reviews/mine?open=1", [user?.id], 50);
  const open = links.data?.items ?? [];

  const [order, setOrder] = useState(orderId ?? "");
  const [replace, setReplace] = useState("");
  const [title, setTitle] = useState(video.title);
  const [access, setAccess] = useState<ReviewAccessMode>("public");
  const [password, setPassword] = useState("");
  const [emails, setEmails] = useState("");
  const [expires, setExpires] = useState<string>("30");
  const [note, setNote] = useState("");
  const [protect, setProtect] = useState(true);
  const [made, setMade] = useState<ReviewLink | null>(null);
  const [bad, setBad] = useState<{ password?: string; emails?: string }>({});
  const { job, error, run, cancel } = useJob(onBusy);
  const job$ = jobs.find((o) => o.id === order);

  const make = () => {
    const list = emails.split(/[\s,;]+/).filter(Boolean);
    const wrong =
      !order && !replace
        ? {
            ...(access === "password" && password.trim().length < 6 ? { password: "อย่างน้อย 6 ตัวอักษร" } : {}),
            ...(access === "emails" && !list.some((e) => /^\S+@\S+\.\S+$/.test(e)) ? { emails: "ใส่อย่างน้อย 1 อีเมล" } : {}),
          }
        : {};
    setBad(wrong);
    if (!user || Object.keys(wrong).length) return;
    void run("กำลังเตรียมคลิป", async ({ signal, step }) => {
      let previewUrl: string | undefined;
      if (protect) {
        const file = await clipFile(video, signal);
        previewUrl = await uploadReviewCopy(file, {
          title: video.title,
          userId: user.id,
          // Pro leaves our name off everything a client sees
          mark: user.plan === "pro" ? "ตัวอย่างตรวจงาน" : "ตัวอย่างตรวจงาน Edity",
          signal,
          onProgress: (pct, s) => (s === "render" ? step("กำลังใส่ลายน้ำ", pct * 0.7) : step("กำลังอัปโหลดตัวอย่าง", 70 + pct * 0.28)),
        });
      }
      step("กำลังสร้างลิงก์", 99);
      const clip = { videoId: video.id, ...(protect ? { previewUrl } : { unprotected: true }), note: note.trim() || undefined };
      const r = replace
        ? await api<{ review: ReviewLink }>(`/v1/reviews/${replace}/version`, { body: clip, signal })
        : await api<{ review: ReviewLink }>("/v1/reviews", {
            signal,
            body: {
              ...clip,
              title: title.trim() || video.title,
              ...(order
                ? { orderId: order }
                : { accessMode: access, expiresDays: Number(expires), ...(access === "password" ? { password: password.trim() } : {}), ...(access === "emails" ? { allowedEmails: list } : {}) }),
            },
          });
      setMade(r.review);
      onMade();
    });
  };

  if (made) {
    const url = reviewUrl(made.token);
    return (
      <div>
        <p className="flex items-center gap-2 text-base font-semibold">
          <Check size={18} className="text-good" /> {made.orderId ? "ส่งร่างให้ผู้จ้างแล้ว" : made.round > 1 ? `อัปเดตเป็นรอบที่ ${made.round} แล้ว ลิงก์เดิมใช้ได้เลย` : "ลิงก์พร้อมส่งแล้ว"}
        </p>
        <p className="mt-4 select-all break-all rounded-xl bg-n-100 px-4 py-3 text-sm">{url}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <CopyButton text={url} />
          <ButtonLink href={`/review/${made.token}`} variant="quiet">
            <Duo name="screen" size={20} /> ดูแบบที่ลูกค้าเห็น
          </ButtonLink>
        </div>
        <p className="mt-4 max-w-[58ch] text-sm text-ink-2">
          {made.orderId ? "ผู้จ้างเปิดดูและอนุมัติในห้องตรวจงานได้เลย พออนุมัติแล้วไฟล์จริงจะเปิดให้ดาวน์โหลดเอง เพราะเงินอยู่ใน Safe Pay แล้ว" : "ลูกค้าปักคอมเมนต์ตามวินาทีได้โดยไม่ต้องสมัคร ได้รับเงินแล้วค่อยกดปล่อยไฟล์จริงในห้องตรวจงาน"}
        </p>
      </div>
    );
  }

  const busy = !!job;
  return (
    <div className="grid grid-cols-1 gap-5">
      <fieldset disabled={busy} className="grid grid-cols-1 gap-5">
        {(jobs.length > 0 || orderId) && (
          <Field label="ส่งให้งานไหน">
            <Dropdown
              value={order}
              onChange={(v) => (setOrder(v), setReplace(""))}
              options={[
                ["", "ไม่ผูกกับออเดอร์ ส่งลิงก์เอง"],
                ...jobs.map((o) => [o.id, `${o.title} (${o.buyerName})`] as const),
                ...(orderId && !job$ ? [[orderId, orders.loading || (far && !one) ? "กำลังโหลดงาน…" : "งานนี้ยังไม่ถึงขั้นส่งร่าง"] as const] : []),
              ]}
            />
          </Field>
        )}
        <LoadMore small more={orders.more} unit="งาน" className="!mt-0" />
        {order ? (
          <Field label="ข้อความถึงผู้จ้าง" optional>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={1000} placeholder="เช่น แก้ราคาและซับตามที่ขอแล้ว" className={areaClass} />
          </Field>
        ) : (
          <>
            {open.length > 0 && (
              <Field label="ลิงก์">
                <Dropdown value={replace} onChange={setReplace} options={[["", "สร้างลิงก์ใหม่"], ...open.map((r) => [r.id, `อัปเดตลิงก์เดิม: ${r.title} (รอบที่ ${r.round + 1})`] as const)]} />
              </Field>
            )}
            <LoadMore small more={links.more} unit="ลิงก์" className="!mt-0" />
            {!replace && (
              <>
                <Field label="ชื่อที่ลูกค้าเห็น">
                  <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} className={inputClass} />
                </Field>
                <div>
                  <p className="mb-1.5 text-sm font-medium">ใครเปิดดูได้</p>
                  <Chips label="ใครเปิดดูได้" options={ACCESS} value={[access]} onChange={([v]) => setAccess(v)} single />
                  {access === "password" && (
                    <Field label="รหัสผ่าน" className="mt-3" error={bad.password} hint="ส่งรหัสให้ลูกค้าแยกจากลิงก์">
                      <input value={password} onChange={(e) => setPassword(e.target.value)} maxLength={64} autoComplete="off" className={inputClass} />
                    </Field>
                  )}
                  {access === "emails" && (
                    <Field label="อีเมลที่เปิดได้" className="mt-3" error={bad.emails} hint="คั่นด้วยเว้นวรรคหรือจุลภาค คนที่เปิดต้องเข้าสู่ระบบ Edity ด้วยอีเมลนี้">
                      <textarea value={emails} onChange={(e) => setEmails(e.target.value)} rows={2} inputMode="email" className={areaClass} />
                    </Field>
                  )}
                </div>
                <div>
                  <p className="mb-1.5 text-sm font-medium">เปิดได้นานแค่ไหน</p>
                  <Chips label="อายุลิงก์" options={EXPIRES} value={[expires as "30"]} onChange={([v]) => setExpires(v)} single />
                </div>
              </>
            )}
          </>
        )}
        <Switch checked={protect} onChange={setProtect} label="ใส่ลายน้ำในคลิปที่ลูกค้าเห็น" sub={protect ? (order ? "แบรนด์ได้ไฟล์จริงเมื่อกดอนุมัติ" : "ลูกค้าได้ไฟล์จริงเมื่อคุณกดปล่อยไฟล์ในห้องตรวจ แม้กดอนุมัติแล้วก็ตาม") : "ลูกค้าจะเห็นคลิปจริงแบบไม่มีลายน้ำ และอาจบันทึกไปใช้ได้"} />
      </fieldset>
      <JobStatus job={job} error={error} cancel={cancel} onPaid={make} />
      {!busy && (
        <div>
          <Button onClick={make} disabled={!!order && !job$}>
            {order ? "ส่งร่างให้ตรวจ" : replace ? "อัปเดตลิงก์" : "สร้างลิงก์"}
          </Button>
        </div>
      )}
    </div>
  );
}
