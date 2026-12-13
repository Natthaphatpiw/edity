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
import { Check, Clock3, Download, Loader2, Upload } from "lucide-react";
import { api, signInHref } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import { uploadDocument } from "@/lib/api/media";
import { useSession } from "@/lib/api/session";
import type { PaymentCatalog, PaymentKind, PaymentOrder } from "@/lib/api/types";
import { useCheckout, type CheckoutTarget } from "@/lib/billing/checkout-store";
import { cn } from "@/lib/util/format";
import { encodeQrMatrix } from "@/lib/util/qr";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Modal, Problem } from "@/components/workspace/Modal";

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
  g.font = "600 34px 'IBM Plex Sans Thai', sans-serif";
  g.fillText(baht(p.amountThb), side / 2, side + 40);
  g.font = "26px 'IBM Plex Sans Thai', sans-serif";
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
        <p className="flex items-start gap-2.5 text-[15px]">
          <Check size={20} className="mt-0.5 shrink-0 text-good" />
          <span>
            {payment.label} {baht(payment.amountThb)}
            {payment.creditsGrant > 0 && ` ได้ ${payment.creditsGrant.toLocaleString("th-TH")} เครดิต ตอนนี้มี ${user?.credits.toLocaleString("th-TH") ?? ""} เครดิต`}
          </span>
        </p>
        <Button className="mt-5 w-full" onClick={close}>
          ทำงานต่อ
        </Button>
      </Modal>
    );
  if (payment?.status === "review")
    return (
      <Modal title="ได้รับสลิปแล้ว รอทีมงานตรวจ" onClose={close}>
        <p className="flex items-start gap-2.5 text-[15px] leading-relaxed">
          <Clock3 size={20} className="mt-0.5 shrink-0 text-warn" />
          <span>
            {payment.label} {baht(payment.amountThb)} ปิดหน้าต่างนี้ได้เลย ตรวจแล้วระบบเพิ่มให้เอง ดูสถานะได้ที่หน้า
            <Link href="/account#credits" onClick={close} className="mx-1 font-medium underline underline-offset-4">
              บัญชี
            </Link>
          </span>
        </p>
        <Button className="mt-5 w-full" onClick={close}>
          ปิด
        </Button>
      </Modal>
    );

  return (
    <Modal title={heading} sub={target.sub} onClose={close} busy={busy === "slip"}>
      {ready && !user ? (
        <ButtonLink href={signInHref(typeof window === "undefined" ? "/" : window.location.pathname + window.location.search)}>เข้าสู่ระบบก่อนชำระเงิน</ButtonLink>
      ) : catalog.error ? (
        <Problem>{catalog.error}</Problem>
      ) : !catalog.data ? (
        <p className="py-8 text-center text-[14px] text-ink-2" role="status">
          กำลังเปิดรายการ…
        </p>
      ) : mode === "closed" ? (
        <p className="text-[15px] leading-relaxed">ตอนนี้ Edity ยังไม่เปิดรับชำระเงิน เปิดเมื่อไรปุ่มนี้จะใช้ได้ทันที งานที่ทำค้างไว้ยังอยู่ครบ</p>
      ) : (
        <>
          {choosing && <Choices catalog={catalog.data} picked={payment} disabled={busy !== null} onPick={(k, i) => void start(k, i)} plan={user?.plan} />}
          {busy === "open" && !payment && (
            <p className="flex items-center justify-center gap-2 py-8 text-[14px] text-ink-2" role="status">
              <Loader2 size={16} className="animate-spin" /> กำลังสร้าง QR…
            </p>
          )}
          {payment && <Pay payment={payment} busy={busy} onSlip={(f) => void sendSlip(f)} onTest={() => void send("test", {})} taxInvoice={catalog.data.taxInvoice} />}
        </>
      )}
      {err && <Problem className="mt-4">{err}</Problem>}
    </Modal>
  );
}

function Choices({ catalog, picked, disabled, onPick, plan }: { catalog: PaymentCatalog; picked: PaymentOrder | null; disabled: boolean; onPick: (kind: PaymentKind, itemId: string) => void; plan?: string }) {
  const row = (on: boolean) =>
    cn("flex w-full items-center gap-3 rounded-[12px] border px-3.5 py-2.5 text-left transition-colors disabled:opacity-60", on ? "border-ink ring-1 ring-ink" : "border-line hover:border-n-400");
  const pro = catalog.proPlan;
  return (
    <div className="mb-5 grid gap-2" role="group" aria-label="เลือกจำนวนเครดิต">
      {catalog.creditPacks.map((p) => (
        <button key={p.id} type="button" disabled={disabled} aria-pressed={picked?.kind === "credits" && picked.itemId === p.id} onClick={() => onPick("credits", p.id)} className={row(picked?.kind === "credits" && picked.itemId === p.id)}>
          <span className="tnum min-w-0 flex-1 text-[15px] font-semibold">{p.credits.toLocaleString("th-TH")} เครดิต</span>
          {p.bonus > 0 && <span className="tnum text-[13px] text-good">รวมแถม {p.bonus}</span>}
          <span className="tnum text-[15px]">{baht(p.priceThb)}</span>
        </button>
      ))}
      {plan !== "pro" && (
        <button type="button" disabled={disabled} aria-pressed={picked?.kind === "pro_plan"} onClick={() => onPick("pro_plan", "")} className={row(picked?.kind === "pro_plan")}>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold">Edity Pro 30 วัน</span>
            <span className="block text-[13px] text-ink-2">ได้ {pro.monthlyCredits} เครดิต คลังวิดีโอใหญ่ขึ้น และค่าบริการรับงานเหลือครึ่งเดียว</span>
          </span>
          <span className="tnum text-[15px]">{baht(pro.priceThb)}</span>
        </button>
      )}
    </div>
  );
}

function Pay({ payment: p, busy, onSlip, onTest, taxInvoice }: { payment: PaymentOrder; busy: string | null; onSlip: (f: File | undefined) => void; onTest: () => void; taxInvoice: boolean }) {
  const file = useRef<HTMLInputElement>(null);
  if (p.mode === "test")
    return (
      <div className="rounded-[14px] bg-warn-tint px-4 py-4">
        <p className="text-[15px] font-semibold">โหมดทดสอบ ไม่มีการเก็บเงินจริง</p>
        <p className="mt-1 text-[14px] text-ink-2">
          {p.label} {baht(p.amountThb)}
        </p>
        <Button className="mt-3" onClick={onTest} disabled={busy !== null}>
          {busy === "slip" ? "กำลังบันทึก…" : "ทดลองว่าจ่ายแล้ว"}
        </Button>
      </div>
    );
  return (
    <div className="grid gap-5 sm:grid-cols-[216px_minmax(0,1fr)] sm:items-start">
      <div className="mx-auto w-full max-w-[216px]">
        <div className="rounded-[14px] border border-line p-2">
          <PromptPayQr payload={p.qrPayload} className="w-full" />
        </div>
        <button type="button" onClick={() => void saveQr(p)} className="mx-auto mt-1 flex min-h-10 items-center gap-1.5 text-[13.5px] font-medium text-ink-2 hover:text-ink">
          <Download size={15} /> บันทึกรูป QR
        </button>
      </div>
      <div className="min-w-0">
        <p className="text-[14px] text-ink-2">{p.label}</p>
        <p className="tnum text-[1.6rem] font-bold leading-tight">{baht(p.amountThb)}</p>
        <ol className="mt-3 grid list-decimal gap-1.5 pl-5 text-[14.5px] leading-relaxed">
          <li>สแกน QR ด้วยแอปธนาคาร ยอดเงินขึ้นให้เอง</li>
          <li>
            เช็กชื่อผู้รับให้ตรงกับ <span className="font-semibold">{p.accountName}</span>
          </li>
          <li>กลับมาแนบสลิปที่นี่</li>
        </ol>
        <input ref={file} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => (onSlip(e.target.files?.[0]), (e.target.value = ""))} />
        <Button className="mt-4 w-full" onClick={() => file.current?.click()} disabled={busy !== null}>
          {busy === "slip" ? <Loader2 size={17} className="animate-spin" /> : <Upload size={17} />}
          {busy === "slip" ? "กำลังตรวจสลิป…" : "แนบสลิป"}
        </Button>
        {p.status === "rejected" && p.note && <Problem className="mt-3">สลิปก่อนหน้านี้ใช้ไม่ได้: {p.note}</Problem>}
        <p className="mt-3 text-[13px] leading-relaxed text-ink-2">
          {p.mode === "auto" ? "ตรวจกับธนาคารอัตโนมัติ ได้รับทันทีที่สลิปถูกต้อง" : "ทีมงานตรวจสลิปก่อน แล้วระบบเพิ่มให้เอง"} จ่ายครั้งเดียว ไม่ตัดเงินอัตโนมัติ
          {taxInvoice && " ขอใบกำกับภาษีได้หลังชำระเงิน"}
        </p>
      </div>
    </div>
  );
}
