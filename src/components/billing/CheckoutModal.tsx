"use client";

/**
 * Paying with PromptPay without leaving the page: pick (when there is a choice), scan, attach the
 * slip. The server decides the price, checks the slip and gives what was bought; this window only
 * shows what it says. Mounted once in the root layout and opened with `useCheckout`.
 *
 * How it ends depends on the server (GET /v1/payments/catalog → mode):
 *   auto    the slip is checked with the bank and everything arrives at once
 *   manual  an admin checks the slip; the window can be closed and it arrives later
 *   test    a button that counts as paid, for trying the app; nothing is charged
 *   closed  nothing can be bought
 */
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { api, signInHref } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import { uploadDocument } from "@/lib/api/media";
import { useSession } from "@/lib/api/session";
import type { PaymentCatalog, PaymentKind, PaymentOrder } from "@/lib/api/types";
import { useCheckout, type CheckoutTarget } from "@/lib/billing/checkout-store";
import { cn } from "@/lib/util/format";
import { encodeQrMatrix } from "@/lib/util/qr";
import { Button, ButtonLink, press } from "@/components/ui/Button";
import { IconTile } from "@/components/ui/Card";
import { Duo } from "@/components/ui/Duo";
import { Star } from "@/components/ui/Star";
import { Modal, Problem } from "@/components/workspace/Modal";
import { Skeleton } from "@/components/ui/Skeleton";

const baht = (n: number) => `${n.toLocaleString("th-TH")} บาท`;
type Paid = { payment: PaymentOrder; credits: number; plan: string };

function qrPath(payload: string) {
  const m = encodeQrMatrix(payload);
  const d: string[] = [];
  m.forEach((row, y) => row.forEach((on, x) => on && d.push(`M${x + 4},${y + 4}h1v1h-1z`)));
  return { d: d.join(""), size: m.length + 8 };
}

/** a PromptPay QR, with the quiet border scanners need */
export function PromptPayQr({ payload, className }: { payload: string; className?: string }) {
  const q = useMemo(() => qrPath(payload), [payload]);
  return (
    <svg viewBox={`0 0 ${q.size} ${q.size}`} shapeRendering="crispEdges" role="img" aria-label="QR พร้อมเพย์" className={cn("block bg-white", className)}>
      <path d={q.d} fill="#000" />
    </svg>
  );
}

/** the QR as a picture, for paying from the same phone it is shown on */
async function saveQr(p: PaymentOrder) {
  const q = qrPath(p.qrPayload);
  const cell = Math.floor(720 / q.size);
  const side = cell * q.size;
  const c = Object.assign(document.createElement("canvas"), { width: side, height: side + 130 });
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = "#000";
  g.save();
  g.scale(cell, cell);
  g.fill(new Path2D(q.d));
  g.restore();
  g.textAlign = "center";
  g.font = "600 34px 'Noto Sans Thai', sans-serif";
  g.fillText(baht(p.amountThb), side / 2, side + 40);
  g.font = "26px 'Noto Sans Thai', sans-serif";
  g.fillText(p.accountName, side / 2, side + 84);
  const url = c.toDataURL("image/png");
  Object.assign(document.createElement("a"), { href: url, download: `edity-promptpay-${p.amountThb}.png` }).click();
}

export function CheckoutModal() {
  const target = useCheckout((s) => s.target);
  const close = useCheckout((s) => s.closeCheckout);
  return target ? <Checkout key={`${target.kind}:${target.itemId ?? ""}`} target={target} close={close} /> : null;
}

function Checkout({ target, close }: { target: CheckoutTarget; close: () => void }) {
  const user = useSession((s) => s.user);
  const ready = useSession((s) => s.ready);
  const catalog = useApi<PaymentCatalog>("/v1/payments/catalog");
  const [payment, setPayment] = useState<PaymentOrder | null>(null);
  const [busy, setBusy] = useState<"open" | "slip" | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const done = useRef(false);
  const choosing = target.kind === "credits" && !target.itemId;

  const take = (r: Paid) => {
    setPayment(r.payment);
    if (r.payment.status !== "paid" || done.current) return;
    done.current = true;
    // the balance and plan everywhere on the page, then whatever was waiting for the money
    void useSession
      .getState()
      .hydrate()
      .then(() => target.onSuccess?.());
  };

  const start = async (kind: PaymentKind, itemId = "") => {
    setBusy("open");
    setErr(null);
    try {
      setPayment((await api<{ payment: PaymentOrder }>("/v1/payments/checkout", { body: { kind, itemId } })).payment);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  // something specific to pay for: its QR right away, once it is known that this server takes money
  const mode = catalog.data?.mode;
  const started = useRef(false);
  useEffect(() => {
    if (started.current || choosing || !user || !mode || mode === "closed") return;
    started.current = true;
    void start(target.kind, target.itemId);
  });

  // an admin is checking the slip: ask now and then while the window stays open
  const waiting = payment?.status === "review" ? payment.id : null;
  const latest = useRef(take);
  useEffect(() => {
    latest.current = take;
  });
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => void api<Paid>(`/v1/payments/${waiting}`).then((r) => latest.current(r), () => undefined), 8000);
    return () => clearInterval(t);
  }, [waiting]);

  const send = async (path: string, body: object) => {
    setBusy("slip");
    setErr(null);
    try {
      take(await api<Paid>(`/v1/payments/${payment!.id}/${path}`, { body }));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const sendSlip = async (file: File | undefined) => {
    if (!file || !user) return;
    setBusy("slip");
    setErr(null);
    try {
      const slipUrl = await uploadDocument(file, user.id);
      await send("slip", { slipUrl });
    } catch (e) {
      setErr((e as Error).message);
      setBusy(null);
    }
  };

  const heading = target.heading ?? (target.kind === "credits" ? "เติมเครดิต" : "ชำระเงิน");
  if (payment?.status === "paid")
    return (
      <Modal title="รับเงินแล้ว" onClose={close}>
        <div className="flex flex-col items-center gap-3 pt-1 text-center">
          <Star size={112} />
          <p className="max-w-[40ch]">
            {payment.label} {baht(payment.amountThb)}
            {payment.creditsGrant > 0 && ` ได้ ${payment.creditsGrant.toLocaleString("th-TH")} เครดิต ตอนนี้มี ${user?.credits.toLocaleString("th-TH") ?? ""} เครดิต`}
          </p>
        </div>
        <Button className="mt-5 w-full" onClick={close}>
          ทำงานต่อ
        </Button>
      </Modal>
    );
  if (payment?.status === "review")
    return (
      <Modal title="ได้รับสลิปแล้ว รอทีมงานตรวจ" onClose={close}>
        <div className="flex items-start gap-3.5">
          <IconTile name="clock" />
          <p className="min-w-0">
            {payment.label} {baht(payment.amountThb)} ปิดหน้าต่างนี้ได้เลย ตรวจแล้วระบบเพิ่มให้เอง ดูสถานะได้ที่หน้า
            <Link href="/account#credits" onClick={close} className="mx-1 font-medium text-sky-deep hover:text-ink hover:underline">
              บัญชี
            </Link>
          </p>
        </div>
        <Button className="mt-5 w-full" onClick={close}>
          ปิด
        </Button>
      </Modal>
    );

  return (
    <Modal title={heading} sub={target.sub} onClose={close} busy={busy === "slip"}>
      {ready && !user ? (
        <ButtonLink className="w-full" href={signInHref(typeof window === "undefined" ? "/" : window.location.pathname + window.location.search)}>เข้าสู่ระบบก่อนชำระเงิน</ButtonLink>
      ) : catalog.error ? (
        <Problem>{catalog.error}</Problem>
      ) : !catalog.data ? (
        choosing ? (
          <div className="grid grid-cols-2 gap-2.5" aria-busy="true" aria-label="กำลังเปิดรายการ">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-23 rounded-2xl" />
            ))}
            <Skeleton className="col-span-2 h-28 rounded-2xl" />
          </div>
        ) : (
          <PaySkeleton />
        )
      ) : mode === "closed" ? (
        <p>ตอนนี้ Edity ยังไม่เปิดรับชำระเงิน เปิดเมื่อไรปุ่มนี้จะใช้ได้ทันที งานที่ทำค้างไว้ยังอยู่ครบ</p>
      ) : (
        <>
          {choosing && <Choices catalog={catalog.data} picked={payment} disabled={busy !== null} onPick={(k, i) => void start(k, i)} plan={user?.plan} />}
          {busy === "open" && !payment && (
            <PaySkeleton />
          )}
          {payment && <Pay payment={payment} busy={busy} onSlip={(f) => void sendSlip(f)} onTest={() => void send("test", {})} taxInvoice={catalog.data.taxInvoice} />}
        </>
      )}
      {err && <Problem className="mt-4">{err}</Problem>}
    </Modal>
  );
}

function Choices({ catalog, picked, disabled, onPick, plan }: { catalog: PaymentCatalog; picked: PaymentOrder | null; disabled: boolean; onPick: (kind: PaymentKind, itemId: string) => void; plan?: string }) {
  const pro = catalog.proPlan;
  const card = (on: boolean) =>
    cn(
      `relative flex min-h-12 flex-col rounded-2xl border-[1.5px] bg-white p-4 text-left disabled:opacity-60 ${press}`,
      on ? "border-ink" : "border-line shadow-note hover:border-n-300",
    );
  const tick = (
    <span className="absolute bottom-4 right-3.5 grid size-5.5 place-items-center rounded-full bg-ink text-white" aria-hidden>
      <Check size={13} strokeWidth={3} />
    </span>
  );
  return (
    <div className="grid grid-cols-2 gap-2.5 not-last:mb-5" role="group" aria-label="เลือกจำนวนเครดิต">
      {catalog.creditPacks.map((p) => {
        const on = picked?.kind === "credits" && picked.itemId === p.id;
        return (
          <button key={p.id} type="button" disabled={disabled} aria-pressed={on} onClick={() => onPick("credits", p.id)} className={card(on)}>
            <span className="tnum whitespace-nowrap text-lg font-semibold">{p.credits.toLocaleString("th-TH")} เครดิต</span>
            <span className="tnum text-n-700">{baht(p.priceThb)}</span>
            {p.bonus > 0 && <span className="tnum mt-1 text-sm text-good">รวมแถม {p.bonus}</span>}
            {on && tick}
          </button>
        );
      })}
      {plan !== "pro" && (
        <button type="button" disabled={disabled} aria-pressed={picked?.kind === "pro_plan"} onClick={() => onPick("pro_plan", "")} className={cn(card(picked?.kind === "pro_plan"), "col-span-2")}>
          <span className="flex flex-wrap items-baseline gap-x-2.5">
            <span className="text-lg font-semibold">Edity Pro 30 วัน</span>
            <span className="tnum text-n-700">{baht(pro.priceThb)}</span>
          </span>
          <span className="mt-0.5 text-sm text-ink-2">ได้ {pro.monthlyCredits} เครดิต คลังวิดีโอใหญ่ขึ้น และค่าบริการรับงานเหลือครึ่งเดียว</span>
          {picked?.kind === "pro_plan" && <span className="absolute inset-x-0 top-0 h-13.5">{tick}</span>}
        </button>
      )}
    </div>
  );
}

/** where the QR and the steps will stand */
function PaySkeleton() {
  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-[216px_minmax(0,1fr)]" aria-busy="true" aria-label="กำลังสร้าง QR">
      <Skeleton className="mx-auto aspect-square w-full max-w-[216px] rounded-2xl" />
      <Skeleton className="h-40 rounded-2xl" />
    </div>
  );
}

function Pay({ payment: p, busy, onSlip, onTest, taxInvoice }: { payment: PaymentOrder; busy: string | null; onSlip: (f: File | undefined) => void; onTest: () => void; taxInvoice: boolean }) {
  const file = useRef<HTMLInputElement>(null);
  if (p.mode === "test")
    return (
      <div className="rounded-2xl bg-warn-tint p-4.5">
        <p className="font-semibold">โหมดทดสอบ ไม่มีการเก็บเงินจริง</p>
        <p className="mt-0.5 text-n-700">
          {p.label} {baht(p.amountThb)}
        </p>
        <Button className="mt-4 w-full" onClick={onTest} busy={busy === "slip"}>
          ทดลองว่าจ่ายแล้ว
        </Button>
      </div>
    );
  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-[216px_minmax(0,1fr)] sm:items-start short:grid-cols-[184px_minmax(0,1fr)] short:items-start">
      <div className="mx-auto w-full max-w-[216px]">
        <div className="overflow-hidden rounded-2xl p-2 shadow-[inset_0_0_0_1px_var(--line)]">
          <PromptPayQr payload={p.qrPayload} className="w-full" />
        </div>
        <Button variant="line" size="sm" onClick={() => void saveQr(p)} className="mt-2.5 w-full">
          <Duo name="download" size={18} /> บันทึกรูป QR
        </Button>
      </div>
      <div className="min-w-0">
        <p className="text-sm text-ink-2">{p.label}</p>
        <p className="tnum text-3xl font-semibold">{baht(p.amountThb)}</p>
        <ol className="mt-2 divide-y divide-line-2 text-sm">
          {[
            "สแกน QR ด้วยแอปธนาคาร ยอดเงินขึ้นให้เอง",
            <>
              เช็กชื่อผู้รับให้ตรงกับ <span className="font-semibold">{p.accountName}</span>
            </>,
            "กลับมาแนบสลิปที่นี่",
          ].map((x, i) => (
            <li key={i} className="flex gap-3 py-2.5">
              <span className="tnum w-3 shrink-0 font-semibold">{i + 1}</span>
              <span className="min-w-0">{x}</span>
            </li>
          ))}
        </ol>
        <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => (onSlip(e.target.files?.[0]), (e.target.value = ""))} />
        <Button className="mt-2.5 w-full" onClick={() => file.current?.click()} busy={busy === "slip"} disabled={busy !== null}>
          <Duo name="upload" size={20} invert /> แนบสลิป
        </Button>
        {p.status === "rejected" && p.note && <Problem className="mt-3">สลิปก่อนหน้านี้ใช้ไม่ได้: {p.note}</Problem>}
        <p className="mt-3 text-sm text-ink-2">
          {p.mode === "auto" ? "ตรวจกับธนาคารอัตโนมัติ ได้รับทันทีที่สลิปถูกต้อง" : "ทีมงานตรวจสลิปก่อน แล้วระบบเพิ่มให้เอง"} จ่ายครั้งเดียว ไม่ตัดเงินอัตโนมัติ
          {taxInvoice && " ขอใบกำกับภาษีได้หลังชำระเงิน"}
        </p>
      </div>
    </div>
  );
}
