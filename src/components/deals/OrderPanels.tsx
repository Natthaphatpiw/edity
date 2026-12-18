"use client";

/** The quiet sections of an order: contract, parcel, ad code, project file. */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { usePages } from "@/lib/api/pages";
import type { CreatorVideo } from "@/lib/api/types";
import type { Project } from "@/lib/editor/types";
import { ACTION_LABEL } from "@/lib/market/labels";
import { cn, thDate } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { LoadMore } from "@/components/ui/LoadMore";
import { Mark } from "@/components/ui/Marks";
import { Options } from "@/components/ui/Pick";
import { Empty, Field, inputClass } from "@/components/workspace/form";
import { Confirm, Modal, Problem, Progress } from "@/components/workspace/Modal";
import { editorProject, openHandedProject, packProject, projectOfClip } from "./project-handoff";
import { adRights, chatTip, needsSpark, useOrderAction, type RoomData } from "./shared";
import { Skeleton } from "@/components/ui/Skeleton";
import { CopyButton } from "@/components/ui/CopyButton";

interface PanelProps {
  d: RoomData;
  isBuyer: boolean;
  canCreator: boolean;
  onChange: (d: RoomData) => void;
}

export function Panel({ id, title, aside, children }: { id: string; title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="@container scroll-mt-28 py-5 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id={`${id}-h`} className="text-lg font-semibold">
          {title}
        </h2>
        {aside && <p className="text-sm text-ink-2">{aside}</p>}
      </div>
      <div className="mt-1.5 text-base">{children}</div>
    </section>
  );
}

/* ---------------- the contract ---------------- */

/** the five lines both sides accept, exactly as the server stores them */
export function Terms({ text, className }: { text: string; className?: string }) {
  return <p className={cn("whitespace-pre-line break-words rounded-2xl bg-n-100 px-4 py-3.5 text-sm leading-[1.75] [.card-sky_&]:bg-white", className)}>{text}</p>;
}

export function TermsPanel({ d }: { d: RoomData }) {
  const o = d.order;
  if (!o.termsText) return null;
  const who = (name: string, at: string | undefined) => (
    <li className="flex items-center gap-2">
      <Mark kind={at ? "tick" : "wait"} className={cn("size-4", at && "text-good")} />
      <span>
        {name} <span className="text-ink-2">{at ? `ตกลงเมื่อ ${thDate(at, true)}` : "ยังไม่ได้กดตกลง"}</span>
      </span>
    </li>
  );
  return (
    <Panel id="terms" title="ข้อตกลงของงานนี้">
      <Terms text={o.termsText} />
      <ul className="mt-3 space-y-1 text-sm">
        {who(`แบรนด์ (${o.buyerName})`, o.buyerAgreedAt)}
        {who(`ครีเอเตอร์ (${o.creatorName})`, o.creatorAgreedAt)}
      </ul>
    </Panel>
  );
}

/* ---------------- parcel ---------------- */

const CARRIERS = ["ไปรษณีย์ไทย", "Flash Express", "J&T Express", "KEX Express", "SPX Express", "DHL eCommerce", "NIM Express"];

export function TrackingForm({ d, onChange, onDone }: { d: RoomData; onChange: (d: RoomData) => void; onDone?: () => void }) {
  const o = d.order;
  const [carrier, setCarrier] = useState(o.carrier ?? "");
  const [no, setNo] = useState(o.trackingNo ?? "");
  const { busy, err, act } = useOrderAction(o.id, onChange);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (await act("set_tracking", { trackingNo: no.trim(), carrier: carrier.trim() })) onDone?.();
  };
  return (
    <form onSubmit={save} className="grid grid-cols-1 gap-3">
      <div className="grid grid-cols-1 gap-3 @md:grid-cols-2">
        <Field label="ขนส่ง" optional>
          <input value={carrier} onChange={(e) => setCarrier(e.target.value)} list="carriers" maxLength={40} placeholder="เช่น ไปรษณีย์ไทย" className={inputClass} />
          <datalist id="carriers">
            {CARRIERS.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field>
        <Field label="เลขพัสดุ">
          <input value={no} onChange={(e) => setNo(e.target.value)} maxLength={60} autoCapitalize="characters" spellCheck={false} className={cn(inputClass, "tnum")} />
        </Field>
      </div>
      <Problem>{err}</Problem>
      <div>
        <Button type="submit" className="w-full @md:w-auto" busy={!!busy} disabled={!no.trim()}>
          {ACTION_LABEL.set_tracking}
        </Button>
      </div>
    </form>
  );
}

/** shown while the parcel is not the next step: where it is, or a way to add one that was not planned */
export function ParcelPanel({ d, isBuyer, onChange }: PanelProps) {
  const o = d.order;
  const [editing, setEditing] = useState(false);
  const working = ["in_progress", "revision_requested"].includes(o.status);
  if (!o.sendsProduct && !o.trackingNo && !(isBuyer && working)) return null;
  return (
    <Panel id="parcel" title="สินค้าที่ส่งให้ครีเอเตอร์">
      {o.trackingNo ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <p>
            {o.carrier && <>{o.carrier} </>}
            <b className="tnum font-semibold">{o.trackingNo}</b>
          </p>
          <CopyButton text={o.trackingNo} label="คัดลอกเลขพัสดุ" />
        </div>
      ) : (
        <p className="text-ink-2">{o.sendsProduct ? "แบรนด์ยังไม่ได้ใส่เลขพัสดุ" : "งานนี้ไม่ได้ตกลงว่าจะส่งสินค้า ถ้าส่งไปด้วย ใส่เลขพัสดุไว้ให้ครีเอเตอร์ตามของได้"}</p>
      )}
      {(o.trackingNo || o.sendsProduct) && (
        <p className="mt-1 text-sm text-ink-2">
          {o.productReceivedAt ? `ครีเอเตอร์ได้รับของแล้วเมื่อ ${thDate(o.productReceivedAt, true)}` : `กำหนดส่งร่าง ${o.days} วัน เริ่มนับตอนครีเอเตอร์กดว่าได้รับของ`}
        </p>
      )}
      {isBuyer && working && !o.productReceivedAt && (
        <Button variant="line" size="sm" className="mt-3" onClick={() => setEditing(true)}>
          {o.trackingNo ? "แก้เลขพัสดุ" : "ใส่เลขพัสดุ"}
        </Button>
      )}
      {editing && (
        <Modal title="เลขพัสดุ" sub="ครีเอเตอร์จะเห็นทันทีในหน้านี้ และกดยืนยันเมื่อของถึง" onClose={() => setEditing(false)}>
          <TrackingForm d={d} onChange={onChange} onDone={() => setEditing(false)} />
        </Modal>
      )}
    </Panel>
  );
}

/* ---------------- TikTok ad code ---------------- */

export function SparkForm({d, onChange, second }: {d: RoomData; onChange: (d: RoomData) => void; /** the same form leads the next step above it */ second?: boolean }) {
  const o = d.order;
  const [code, setCode] = useState(o.sparkCode ?? "");
  const { busy, err, act } = useOrderAction(o.id, onChange);
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    void act("submit_spark_code", { sparkCode: code.trim() });
  };
  return (
    <form onSubmit={save} className="grid grid-cols-1 gap-3">
      <ol className="list-decimal space-y-1 pl-5 text-sm">
        <li>เปิดคลิปที่โพสต์แล้วในแอป TikTok แล้วแตะจุดสามจุด</li>
        <li>เลือก “การตั้งค่าโฆษณา” (Ad settings) แล้วเปิด “อนุญาตให้ใช้เป็นโฆษณา” (Ad authorization)</li>
        <li>กด “สร้างรหัส” (Generate) เลือกเวลาที่ใกล้ {o.sparkAdsDays} วันตามที่ตกลงที่สุด</li>
        <li>คัดลอกรหัสมาวางที่นี่</li>
      </ol>
      <Field label="รหัสโฆษณาจาก TikTok">
        <input value={code} onChange={(e) => setCode(e.target.value)} maxLength={160} autoComplete="off" spellCheck={false} className={cn(inputClass, "font-mono text-sm")} />
      </Field>
      <Problem>{err}</Problem>
      <div>
        <Button type="submit" variant={o.sparkCode || second ? "line" : "ink"} className="w-full @md:w-auto" busy={!!busy} disabled={!code.trim() || code.trim() === o.sparkCode}>
          {o.sparkCode ? "เปลี่ยนรหัส" : ACTION_LABEL.submit_spark_code}
        </Button>
      </div>
    </form>
  );
}

export function SparkPanel({ d, isBuyer, canCreator, onChange }: PanelProps) {
  const o = d.order;
  if (!needsSpark(o)) return null;
  const open = ["draft_approved", "posted", "completed"].includes(o.status);
  return (
    <Panel id="spark" title="รหัสยิงแอดใน TikTok (Spark Ads)" aside={adRights(o.sparkAdsDays)}>
      {o.sparkCode ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <code className="min-w-0 flex-1 basis-[220px] break-all rounded-2xl bg-n-100 px-4 py-3 font-mono text-sm">{o.sparkCode}</code>
            <CopyButton text={o.sparkCode} label="คัดลอกรหัส" />
          </div>
          {isBuyer && (
            <details className="mt-3 text-sm">
              <summary className="inline-flex min-h-11 cursor-pointer items-center gap-1 text-sky-deep">วิธีนำรหัสไปยิงแอด</summary>
              <ol className="mt-1 list-decimal space-y-1 pl-5">
                <li>เปิด TikTok Ads Manager แล้วไปที่ Tools แล้วเลือก Creative library</li>
                <li>เปิดแท็บ Spark Ads posts แล้วกด Apply for authorization</li>
                <li>วางรหัสนี้ กดค้นหา แล้วยืนยันว่าเป็นคลิปที่ถูกต้อง</li>
                <li>ตอนสร้างโฆษณา เปิด Spark Ads แล้วเลือกคลิปนี้</li>
              </ol>
              <p className="mt-2 text-sm text-ink-2">ชื่อเมนูอาจต่างไปเล็กน้อยตามรุ่นของ TikTok</p>
            </details>
          )}
        </>
      ) : !open ? (
        <p className="text-ink-2">{canCreator && !isBuyer ? "ส่งรหัสได้หลังแบรนด์อนุมัติร่างและคุณลงโพสต์แล้ว" : "ครีเอเตอร์จะส่งรหัสให้หลังลงโพสต์จริง แล้วคุณยิงแอดจากโพสต์ของครีเอเตอร์ได้เลย"}</p>
      ) : !canCreator ? (
        <p className="text-ink-2">รอครีเอเตอร์ส่งรหัส{chatTip(o, "ถ้าจำเป็นต้องใช้ด่วน ทักในแชตของออเดอร์นี้ได้")}</p>
      ) : null}
      {canCreator && open && (o.sparkCode ? (
        <details className="mt-3 text-sm">
          <summary className="inline-flex min-h-11 cursor-pointer items-center gap-1 text-ink-2 hover:text-ink">ส่งรหัสใหม่</summary>
          <div className="mt-2">
            <SparkForm key={o.sparkCode} d={d} onChange={onChange} />
          </div>
        </details>
      ) : (
        <SparkForm d={d} onChange={onChange} second={o.status !== "completed"} />
      ))}
    </Panel>
  );
}

/* ---------------- the Edity project ---------------- */

export function ProjectPanel({ d, isBuyer, canCreator, onChange }: PanelProps) {
  const o = d.order;
  const [sending, setSending] = useState(false);
  if (!o.editableHandoff && !o.hasProject) return null;
  const paid = !["awaiting_payment", "cancelled", "refunded", "disputed"].includes(o.status);
  return (
    <Panel id="project" title="ไฟล์โปรเจกต์ Edity" aside={o.hasProject ? "แนบแล้ว" : undefined}>
      <p className="text-ink-2">
        {canCreator && !isBuyer
          ? "แบรนด์จ่ายเพิ่มเพื่อรับโปรเจกต์ไปแก้ข้อความ ราคา หรือช่วงเปิดคลิปเองได้ ฟุตเทจที่ใช้ในโปรเจกต์จะถูกส่งไปด้วย และแบรนด์เปิดได้หลังอนุมัติร่าง"
          : "เปิดใน Edity แล้วแก้ข้อความ ราคา หรือช่วงเปิดคลิปเองได้ โดยไม่ต้องถ่ายใหม่"}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {isBuyer && o.editableProject && <OpenProject raw={o.editableProject} />}
        {canCreator && paid && (
          <Button variant={o.hasProject || isBuyer || o.status !== "completed" ? "line" : "ink"} onClick={() => setSending(true)}>
            {o.hasProject ? "แนบโปรเจกต์ใหม่แทน" : "แนบโปรเจกต์"}
          </Button>
        )}
      </div>
      {isBuyer && !o.editableProject && <p className="mt-2 text-sm text-ink-2">{o.hasProject ? "ครีเอเตอร์แนบมาแล้ว เปิดได้หลังคุณอนุมัติร่าง" : "ครีเอเตอร์ยังไม่ได้แนบ"}</p>}
      {sending && <SendProject d={d} onChange={onChange} onClose={() => setSending(false)} />}
    </Panel>
  );
}

/** downloads the project and opens it in the editor, after saying what that replaces */
export function OpenProject({ raw }: { raw: Record<string, unknown> }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [pct, setPct] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const open = async () => {
    setErr(null);
    setPct(0);
    try {
      await openHandedProject(raw, { onProgress: setPct });
      router.push("/editor");
    } catch (e) {
      setErr((e as Error).message);
      setPct(null);
    }
  };
  return (
    <>
      <Button onClick={() => setAsking(true)}>เปิดโปรเจกต์ใน Edity</Button>
      {asking && (
        <Confirm title="เปิดโปรเจกต์นี้ใน Editor" yes="เปิดโปรเจกต์" busy={pct !== null} error={err} onYes={() => void open()} onClose={() => setAsking(false)}>
          <p>ถ้ามีโปรเจกต์ค้างอยู่ใน Editor ของเครื่องนี้ โปรเจกต์นี้จะเข้ามาแทน</p>
          {pct !== null && (
            <div className="mt-4 text-ink">
              <Progress pct={pct} label="กำลังโหลดฟุตเทจ" />
            </div>
          )}
        </Confirm>
      )}
    </>
  );
}

/** picks the project to hand over, uploads its footage and attaches it */
function SendProject({ d, onChange, onClose }: { d: RoomData; onChange: (d: RoomData) => void; onClose: () => void }) {
  const o = d.order;
  const { data, error, reload, more } = usePages<CreatorVideo>("/v1/hub/videos?project=1");
  const [here, setHere] = useState<Project | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [pct, setPct] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const stop = useRef<AbortController | null>(null);
  const { err: actErr, act } = useOrderAction(o.id, onChange);
  useEffect(() => {
    let live = true;
    editorProject().then(
      (p) => live && setHere(p),
      () => undefined,
    );
    return () => {
      live = false;
      stop.current?.abort();
    };
  }, []);
  const clips = data?.items ?? [];
  const choices: { id: string; title: string; sub: string }[] = [
    ...(here ? [{ id: "editor", title: here.name || "โปรเจกต์ใน Editor", sub: "เปิดค้างอยู่ใน Editor ของเครื่องนี้" }] : []),
    ...clips.map((v) => ({ id: v.id, title: v.title, sub: `คลังวิดีโอ บันทึกเมื่อ ${thDate(v.createdAt)}` })),
  ];
  const send = async () => {
    if (!pick) return;
    setErr(null);
    setPct(0);
    stop.current = new AbortController();
    try {
      const p = pick === "editor" ? here : await projectOfClip(pick);
      if (!p) throw new Error("ไม่พบโปรเจกต์ที่เลือก ลองเลือกใหม่");
      const editableProject = await packProject(p, o.id, { onProgress: setPct, signal: stop.current.signal });
      if (await act("handoff_project", { editableProject })) onClose();
    } catch (e) {
      if ((e as Error).name !== "AbortError") setErr((e as Error).message);
    } finally {
      setPct(null);
    }
  };
  return (
    <Modal
      title="แนบโปรเจกต์ให้แบรนด์"
      sub="เลือกโปรเจกต์ที่ใช้ทำคลิปของงานนี้ เฉพาะไฟล์ที่อยู่บนไทม์ไลน์จะถูกส่งไป"
      onClose={onClose}
      busy={pct !== null}
      footer={
        <>
          <Button variant="quiet" onClick={onClose} disabled={pct !== null}>
            ปิด
          </Button>
          <Button onClick={() => void send()} busy={pct !== null} disabled={!pick}>
            แนบโปรเจกต์นี้
          </Button>
        </>
      }
    >
      <Problem className="mb-3">{err ?? actErr}</Problem>
      {error && (
        <div className="mb-3 flex flex-wrap items-center gap-2.5">
          <Problem className="min-w-0 flex-1 basis-60">โหลดคลังวิดีโอไม่ได้ {error}</Problem>
          <Button variant="line" size="sm" onClick={reload}>
            ลองอีกครั้ง
          </Button>
        </div>
      )}
      {!data && !error ? (
        <Skeleton className="h-24" aria-busy="true" aria-label="กำลังโหลดโปรเจกต์" />
      ) : choices.length === 0 ? (
        !error && (
          <Empty plain icon="folder" title="ยังไม่มีโปรเจกต์ให้แนบ" action={<ButtonLink href={`/studio?order=${encodeURIComponent(o.id)}`}>ตัดคลิปสำหรับงานนี้</ButtonLink>}>
            โปรเจกต์มาจากคลิปที่ตัดใน Edity แล้วบันทึกเข้าคลังวิดีโอ
          </Empty>
        )
      ) : (
        <>
          <Options
            label="โปรเจกต์"
            className="!grid-cols-[minmax(0,1fr)]"
            value={pick}
            onChange={setPick}
            options={choices.map((c) => ({ key: c.id, title: <span className="block truncate">{c.title}</span>, text: c.sub, disabled: pct !== null }))}
          />
          {pct === null && <LoadMore small more={more} unit="โปรเจกต์" />}
        </>
      )}
      {pct !== null && (
        <div className="mt-4">
          <Progress pct={pct} label="กำลังส่งฟุตเทจ อย่าเพิ่งปิดหน้านี้" />
        </div>
      )}
    </Modal>
  );
}
