"use client";

/** The one thing to do next in an order, for whoever is looking at it. */
import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { ExternalLink, Paperclip, Star } from "lucide-react";
import { api } from "@/lib/api/client";
import { blobFileName, uploadToBlob, type UploadStatus } from "@/lib/api/blob-upload";
import { useApi } from "@/lib/api/hooks";
import type { PaymentOrder } from "@/lib/api/types";
import { useCheckout } from "@/lib/billing/checkout-store";
import { readBrief } from "@/lib/market/brief";
import { ACTION_LABEL, ORDER_STATUS } from "@/lib/market/labels";
import { baht, cn, thDate, timeLeft } from "@/lib/util/format";
import { Button, ButtonLink, buttonClass } from "@/components/ui/Button";
import { chipClass } from "@/components/ui/Pick";
import { Field, areaClass, inputClass } from "@/components/workspace/form";
import { Modal, Problem } from "@/components/workspace/Modal";
import { Removed } from "@/components/safety/Removed";
import { OpenProject, SparkForm, Terms, TrackingForm } from "./OrderPanels";
import { adRights, chatTip, Confirm, CopyButton, isStuck, needsSpark, useOrderAction, type RoomData } from "./shared";

interface StepProps {
  d: RoomData;
  onChange: (d: RoomData) => void;
}

/** full width in the narrow card beside the conversation, its own width on a tablet */
const WIDE = "w-full @md:w-auto";
const ACTIONS = "mt-5 flex flex-wrap items-center gap-2";

/** what is left to do by the side that is looking; `mine` = the order waits for them */
function Head({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <>
      <h2 id="next-h" className="text-xl font-semibold">
        {title}
      </h2>
      {children && <div className="mt-1 max-w-[62ch] text-base text-n-700">{children}</div>}
    </>
  );
}

export function NextStep({ d, isBuyer, canCreator, now, onChange }: StepProps & { isBuyer: boolean; canCreator: boolean; now: number }) {
  const o = d.order;
  const auto = o.autoAt ? timeLeft(o.autoAt, now) : null;
  const p = { d, onChange };
  switch (o.status) {
    case "awaiting_payment":
      if (isStuck(o)) return <ClosedBeforePay {...p} />;
      return isBuyer ? <PayStep {...p} /> : <WaitForPayment {...p} />;
    case "in_progress":
    case "revision_requested": {
      // a sample creator's parcel and draft are the buyer's to play, after their own part
      if (isBuyer && o.sendsProduct && !o.trackingNo && !o.productReceivedAt)
        return (
          <>
            <Head title="ส่งสินค้าให้ครีเอเตอร์ แล้วใส่เลขพัสดุ">กำหนดส่งร่าง {o.days} วันจะเริ่มนับตอนครีเอเตอร์กดว่าได้รับของ{chatTip(o, "ที่อยู่จัดส่งคุยกันในแชตของออเดอร์นี้")}</Head>
            <div className="mt-4">
              <TrackingForm {...p} />
            </div>
          </>
        );
      if (canCreator) return <MakeStep {...p} />;
      return (
        <Head title={o.status === "revision_requested" ? "ครีเอเตอร์กำลังแก้ตามที่คุณขอ" : "ครีเอเตอร์กำลังทำคลิป"}>
          {o.sendsProduct && !o.productReceivedAt
            ? "สินค้ากำลังเดินทาง ครีเอเตอร์จะกดยืนยันเมื่อของถึง"
            : `ร่างจะมาให้ตรวจที่หน้านี้${o.dueAt && o.status === "in_progress" ? ` กำหนดส่งวันที่ ${thDate(o.dueAt)}` : ""} ตอนนี้คุณยังไม่ต้องทำอะไร`}
        </Head>
      );
    }
    case "draft_submitted":
      return isBuyer ? (
        <ReviewDraft {...p} auto={auto} />
      ) : (
        <Head title="ส่งร่างแล้ว รอแบรนด์ตรวจ">{auto ? `ถ้าแบรนด์ไม่ตอบ ระบบจะอนุมัติให้เอง ${auto}` : "แบรนด์จะอนุมัติหรือบอกจุดที่อยากให้แก้ในหน้านี้"}</Head>
      );
    case "draft_approved":
      return canCreator ? (
        <PostStep {...p} />
      ) : (
        <Head title="อนุมัติร่างแล้ว รอครีเอเตอร์ลงโพสต์">ลิงก์โพสต์จริงจะมาที่หน้านี้ให้คุณยืนยัน</Head>
      );
    case "posted":
      return isBuyer ? (
        <ConfirmPost {...p} auto={auto} />
      ) : needsSpark(o) && !o.sparkCode && canCreator ? (
        <>
          <Head title="ส่งรหัสโฆษณาให้แบรนด์">งานนี้รวมสิทธิ์ยิงแอด {o.sparkAdsDays} วัน แบรนด์ต้องใช้รหัสจาก TikTok ของคุณ</Head>
          <div className="mt-4">
            <SparkForm {...p} />
          </div>
        </>
      ) : (
        <Head title="ลงโพสต์แล้ว รอแบรนด์ยืนยัน">{auto ? `ถ้าแบรนด์ไม่ตอบ ระบบจะยืนยันให้เองและปล่อยเงิน ${auto}` : "แบรนด์ยืนยันแล้ว เงินจะถูกปล่อยให้คุณ"}</Head>
      );
    case "completed":
      return isBuyer ? <AfterBuyer {...p} /> : <AfterCreator d={d} />;
    case "disputed":
      return <Head title="ทีม Edity กำลังดูเรื่องนี้">{d.actingAsDemoCreator ? "นี่คืองานซ้อมกับครีเอเตอร์ตัวอย่าง จึงไม่มีทีมงานมาตัดสิน" : `เงินยังพักไว้จนกว่าจะตัดสิน${chatTip(o, "ส่งหลักฐานหรือเล่าเพิ่มในแชตของออเดอร์นี้ได้")}`}</Head>;
    default:
      return <Head title={ORDER_STATUS[o.status].label}>{o.events.at(-1)?.note}</Head>;
  }
}

/* ---------------- money ---------------- */

function PayStep({ d, onChange }: StepProps) {
  const o = d.order;
  const openCheckout = useCheckout((s) => s.openCheckout);
  const { busy, err, setErr, act } = useOrderAction(o.id, onChange);
  const [calling, setCalling] = useState(false);
  const { data, reload } = useApi<{ payments: PaymentOrder[] }>(d.freePay ? null : "/v1/payments");
  const checking = data?.payments.find((p) => p.itemId === o.id && p.kind === "order" && p.status === "review");

  const refresh = () => {
    reload();
    api<RoomData>(`/v1/market/orders/${o.id}`).then(onChange, (e: Error) => setErr(`ชำระแล้วแต่โหลดหน้านี้ใหม่ไม่สำเร็จ ${e.message}`));
  };
  const pay = async () => {
    if (o.termsText && !o.buyerAgreedAt && !(await act("accept_terms"))) return;
    if (d.freePay) await act("pay");
    else openCheckout({ kind: "order", itemId: o.id, heading: "ชำระเงินเข้า Safe Pay", sub: o.title, onSuccess: refresh });
  };

  if (checking)
    return (
      <>
        <Head title="ส่งสลิปแล้ว กำลังตรวจ">ยอด {baht(checking.amountThb)} ตรวจผ่านแล้วงานจะเริ่มเอง ไม่ต้องโอนซ้ำ</Head>
        <Button variant="line" className={cn("mt-5", WIDE)} onClick={refresh}>
          ดูสถานะล่าสุด
        </Button>
      </>
    );
  return (
    <>
      <Head title={d.freePay ? "ซ้อมจ่าย แล้วเริ่มงาน" : `ชำระ ${baht(d.payable)} เพื่อเริ่มงาน`}>
        {d.freePay ? "รายการนี้ไม่มีการเก็บเงินจริง ใช้ลองดูว่างานเดินยังไง" : "เงินพักไว้ที่ Safe Pay ครีเอเตอร์ได้รับเมื่องานเสร็จตามข้อตกลงนี้"}
      </Head>
      {o.termsText && <Terms text={o.termsText} className="mt-4" />}
      <Problem className="mt-3">{err}</Problem>
      <div className={ACTIONS}>
        <Button size="lg" className={WIDE} onClick={() => void pay()} disabled={!!busy}>
          {busy && busy !== "cancel" ? "กำลังบันทึก…" : `${o.termsText && !o.buyerAgreedAt ? "ตกลงตามนี้ และ" : ""}${d.freePay ? "ซ้อมจ่าย" : "ชำระเงิน"}`}
        </Button>
        <Button variant="quiet" className={WIDE} onClick={() => setCalling(true)} disabled={!!busy}>
          {ACTION_LABEL.cancel}
        </Button>
      </div>
      {calling && <CancelOrder d={d} onChange={onChange} onClose={() => setCalling(false)} />}
    </>
  );
}

/** one side blocked the other, or an admin took the service or the post down, before any money moved: the order can only be called off */
function ClosedBeforePay({ d, onChange }: StepProps) {
  const [calling, setCalling] = useState(false);
  const o = d.order;
  return (
    <>
      <Head title="ออเดอร์นี้ไปต่อไม่ได้">{o.sourceRemoved ? `ทีม Edity นำ${o.serviceId ? "บริการ" : "ประกาศงาน"}ของออเดอร์นี้ออกก่อนจ่ายเงิน จึงจ่ายและเริ่มงานไม่ได้ ยกเลิกได้โดยไม่มีค่าใช้จ่าย` : o.blockId ? "คุณบล็อกอีกฝ่ายไว้ก่อนจ่ายเงิน เลิกบล็อกเพื่อทำต่อ หรือยกเลิกออเดอร์" : "แชตปิดก่อนจ่ายเงิน จึงจ่ายและเริ่มงานไม่ได้ ยกเลิกได้โดยไม่มีค่าใช้จ่าย"}</Head>
      <div className={ACTIONS}>
        <Button variant="line" className={WIDE} onClick={() => setCalling(true)}>
          {ACTION_LABEL.cancel}
        </Button>
      </div>
      {calling && <CancelOrder d={d} onChange={onChange} onClose={() => setCalling(false)} />}
    </>
  );
}

function CancelOrder({ d, onChange, onClose }: StepProps & { onClose: () => void }) {
  const { busy, err, act } = useOrderAction(d.order.id, onChange);
  return (
    <Confirm title="ยกเลิกออเดอร์นี้" yes={ACTION_LABEL.cancel} danger busy={!!busy} error={err} onClose={onClose} onYes={() => void act("cancel").then((r) => r && onClose())}>
      ยังไม่มีการชำระเงิน ยกเลิกแล้วเปิดกลับมาไม่ได้ ถ้าเปลี่ยนใจต้องสร้างออเดอร์ใหม่
    </Confirm>
  );
}

function WaitForPayment({ d, onChange }: StepProps) {
  const o = d.order;
  const { busy, err, act } = useOrderAction(o.id, onChange);
  const [calling, setCalling] = useState(false);
  const agree = !!o.termsText && !o.creatorAgreedAt;
  return (
    <>
      <Head title={agree ? "อ่านข้อตกลง แล้วกดตกลงไว้ก่อน" : "รอแบรนด์ชำระเงิน"}>ยังไม่ต้องเริ่มทำงาน เงินเข้า Safe Pay แล้วหน้านี้จะบอกให้เริ่ม</Head>
      {agree && <Terms text={o.termsText!} className="mt-4" />}
      <Problem className="mt-3">{err}</Problem>
      <div className={ACTIONS}>
        {agree && (
          <Button size="lg" className={WIDE} onClick={() => void act("accept_terms")} disabled={!!busy}>
            {busy ? "กำลังบันทึก…" : ACTION_LABEL.accept_terms}
          </Button>
        )}
        <Button variant="quiet" className={WIDE} onClick={() => setCalling(true)} disabled={!!busy}>
          ไม่รับงานนี้
        </Button>
      </div>
      {calling && <CancelOrder d={d} onChange={onChange} onClose={() => setCalling(false)} />}
    </>
  );
}

/* ---------------- making the clip ---------------- */

function MakeStep({ d, onChange }: StepProps) {
  const o = d.order;
  const { busy, err, act } = useOrderAction(o.id, onChange);
  // a creator who already owns the product does not have to wait for the parcel
  const [skip, setSkip] = useState(false);
  const revising = o.status === "revision_requested";

  if (o.termsText && !o.creatorAgreedAt)
    return (
      <>
        <Head title="ตกลงเงื่อนไขก่อนเริ่มงาน">แบรนด์ชำระเงินเข้า Safe Pay แล้ว อ่านข้อตกลงให้ครบก่อนกด</Head>
        <Terms text={o.termsText} className="mt-4" />
        <Problem className="mt-3">{err}</Problem>
        <Button size="lg" className={cn("mt-5", WIDE)} onClick={() => void act("accept_terms")} disabled={!!busy}>
          {busy ? "กำลังบันทึก…" : ACTION_LABEL.accept_terms}
        </Button>
      </>
    );
  if (o.sendsProduct && !o.productReceivedAt && !revising && !skip)
    return (
      <>
        <Head title={o.trackingNo ? "ได้ของแล้วกดยืนยัน" : "รอแบรนด์ส่งสินค้า"}>
          กำหนดส่งร่าง {o.days} วัน เริ่มนับตอนคุณกดว่าได้รับของ ระหว่างรอ วางสคริปต์ไว้ก่อนได้
        </Head>
        {o.trackingNo && (
          <p className="mt-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-2xl bg-n-100 px-4 py-3 text-base">
            <span>
              {o.carrier} <b className="tnum font-semibold">{o.trackingNo}</b>
            </span>
            <CopyButton text={o.trackingNo} label="คัดลอกเลขพัสดุ" />
          </p>
        )}
        <Problem className="mt-3">{err}</Problem>
        <div className={ACTIONS}>
          <Button size="lg" className={WIDE} variant={o.trackingNo ? "ink" : "line"} onClick={() => void act("confirm_received")} disabled={!!busy}>
            {busy ? "กำลังบันทึก…" : "ได้รับของแล้ว"}
          </Button>
          <Button variant="quiet" className={WIDE} onClick={() => setSkip(true)} disabled={!!busy}>
            มีของอยู่แล้ว ส่งร่างเลย
          </Button>
        </div>
      </>
    );
  return <DraftStep d={d} onChange={onChange} />;
}

/** every line has to be ticked before a draft can go: each one is a common reason for a redo */
function draftChecks(d: RoomData): string[] {
  const b = readBrief(d.brief?.details);
  return [
    b.bannedClaims.length ? `ไม่มีคำที่แบรนด์ห้าม: ${b.bannedClaims.join(", ")}` : "ไม่มีคำอ้างเกินจริง เช่น เห็นผลทันที หายขาด",
    b.mustShow ? `เห็นในคลิปแล้ว: ${b.mustShow}` : "เห็นสินค้าชัด ไม่หลุดโฟกัส",
    b.lengthSec ? `ความยาวประมาณ ${b.lengthSec} วินาที` : "ความยาวและจำนวนคลิปตรงกับที่ตกลง",
    ...(d.brief?.threeHooks ? ["มีช่วงเปิดคลิปครบ 3 แบบ"] : []),
    d.order.sparkAdsDays ? "เพลง ภาพ และคลิปที่ใช้ เอาไปยิงแอดได้" : "เพลง ภาพ และคลิปที่ใช้ มีสิทธิ์ใช้จริง",
  ];
}

function DraftStep({ d, onChange }: StepProps) {
  const o = d.order;
  const checks = draftChecks(d);
  const [done, setDone] = useState<string[]>([]);
  const [link, setLink] = useState("");
  const [note, setNote] = useState("");
  const { busy, err, act } = useOrderAction(o.id, onChange);
  const ready = checks.every((c) => done.includes(c));
  const revising = o.status === "revision_requested";
  const url = /^https:\/\/\S+\.\S+$/i.test(link.trim());
  const id = encodeURIComponent(o.id);

  return (
    <>
      <Head title={revising ? "แก้ร่าง แล้วส่งใหม่" : "ทำคลิป แล้วส่งให้แบรนด์ตรวจ"}>
        {revising ? (
          <span className="mt-2 block whitespace-pre-line rounded-2xl bg-n-100 px-4 py-3 text-ink">{o.events.at(-1)?.note}</span>
        ) : (
          <>{o.dueAt ? `ส่งร่างแรกภายในวันที่ ${thDate(o.dueAt)}` : `ส่งร่างแรกภายใน ${o.days} วัน`} ส่งให้ตรวจก่อน อย่าเพิ่งลงโพสต์จริง</>
        )}
      </Head>
      {revising && o.reviewToken && (
        <Link href={`/review/${o.reviewToken}`} className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-sm text-sky-deep hover:text-ink hover:underline">
          ดูจุดที่แบรนด์ปักไว้บนคลิป <ExternalLink size={14} aria-hidden />
        </Link>
      )}
      <p className="mt-4">
        <ButtonLink href={`/studio?order=${id}`} variant="line" className={cn("!px-4", WIDE)}>
          เปิดตัดคลิปสำหรับงานนี้ใน Edity
        </ButtonLink>
      </p>

      <fieldset className="mt-5">
        <legend className="text-base font-semibold">ก่อนส่ง เช็กให้ครบ</legend>
        <div className="mt-1.5 grid">
          {checks.map((c) => (
            <Tick key={c} label={c} on={done.includes(c)} onChange={(on) => setDone(on ? [...done, c] : done.filter((x) => x !== c))} />
          ))}
        </div>
      </fieldset>

      <div className={ACTIONS}>
        {ready ? (
          <ButtonLink size="lg" className={WIDE} href={`/hub/videos?order=${id}`}>
            เลือกคลิปส่งให้ตรวจ
          </ButtonLink>
        ) : (
          <Button size="lg" className={WIDE} disabled>
            เลือกคลิปส่งให้ตรวจ
          </Button>
        )}
        <span className="text-sm text-ink-2">{ready ? "แบรนด์จะปักความเห็นบนคลิปได้เลย" : "ติ๊กให้ครบก่อน ปุ่มส่งจะเปิด"}</span>
      </div>

      <details className="mt-3">
        <summary className="inline-flex min-h-11 cursor-pointer items-center gap-1 text-sm text-ink-2 hover:text-ink">ส่งเป็นลิงก์หรือแนบไฟล์แทน</summary>
        <form
          className="mt-1 grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void act("submit_draft", { link: link.trim(), note: note.trim() || undefined });
          }}
        >
          <Field label="ลิงก์ร่างคลิป" hint="เช่น Google Drive ที่เปิดดูได้ทุกคนที่มีลิงก์" error={link.trim() && !url ? "ลิงก์ต้องขึ้นต้นด้วย https://" : null}>
            <input value={link} onChange={(e) => setLink(e.target.value)} maxLength={400} inputMode="url" placeholder="https://" className={inputClass} />
          </Field>
          <AttachFile orderId={o.id} onUploaded={setLink} />
          <Field label="ข้อความถึงแบรนด์" optional>
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} className={inputClass} />
          </Field>
          <Problem>{err}</Problem>
          <div>
            <Button type="submit" variant="line" disabled={!!busy || !url || !ready}>
              {busy ? "กำลังส่ง…" : ACTION_LABEL.submit_draft}
            </Button>
          </div>
        </form>
      </details>
    </>
  );
}

function Tick({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2 text-base">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} className="mt-[3px] size-[18px] shrink-0 accent-[var(--ink)]" />
      <span className="min-w-0 break-words">{label}</span>
    </label>
  );
}

/** uploads a draft clip straight from the browser to the order's folder, then hands back its address */
function AttachFile({ orderId, onUploaded }: { orderId: string; onUploaded: (url: string) => void }) {
  const { data } = useApi<UploadStatus>("/v1/uploads/status");
  const input = useRef<HTMLInputElement>(null);
  const [pct, setPct] = useState<number | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  if (!data?.ready) return null;
  const mb = Math.round(data.maxBytes / 1024 / 1024);

  const send = async (f: File) => {
    setErr(null);
    setDone(null);
    if (f.size > data.maxBytes) return setErr(`ไฟล์ใหญ่เกิน ${mb} MB ส่งเป็นลิงก์แทนได้`);
    setPct(0);
    try {
      onUploaded(await uploadToBlob(`${data.prefix}/orders/${orderId}/${blobFileName(f.name, "draft")}`, f, { status: data, clientPayload: { orderId }, onProgress: setPct }));
      setDone(f.name);
    } catch {
      setErr("อัปโหลดไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองใหม่ หรือส่งเป็นลิงก์แทน");
    } finally {
      setPct(null);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <input
        ref={input}
        type="file"
        accept="video/*,image/*"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void send(f);
        }}
      />
      <Button variant="line" size="sm" onClick={() => input.current?.click()} disabled={pct !== null}>
        <Paperclip size={15} aria-hidden />
        {pct !== null ? `กำลังอัปโหลด ${pct}%` : "แนบไฟล์คลิป"}
      </Button>
      <span role="status" className="text-ink-2">
        {done ? `แนบ ${done} แล้ว` : pct === null && !err ? `วิดีโอหรือรูป ไม่เกิน ${mb} MB` : ""}
      </span>
      {err && (
        <span role="alert" className="text-bad">
          {err}
        </span>
      )}
    </div>
  );
}

/* ---------------- the brand's review ---------------- */

/** ready-made requests: polite, and specific enough to act on */
const QUICK: [string, string][] = [
  ["เปิดคลิปให้ไวขึ้น", "รบกวนปรับช่วง 3 วินาทีแรกให้เข้าเรื่องเร็วขึ้น"],
  ["เห็นสินค้าชัดขึ้น", "รบกวนเพิ่มช็อตที่เห็นสินค้าและฉลากชัด ๆ"],
  ["แก้คำพูดหรือซับ", "รบกวนแก้คำพูดหรือซับช่วงนี้ให้ตรงกับข้อมูลสินค้า"],
  ["เสียงเบาไป", "รบกวนเพิ่มเสียงพูดให้ดังกว่าเพลง"],
  ["กระชับขึ้น", "รบกวนตัดช่วงที่ซ้ำออกให้คลิปกระชับขึ้น"],
  ["ชวนซื้อชัดขึ้น", "รบกวนเพิ่มประโยคชวนกดตะกร้าหรือทักร้านตอนท้าย"],
];

function ReviewDraft({ d, onChange, auto }: StepProps & { auto: string | null }) {
  const o = d.order;
  const b = readBrief(d.brief?.details);
  const draft = o.deliveries.findLast((x) => x.kind === "draft");
  const left = Math.max(0, o.revisionsAllowed - o.revisionsUsed);
  const finishes = o.needsPost === false;
  const [done, setDone] = useState<string[]>([]);
  const [asking, setAsking] = useState<"approve" | "revise" | null>(null);
  const checks = [
    "ชื่อสินค้า ราคา และข้อมูลถูกต้อง",
    b.sellingPoints.length ? `พูดครบ: ${b.sellingPoints.join(", ")}` : "พูดถึงจุดขายที่อยากให้พูดครบ",
    b.bannedClaims.length ? `ไม่มีคำที่ห้าม: ${b.bannedClaims.join(", ")}` : "ไม่มีคำอ้างเกินจริง",
    b.mustShow ? `เห็นในคลิป: ${b.mustShow}` : "เห็นสินค้าชัด ภาพและเสียงฟังรู้เรื่อง",
    o.deliverables.length ? `ครบตามที่ตกลง: ${o.deliverables.join(", ")}` : "จำนวนคลิปครบตามที่ตกลง",
  ];
  return (
    <>
      <Head title="ดูร่าง แล้วอนุมัติหรือขอแก้">
        {finishes ? "งานนี้ไม่ต้องลงโพสต์ อนุมัติแล้วถือว่าจบงาน และเงินจะถูกปล่อยให้ครีเอเตอร์" : "อนุมัติแล้วครีเอเตอร์จะลงโพสต์จริง"}
        {auto && ` ถ้าไม่ตอบ ระบบจะอนุมัติให้เอง ${auto}`}
      </Head>
      {draft && (
        <p className="mt-4">
          <a href={draft.link} target={draft.link.startsWith("/") ? undefined : "_blank"} rel="noreferrer noopener" className={buttonClass("line", "md", WIDE)}>
            {o.reviewToken && draft.link.startsWith("/review/") ? "เปิดดูและปักความเห็นบนคลิป" : "เปิดดูร่าง"} <ExternalLink size={15} aria-hidden />
          </a>
        </p>
      )}
      <fieldset className="mt-4">
        <legend className="text-base font-semibold">
          เช็ก 5 ข้อนี้ระหว่างดู <span className="text-sm font-normal text-ink-2">ช่วยจำ ไม่บังคับ</span>
        </legend>
        <div className="mt-1 grid">
          {checks.map((c) => (
            <Tick key={c} label={c} on={done.includes(c)} onChange={(on) => setDone(on ? [...done, c] : done.filter((x) => x !== c))} />
          ))}
        </div>
      </fieldset>
      <div className={ACTIONS}>
        <Button size="lg" className={WIDE} onClick={() => setAsking("approve")}>
          {ACTION_LABEL.approve_draft}
        </Button>
        <Button variant="line" className={WIDE} onClick={() => setAsking("revise")} disabled={left === 0}>
          {ACTION_LABEL.request_revision}
        </Button>
        <span className="text-sm text-ink-2">{left > 0 ? `ขอแก้ได้อีก ${left} ครั้ง` : `ขอแก้ครบตามที่ตกลงแล้ว${chatTip(o, "ถ้าอยากเพิ่ม คุยกับครีเอเตอร์ในแชต")}`}</span>
      </div>
      {asking === "approve" && <Approve d={d} onChange={onChange} onClose={() => setAsking(null)} finishes={finishes} />}
      {asking === "revise" && <Revise d={d} onChange={onChange} onClose={() => setAsking(null)} left={left} />}
    </>
  );
}

function Approve({ d, onChange, onClose, finishes }: StepProps & { onClose: () => void; finishes: boolean }) {
  const { busy, err, act } = useOrderAction(d.order.id, onChange);
  return (
    <Confirm title="อนุมัติร่างนี้" yes={ACTION_LABEL.approve_draft} busy={!!busy} error={err} onClose={onClose} onYes={() => void act("approve_draft")}>
      {finishes ? "อนุมัติแล้วงานจบทันที เงินจะถูกปล่อยให้ครีเอเตอร์ และขอแก้เพิ่มไม่ได้" : "อนุมัติแล้วขอแก้เพิ่มไม่ได้ ครีเอเตอร์จะลงโพสต์จริงแล้วส่งลิงก์มาให้ยืนยัน"}
    </Confirm>
  );
}

function Revise({ d, onChange, onClose, left }: StepProps & { onClose: () => void; left: number }) {
  const [note, setNote] = useState("");
  const { busy, err, act } = useOrderAction(d.order.id, onChange);
  const add = (line: string) => setNote((n) => (n.includes(line) ? n : `${n.trim() ? `${n.trimEnd()}\n` : ""}${line}`).slice(0, 1000));
  return (
    <Modal
      title="ขอแก้ร่าง"
      sub={`ครั้งนี้นับเป็น 1 จากที่เหลือ ${left} ครั้ง รวมทุกจุดไว้ในครั้งเดียวจะคุ้มที่สุด`}
      onClose={onClose}
      busy={!!busy}
      footer={
        <>
          <Button variant="quiet" onClick={onClose} disabled={!!busy}>
            ยังก่อน
          </Button>
          <Button onClick={() => void act("request_revision", { note: note.trim() })} disabled={!!busy || note.trim().length < 5}>
            {busy ? "กำลังส่ง…" : "ส่งให้ครีเอเตอร์"}
          </Button>
        </>
      }
    >
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="ข้อความสำเร็จรูป">
        {QUICK.map(([label, line]) => (
          <button key={label} type="button" onClick={() => add(line)} className={chipClass(false)}>
            {label}
          </button>
        ))}
      </div>
      <Field label="อยากให้แก้อะไร" hint="บอกนาทีของคลิปด้วยจะแก้ตรงจุดกว่า เช่น 0:12 ราคาผิด" count={`${note.length}/1000`} className="mt-4">
        <textarea value={note} onChange={(e) => setNote(e.target.value.slice(0, 1000))} rows={5} className={areaClass} />
      </Field>
      <Problem className="mt-3">{err}</Problem>
    </Modal>
  );
}

/* ---------------- posting and finishing ---------------- */

/** things the brand paid for that have not arrived, in words; empty when nothing is missing */
const owed = ({ order: o }: RoomData) => [needsSpark(o) && !o.sparkCode && "รหัสโฆษณา", o.editableHandoff && !o.hasProject && "ไฟล์โปรเจกต์"].filter(Boolean).join("และ");

function PostStep({ d, onChange }: StepProps) {
  const [link, setLink] = useState("");
  const { busy, err, act } = useOrderAction(d.order.id, onChange);
  const ok = /^https:\/\/\S+\.\S+$/i.test(link.trim());
  return (
    <>
      <Head title="ร่างผ่านแล้ว ลงโพสต์จริงได้เลย">
        ลงตามร่างที่อนุมัติ แล้ววางลิงก์โพสต์ที่นี่{d.order.sparkAdsDays ? " ขั้นต่อไปคือส่งรหัสโฆษณาให้แบรนด์" : ""}
      </Head>
      <form
        className="mt-4 grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void act("submit_post", { link: link.trim() });
        }}
      >
        <Field label="ลิงก์โพสต์" error={link.trim() && !ok ? "ลิงก์ต้องขึ้นต้นด้วย https://" : null}>
          <input value={link} onChange={(e) => setLink(e.target.value)} maxLength={400} inputMode="url" placeholder="https://" className={inputClass} />
        </Field>
        <Problem>{err}</Problem>
        <div>
          <Button type="submit" size="lg" className={WIDE} disabled={!!busy || !ok}>
            {busy ? "กำลังส่ง…" : "ส่งลิงก์โพสต์"}
          </Button>
        </div>
      </form>
    </>
  );
}

function ConfirmPost({ d, onChange, auto }: StepProps & { auto: string | null }) {
  const o = d.order;
  const post = o.deliveries.findLast((x) => x.kind === "post");
  const [asking, setAsking] = useState(false);
  const { busy, err, act } = useOrderAction(o.id, onChange);
  const missing = owed(d);
  return (
    <>
      <Head title="เปิดดูโพสต์ แล้วยืนยัน">ยืนยันแล้ว Safe Pay จะปล่อยเงินให้ครีเอเตอร์{auto && ` ถ้าไม่ตอบ ระบบจะยืนยันให้เอง ${auto}`}</Head>
      {missing && <p className="mt-4 rounded-2xl bg-warn-tint px-4 py-3 text-sm text-warn">ครีเอเตอร์ยังไม่ได้ส่ง{missing}{chatTip(o, "ทักขอในแชตก่อนยืนยันได้")}</p>}
      <div className={ACTIONS}>
        <Button size="lg" className={WIDE} onClick={() => setAsking(true)}>โพสต์ถูกต้อง ปล่อยเงิน</Button>
        {post && (
          <a href={post.link} target="_blank" rel="noreferrer noopener" className={buttonClass("line", "md", WIDE)}>
            เปิดโพสต์ <ExternalLink size={15} aria-hidden />
          </a>
        )}
      </div>
      {asking && (
        <Confirm title="ยืนยันโพสต์และปล่อยเงิน" yes="ปล่อยเงิน" busy={!!busy} error={err} onClose={() => setAsking(false)} onYes={() => void act("confirm_post")}>
          ปล่อยเงินแล้วเรียกคืนไม่ได้ ถ้าโพสต์ยังไม่ตรงกับร่างที่อนุมัติ {o.chatClosed ? "" : "คุยในแชตหรือ"}แจ้งปัญหาก่อน
        </Confirm>
      )}
    </>
  );
}

function AfterBuyer({ d, onChange }: StepProps) {
  const o = d.order;
  const post = o.deliveries.findLast((x) => x.kind === "post");
  return (
    <>
      <Head title="งานเสร็จแล้ว">เอาคลิปไปใช้ต่อได้ตามที่ตกลงกัน</Head>
      <ul className="mt-3 divide-y divide-line-2 text-base">
        {post && (
          <After title="โพสต์จริง" sub="แชร์ลิงก์หรือฝังในหน้าร้านได้">
            <a href={post.link} target="_blank" rel="noreferrer noopener" className={buttonClass("line", "sm")}>
              เปิดโพสต์ <ExternalLink size={14} aria-hidden />
            </a>
          </After>
        )}
        {o.reviewToken && (
          <After title="ไฟล์คลิปฉบับจริง" sub={o.sparkAdsDays && !needsSpark(o) ? `ไม่มีลายน้ำ ${adRights(o.sparkAdsDays)}` : "ไม่มีลายน้ำ ดาวน์โหลดได้ในห้องตรวจ"}>
            <ButtonLink href={`/review/${o.reviewToken}`} variant="line" size="sm">
              เปิดห้องตรวจ
            </ButtonLink>
          </After>
        )}
        {needsSpark(o) && (
          <After title="ยิงแอดจากโพสต์ของครีเอเตอร์" sub={o.sparkCode ? `${adRights(o.sparkAdsDays)} วางรหัสนี้ใน TikTok Ads Manager` : `ครีเอเตอร์ยังไม่ได้ส่งรหัส${chatTip(o, "ทักขอในแชตได้")}`}>
            {o.sparkCode && <CopyButton text={o.sparkCode} label="คัดลอกรหัส" />}
          </After>
        )}
        {o.editableHandoff && (
          <After title="แก้คลิปเองใน Edity" sub={o.editableProject ? "เปลี่ยนข้อความ ราคา หรือช่วงเปิดคลิปได้" : `ครีเอเตอร์ยังไม่ได้แนบโปรเจกต์${chatTip(o, "ทักขอในแชตได้")}`}>
            {o.editableProject && <OpenProject raw={o.editableProject} />}
          </After>
        )}
        <After title="หลักฐานการชำระเงิน" sub={o.taxInvoiceNo ? `ใบกำกับภาษีเลขที่ ${o.taxInvoiceNo}` : "ยอดและรายการอยู่ในหน้านี้ พิมพ์หรือบันทึกเป็น PDF ได้"}>
          <Button variant="line" size="sm" onClick={() => window.print()}>
            พิมพ์หน้านี้
          </Button>
        </After>
      </ul>
      {o.review ? (
        <>
          <p className={cn("mt-3 rounded-2xl bg-n-100 px-4 py-3 text-base", o.review.removedAt && "text-ink-2")}>
            คุณให้ {o.review.rating.toFixed(1)} ดาว: “{o.review.text}”
          </p>
          {o.review.removedAt && <Removed what="review" className="mt-2" />}
        </>
      ) : (
        <ReviewForm d={d} onChange={onChange} />
      )}
    </>
  );
}

function After({ title, sub, children }: { title: string; sub: string; children?: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
      <span className="min-w-0 flex-1 basis-[220px]">
        <span className="block font-medium">{title}</span>
        <span className="block text-sm text-ink-2">{sub}</span>
      </span>
      {children}
    </li>
  );
}

function AfterCreator({ d }: { d: RoomData }) {
  const o = d.order;
  const owes = owed(d);
  return (
    <>
      <Head title={owes ? `เหลือส่ง${owes}ให้แบรนด์` : "งานเสร็จแล้ว"}>
        ยอดของคุณคือ {baht(d.creatorNet)} {owes && `แบรนด์จ่ายค่า${owes}ไปแล้ว ส่งได้ในหน้านี้`}
      </Head>
      <ButtonLink href="/hub/finance" variant={owes ? "line" : "ink"} className={cn("mt-5", WIDE)}>
        ดูรายรับและการโอน
      </ButtonLink>
      {o.review && (
        <p className="mt-4 rounded-2xl bg-n-100 px-4 py-3 text-base">
          แบรนด์ให้ {o.review.rating.toFixed(1)} ดาว: “{o.review.text}”
        </p>
      )}
    </>
  );
}

const SCORE_LABEL = { response: "ตอบไว", service: "บริการ", skill: "ฝีมือ", value: "คุ้มราคา" } as const;
type ScoreKey = keyof typeof SCORE_LABEL;

function ReviewForm({ d, onChange }: StepProps) {
  // no stars are filled in for the buyer: a score they did not choose is not a review
  const [scores, setScores] = useState<Partial<Record<ScoreKey, number>>>({});
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const keys = Object.keys(SCORE_LABEL) as ScoreKey[];
  const complete = keys.every((k) => scores[k]) && text.trim().length >= 5;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      onChange(await api<RoomData>(`/v1/market/orders/${d.order.id}/review`, { body: { scores, text: text.trim() } }));
    } catch (er) {
      setErr((er as Error).message);
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="mt-3 border-t border-line-2 pt-4">
      <h3 className="text-lg font-semibold">ให้คะแนน {d.order.creatorName}</h3>
      <div className="mt-1 grid gap-x-8 @md:grid-cols-2">
        {keys.map((k) => (
          <div key={k} className="flex items-center justify-between gap-2 text-base">
            <span>{SCORE_LABEL[k]}</span>
            <span className="flex" role="radiogroup" aria-label={SCORE_LABEL[k]}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" role="radio" aria-checked={scores[k] === n} aria-label={`${n} ดาว`} onClick={() => setScores({ ...scores, [k]: n })} className="grid h-11 w-10 place-items-center">
                  <Star size={22} className={cn(n <= (scores[k] ?? 0) ? "fill-star text-star" : "text-n-500")} aria-hidden />
                </button>
              ))}
            </span>
          </div>
        ))}
      </div>
      <Field label="เล่าสั้น ๆ ว่าทำงานด้วยแล้วเป็นยังไง" hint="แบรนด์อื่นจะเห็นในหน้าโปรไฟล์ของครีเอเตอร์" className="mt-3">
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={600} className={areaClass} />
      </Field>
      <Problem className="mt-3">{err}</Problem>
      <Button type="submit" className={cn("mt-4", WIDE)} disabled={busy || !complete}>
        {busy ? "กำลังส่ง…" : "ส่งรีวิว"}
      </Button>
    </form>
  );
}

/* ---------------- trouble ---------------- */

export function Dispute({ d, onChange, onClose }: StepProps & { onClose: () => void }) {
  const [note, setNote] = useState("");
  const { busy, err, act } = useOrderAction(d.order.id, onChange);
  return (
    <Modal
      title="แจ้งปัญหากับทีม Edity"
      sub={d.actingAsDemoCreator ? "งานนี้เป็นงานซ้อมกับครีเอเตอร์ตัวอย่าง จะไม่มีทีมงานมาตัดสิน" : `เงินจะพักไว้จนกว่าจะตัดสิน และระบบจะหยุดอนุมัติอัตโนมัติ${chatTip(d.order, "ถ้ายังไม่ได้คุยกัน ลองทักในแชตก่อนมักจบเร็วกว่า")}`}
      onClose={onClose}
      busy={!!busy}
      footer={
        <>
          <Button variant="quiet" onClick={onClose} disabled={!!busy}>
            ยังก่อน
          </Button>
          <Button variant="danger" onClick={() => void act("dispute", { note: note.trim() }).then((r) => r && onClose())} disabled={!!busy || note.trim().length < 10}>
            {busy ? "กำลังส่ง…" : ACTION_LABEL.dispute}
          </Button>
        </>
      }
    >
      <Field label="เกิดอะไรขึ้น" hint="บอกว่าอะไรไม่ตรงกับข้อตกลง และอยากให้จบแบบไหน" count={`${note.length}/1000`}>
        <textarea value={note} onChange={(e) => setNote(e.target.value.slice(0, 1000))} rows={5} className={areaClass} />
      </Field>
      <Problem className="mt-3">{err}</Problem>
    </Modal>
  );
}
