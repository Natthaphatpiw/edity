"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, Pencil, Trash2, X } from "lucide-react";
import { api, signInHref } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import { usePages } from "@/lib/api/pages";
import { useSession } from "@/lib/api/session";
import { orderNet, orderTotal } from "@/lib/api/types";
import type { CreatorMemory, CreatorProfile, MemoryEventKind, Order, StyleProfile, Template, User } from "@/lib/api/types";
import { styleHighlights } from "@/lib/ai/reference";
import { CAPTION_MODE, MUSIC_MODE, ORDER_STATUS, PACING } from "@/lib/market/labels";
import { baht, cn, thDate } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card, CardHead, Row, Tag } from "@/components/ui/Card";
import { Duo } from "@/components/ui/Duo";
import { Facts } from "@/components/ui/Facts";
import { LoadMore } from "@/components/ui/LoadMore";
import { Mark } from "@/components/ui/Marks";
import { Page, PageHead } from "@/components/ui/PageHead";
import { Star } from "@/components/ui/Star";
import { TemplateTile } from "@/components/templates/TemplateTile";
import { Initial } from "@/components/shell/AccountButton";
import { CreditsSection } from "./Credits";
import { ListSkeleton } from "@/components/home/Sections";
import { areaClass, Empty, Field, inputClass, Switch } from "@/components/workspace/form";
import { Problem } from "@/components/workspace/Modal";
import { useWaiting } from "@/lib/site/waiting";

const SECTIONS = [
  ["credits", "เครดิต"],
  ["memory", "สิ่งที่ AI จำ"],
  ["templates", "เทมเพลต"],
  ["orders", "ออเดอร์"],
  ["profile", "โปรไฟล์"],
] as const;

export function Account() {
  const ready = useSession((s) => s.ready);
  const user = useSession((s) => s.user);
  const creator = useSession((s) => s.creator);
  const signOut = useSession((s) => s.signOut);

  if (!ready)
    return (
      <Page>
        <ListSkeleton rows={3} />
      </Page>
    );
  if (!user)
    return (
      <Page narrow>
        <PageHead title="บัญชีของฉัน" />
        <div className="mt-5">
          <Empty
            icon="user"
            title="เข้าสู่ระบบก่อน"
            action={
              <>
                <ButtonLink href={signInHref("/account")}>เข้าสู่ระบบ</ButtonLink>
                <ButtonLink href="/auth/sign-up?redirectTo=%2Faccount" variant="line">
                  สมัครสมาชิกฟรี
                </ButtonLink>
              </>
            }
          >
            แล้วจะเห็นเครดิต สิ่งที่ Edity จำเกี่ยวกับคุณ เทมเพลต <span className="inline-block">และออเดอร์ทั้งหมด</span>
          </Empty>
        </div>
      </Page>
    );

  return (
    <Page>
      <header className="flex flex-wrap items-center gap-x-4 gap-y-4">
        <span className="rounded-full bg-white p-1 shadow-knob">
          <Initial name={user.name} size={60} image={user.image} />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-3xl font-semibold">{user.name}</h1>
          <Facts className="break-words text-n-700">
            {user.email}
            {user.status === "trial" && "ทดลองใช้ฟรี"}
          </Facts>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          {user.isAdmin && (
            <ButtonLink href="/admin" variant="line" size="sm">
              <Duo name="shield" size={18} /> หน้าผู้ดูแลระบบ
            </ButtonLink>
          )}
          <ButtonLink href="/account/settings/account" variant="line" size="sm">
            <Duo name="gear" size={18} /> ตั้งค่าบัญชี
          </ButtonLink>
          <Button variant="quiet" size="sm" onClick={() => void signOut()}>
            ออกจากระบบ
          </Button>
        </div>
      </header>

      <WaitingRows />

      <nav aria-label="ส่วนของหน้าบัญชี" className="no-scrollbar sticky top-24 z-10 mt-5 flex w-fit max-w-full overflow-x-auto rounded-full bg-white p-1 shadow-knob short:static">
        {SECTIONS.map(([id, label]) => (
          <a key={id} href={`#${id}`} className="inline-flex min-h-10 shrink-0 items-center rounded-full px-4 text-sm text-n-700 transition-colors hover:bg-n-100 hover:text-ink pointer-coarse:min-h-11">
            {label}
          </a>
        ))}
      </nav>

      <div className="mt-4 grid grid-cols-[minmax(0,1fr)] items-start gap-4 md:mt-5 md:gap-5 lg:grid-cols-[minmax(0,1fr)_356px]">
        <CreditsSection user={user} />
        <MemorySection />
      </div>
      <TemplatesSection />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 md:gap-5 lg:grid-cols-2">
        <OrdersSection userId={user.id} />
        <ProfileSection user={user} creator={creator} />
      </div>
    </Page>
  );
}

/* ---------------- what waits for this person on each side ---------------- */
function WaitingRows() {
  const hub = useWaiting("hub");
  const employer = useWaiting("employer");
  if (hub <= 0 && employer <= 0) return null;
  return (
    <ul aria-label="งานที่รอคุณ" className="card mt-5 divide-y divide-line-2 !py-1.5">
      {hub > 0 && (
        <li>
          <Row
            href="/hub"
            icon="briefcase"
            title={
              <>
                Creator Hub มี <span className="tnum">{hub}</span> ออเดอร์รอคุณทำต่อ
              </>
            }
          />
        </li>
      )}
      {employer > 0 && (
        <li>
          <Row
            href="/employer"
            icon="store"
            title={
              <>
                ฝั่งนายจ้างมี <span className="tnum">{employer}</span> เรื่องรอคุณตอบ
              </>
            }
          />
        </li>
      )}
    </ul>
  );
}

/* ---------------- AI memory ---------------- */
const EVENT_LABEL: Record<MemoryEventKind, string> = { clarify: "ตอบคำถาม", revise: "ขอแก้", style: "บันทึกสไตล์", template: "เทมเพลต" };

function top(rec: Record<string, number>, labels: Record<string, string>) {
  const [k] = Object.entries(rec).sort((a, b) => b[1] - a[1])[0] ?? [];
  return k ? (labels[k] ?? k) : null;
}

function MemorySection() {
  const { data: mem, setData, loading, error } = useApi<CreatorMemory>("/v1/me/memory");
  const [confirmForget, setConfirmForget] = useState(false);
  const [switching, setSwitching] = useState(false);

  const setEnabled = async (enabled: boolean) => {
    if (!mem) return;
    setSwitching(true);
    setData({ ...mem, enabled });
    try {
      setData(await api<CreatorMemory>("/v1/me/memory/enabled", { method: "PUT", body: { enabled } }));
    } catch {
      setData(mem);
    } finally {
      setSwitching(false);
    }
  };

  const patchStyle = async (id: string, body: { name?: string; isDefault?: boolean }) => {
    const m = await api<CreatorMemory>(`/v1/me/memory/styles/${id}`, { method: "PATCH", body });
    setData(m);
  };
  const deleteStyle = async (id: string) => setData(await api<CreatorMemory>(`/v1/me/memory/styles/${id}`, { method: "DELETE" }));
  const forget = async () => {
    setData(await api<CreatorMemory>("/v1/me/memory", { method: "DELETE" }));
    setConfirmForget(false);
  };

  const habits = mem
    ? ([
        mem.habits.edits > 0 && `ตัดกับ Edity มาแล้ว ${mem.habits.edits} คลิป`,
        mem.habits.avgSfxPct != null && `เสียงเอฟเฟกต์เฉลี่ย ${Math.round(mem.habits.avgSfxPct)}%`,
        top(mem.habits.captionModes, CAPTION_MODE) && `ซับ: ${top(mem.habits.captionModes, CAPTION_MODE)}`,
        top(mem.habits.musicModes, MUSIC_MODE) && `เพลง: ${top(mem.habits.musicModes, MUSIC_MODE)}`,
        top(mem.habits.pacing, PACING) && `จังหวะ: ${top(mem.habits.pacing, PACING)}`,
      ].filter(Boolean) as string[])
    : [];

  return (
    <section id="memory" className={cn(SECTION, "grid grid-cols-[minmax(0,1fr)] gap-4 md:gap-5 lg:order-first")} aria-labelledby="memory-h">
      <Card as="div">
        <div className="flex items-start gap-4">
          <div className="min-w-0 flex-1">
            <h2 id="memory-h" className="text-xl font-semibold">
              สิ่งที่ AI จำเกี่ยวกับคุณ
            </h2>
            <p className="mt-1 max-w-[62ch] text-sm text-ink-2">แก้หรือลบข้อไหนก็ได้ ข้อที่คุณพิมพ์บอกใน “กฎของฉัน” สำคัญที่สุด จะปิดความจำไว้ชั่วคราวโดยไม่ลบก็ได้</p>
          </div>
          <Star size={84} className="-my-1 max-sm:!w-16" />
        </div>

        {loading && !mem ? (
          <ListSkeleton rows={2} />
        ) : error ? (
          <Problem className="mt-4">{error}</Problem>
        ) : mem ? (
          <>
            <div className="mt-4 border-t border-line-2 pt-3.5">
              <Switch
                checked={mem.enabled}
                disabled={switching}
                onChange={(v) => void setEnabled(v)}
                label="ให้ AI ใช้ความจำตอนตัดคลิป"
                sub={
                  mem.enabled
                    ? "เปิดอยู่ Edity อ่านโน้ตด้านล่างก่อนตัด และจดสิ่งที่คุณแก้ไว้ใช้ครั้งหน้า"
                    : "ปิดอยู่ Edity จะตัดเหมือนเพิ่งรู้จักคุณ ไม่อ่านและไม่จดอะไรเพิ่ม เหมาะกับตอนอยากลองแนวใหม่ ข้อมูลด้านล่างยังอยู่ เปิดกลับมาใช้ต่อได้"
                }
              />
            </div>
            <NotesEditor notes={mem.notes} onSaved={setData} dim={!mem.enabled} />
            {(mem.styles.length > 0 || mem.notes.length > 0 || mem.habits.edits > 0) && (
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line-2 pt-3.5">
                {confirmForget ? (
                  <>
                    <span className="mr-1 text-sm">ลบทุกอย่างที่จำไว้?</span>
                    <Button variant="delete" size="sm" onClick={() => void forget()}>
                      ลบทั้งหมด
                    </Button>
                    <Button variant="line" size="sm" onClick={() => setConfirmForget(false)}>
                      ไม่ลบ
                    </Button>
                  </>
                ) : (
                  <Button variant="danger" size="sm" onClick={() => setConfirmForget(true)}>
                    ให้ลืมทั้งหมด
                  </Button>
                )}
              </div>
            )}
          </>
        ) : null}
      </Card>

      {mem && !error && (
        <>
          <Card as="div" className={cn(!mem.enabled && "opacity-60")}>
            <CardHead as="h3" title="สไตล์จากคลิปตัวอย่าง" />
            {mem.styles.length === 0 ? (
              <p className="mt-2 max-w-[56ch] text-sm text-ink-2">
                ยังไม่มีสไตล์ที่บันทึกไว้ ส่งคลิปต้นแบบใน{" "}
                <Link href="/studio" className="font-medium text-sky-deep hover:text-ink hover:underline">
                  ตัดคลิปด้วย AI
                </Link>{" "}
                แล้วกด “จำสไตล์นี้”
              </p>
            ) : (
              <ul className="mt-1 divide-y divide-line-2">
                {mem.styles.map((s) => (
                  <StyleRow key={s.id} s={s} onPatch={(b) => void patchStyle(s.id, b)} onDelete={() => void deleteStyle(s.id)} />
                ))}
              </ul>
            )}
          </Card>

          <div className={cn("grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2 md:gap-5", !mem.enabled && "opacity-60")}>
            <Card as="div">
              <CardHead as="h3" title="สิ่งที่สังเกตได้จากงานของคุณ" />
              {habits.length ? (
                <ul className="mt-2 divide-y divide-line-2">
                  {habits.map((h) => (
                    <li key={h} className="py-2.5 text-sm">
                      {h}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-ink-2">ยังไม่มี ตัดครบหนึ่งคลิปแล้ว Edity จะเริ่มจดว่าคุณชอบซับ เพลง และจังหวะแบบไหน</p>
              )}
            </Card>
            <Card as="div">
              <CardHead as="h3" title="ล่าสุด" />
              {mem.events.length ? (
                <ol className="mt-2 divide-y divide-line-2">
                  {mem.events.slice(0, 8).map((e) => (
                    <li key={e.id} className="py-2.5 text-sm">
                      <span className="flex justify-between gap-3 text-ink-2">
                        {EVENT_LABEL[e.kind]}
                        <span className="tnum shrink-0">{thDate(e.at)}</span>
                      </span>
                      {e.text}
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mt-2 text-sm text-ink-2">ยังไม่มีบันทึก</p>
              )}
            </Card>
          </div>
        </>
      )}
    </section>
  );
}

/** what every part of the page needs to stop below the header and the pills when its link is pressed */
const SECTION = "scroll-mt-40 short:scroll-mt-24";

const iconButton = "grid size-10 shrink-0 place-items-center rounded-full text-ink-2 transition-colors hover:bg-n-100 hover:text-ink pointer-coarse:size-11";

function StyleRow({ s, onPatch, onDelete }: { s: StyleProfile; onPatch: (b: { name?: string; isDefault?: boolean }) => void; onDelete: () => void }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(s.name);
  return (
    <li className="py-4 last:pb-0">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          {editing ? (
            <form
              className="mb-1.5 flex items-center gap-1.5"
              onSubmit={(e) => {
                e.preventDefault();
                if (name.trim()) onPatch({ name: name.trim() });
                setEditing(false);
              }}
            >
              <input autoFocus value={name} onChange={(e) => setName(e.target.value)} aria-label="ชื่อสไตล์" className={cn(inputClass, "min-w-0 flex-1")} />
              <button type="submit" aria-label="บันทึกชื่อ" className="grid size-11 shrink-0 place-items-center rounded-full bg-ink text-white hover:bg-n-800">
                <Check size={18} />
              </button>
              <button type="button" aria-label="ยกเลิก" onClick={() => setEditing(false)} className={iconButton}>
                <X size={18} />
              </button>
            </form>
          ) : (
            <p className="flex min-h-10 items-center gap-1 font-medium">
              <span className="truncate">{s.name}</span>
              <button type="button" onClick={() => setEditing(true)} aria-label="เปลี่ยนชื่อสไตล์" className={iconButton}>
                <Pencil size={16} />
              </button>
            </p>
          )}
          <p className="text-sm text-ink-2">
            จาก {s.sourceName} เมื่อ {thDate(s.createdAt)}
          </p>
        </div>
        <button type="button" onClick={onDelete} aria-label={`ลบสไตล์ ${s.name}`} className={cn(iconButton, "hover:!bg-bad-tint hover:!text-bad")}>
          <Trash2 size={18} />
        </button>
      </div>
      <p className="mt-2 max-w-[66ch] text-sm text-ink-2">{s.dna.summary}</p>
      <ul className="mt-2.5 flex flex-wrap gap-1.5">
        {styleHighlights(s.dna).map((h) => (
          <li key={h}>
            <Tag className="!whitespace-normal py-0.5">{h}</Tag>
          </li>
        ))}
      </ul>
      <label className="mt-1.5 flex min-h-11 w-fit cursor-pointer items-center gap-2.5 text-sm">
        <input type="radio" name="default-style" checked={s.isDefault} onChange={() => onPatch({ isDefault: true })} className="size-4.5 accent-[var(--ink)]" />
        {s.isDefault ? "สไตล์หลัก ใช้ทุกครั้งที่ไม่ได้ส่งคลิปตัวอย่าง" : "ตั้งเป็นสไตล์หลัก"}
      </label>
    </li>
  );
}

function NotesEditor({ notes, onSaved, dim }: { notes: string[]; onSaved: (m: CreatorMemory) => void; dim: boolean }) {
  const [text, setText] = useState(notes.join("\n"));
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [seen, setSeen] = useState(notes);
  if (seen !== notes) {
    setSeen(notes);
    setText(notes.join("\n"));
  }
  const dirty = text.trim() !== notes.join("\n").trim();
  const save = async () => {
    setState("saving");
    const m = await api<CreatorMemory>("/v1/me/memory/notes", {
      method: "PUT",
      body: { notes: text.split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 20) },
    });
    onSaved(m);
    setState("saved");
  };
  return (
    <div className={cn("mt-3.5 border-t border-line-2 pt-4", dim && "opacity-60")}>
      <label htmlFor="my-rules" className="font-medium">
        กฎของฉัน
      </label>
      <p className="mt-0.5 text-sm text-ink-2">บรรทัดละข้อ เช่น “ไม่ชอบเพลงดังกลบเสียงพูด” “ปิดท้ายด้วยชวนกดตะกร้าทุกครั้ง”</p>
      <textarea
        id="my-rules"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setState("idle");
        }}
        rows={5}
        className={cn(areaClass, "mt-2.5 block resize-y")}
        placeholder="ยังไม่มีกฎ พิมพ์ได้เลย"
      />
      <div className="mt-3 flex items-center gap-3">
        <Button size="sm" disabled={!dirty || state === "saving"} onClick={() => void save()}>
          {state === "saving" ? "กำลังบันทึก…" : "บันทึกกฎ"}
        </Button>
        {state === "saved" && !dirty && (
          <span role="status" className="flex items-center gap-1.5 text-sm text-ink-2">
            <Mark kind="tick" className="h-4 w-4 text-good" /> บันทึกแล้ว
          </span>
        )}
      </div>
    </div>
  );
}

/* ---------------- templates ---------------- */
function TemplatesSection() {
  const { data } = useApi<{ made: Template[]; saved: Template[]; bought: Template[]; earnings: number }>("/v1/templates/mine");
  const groups = data
    ? ([
        ["ที่ฉันสร้าง", data.made],
        ["ที่ปลดล็อกไว้", data.bought],
        ["ที่บันทึกไว้", data.saved],
      ] as const)
    : [];
  const none = groups.every(([, items]) => !items.length);
  return (
    <section id="templates" className={cn(SECTION, "py-8")} aria-labelledby="tpl-h">
      <CardHead
        id="tpl-h"
        title="เทมเพลตของฉัน"
        sub={
          data && data.earnings > 0 ? (
            <>
              ส่วนแบ่งจากเทมเพลตพรีเมียม <b className="tnum font-semibold text-ink">{baht(data.earnings)}</b>
            </>
          ) : undefined
        }
        action={
          !(data && none) && (
            <ButtonLink href="/templates/new" variant="line" size="sm">
              สร้างเทมเพลตใหม่
            </ButtonLink>
          )
        }
      />
      {!data ? (
        <ListSkeleton rows={1} />
      ) : none ? (
        <div className="mt-4">
          <Empty
            icon="templates"
            title="ยังไม่มีเทมเพลตในบัญชีนี้"
            action={
              <ButtonLink href="/templates/new" variant="line">
                สร้างเทมเพลตใหม่
              </ButtonLink>
            }
          >
            กดบันทึกไว้จากหน้าเทมเพลต หรือสร้างจากไอเดียของคุณ แล้วจะรวมอยู่ที่นี่
          </Empty>
        </div>
      ) : (
        <div className="mt-4 grid gap-7">
          {groups.filter(([, items]) => items.length).map(([label, items]) => (
            <div key={label}>
              <h3 className="font-medium">
                {label} <span className="tnum font-normal text-ink-2">{items.length}</span>
              </h3>
              <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 sm:gap-x-4 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                {items.map((t) => (
                  <TemplateTile key={t.id} t={t} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/* ---------------- orders ---------------- */
function OrdersSection({ userId }: { userId: string }) {
  const { data, error, reload, more } = usePages<Order>("/v1/market/orders", [userId], 10);
  const orders = data?.items ?? null;
  return (
    <Card id="orders" className={SECTION} aria-labelledby="orders-h">
      <CardHead
        id="orders-h"
        title={
          <>
            ออเดอร์ {!!data?.total && <span className="tnum font-normal text-ink-2">{data.total.toLocaleString("th-TH")}</span>}
          </>
        }
        action={
          <ButtonLink href="/hire" variant="line" size="sm">
            จ้างครีเอเตอร์
          </ButtonLink>
        }
      />
      {!orders ? (
        error ? (
          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <Problem className="min-w-0 flex-1 basis-60">โหลดออเดอร์ไม่ได้ {error}</Problem>
            <Button variant="line" size="sm" onClick={reload}>
              ลองอีกครั้ง
            </Button>
          </div>
        ) : (
          <ListSkeleton rows={2} />
        )
      ) : orders.length === 0 ? (
        <p className="mt-2 max-w-[56ch] text-sm text-ink-2">ยังไม่มีออเดอร์ จ้างครีเอเตอร์จากหน้า จ้างครีเอเตอร์ หรือรับงานจากประกาศของแบรนด์</p>
      ) : (
        <>
          <ul className="mt-2 divide-y divide-line-2">
            {orders.map((o) => {
              const st = ORDER_STATUS[o.status];
              const asBuyer = o.buyerId === userId;
              return (
                <li key={o.id}>
                  <Row
                    href={`/orders/${o.id}`}
                    chevron={false}
                    media={<Mark kind={st.mark} className={cn("self-start mt-0.5", st.mark === "tick" && "text-good")} />}
                    title={<span className="line-clamp-2">{o.title}</span>}
                    sub={
                      <Facts as="span" className="tnum">
                        {st.label}
                        {asBuyer ? `จ้าง ${o.creatorName}` : `ลูกค้า ${o.buyerName}`}
                        {thDate(o.createdAt)}
                      </Facts>
                    }
                    right={<span className="tnum font-semibold">{baht(asBuyer ? orderTotal(o) : orderNet(o))}</span>}
                  />
                </li>
              );
            })}
          </ul>
          <LoadMore more={more} unit="ออเดอร์" />
        </>
      )}
    </Card>
  );
}

/* ---------------- profile ---------------- */
function ProfileSection({ user, creator }: { user: User; creator: CreatorProfile | null }) {
  const setProfile = useSession((s) => s.setProfile);
  const [name, setName] = useState(user.name);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setState("saving");
    try {
      const res = await api<{ user: User; creator?: CreatorProfile }>("/v1/auth/me", { method: "PATCH", body: { name: name.trim() || user.name } });
      setProfile(res.user, res.creator ?? creator);
      setState("saved");
    } catch {
      setState("error");
    }
  };

  const published = creator?.status === "published";
  return (
    <Card id="profile" className={SECTION} aria-labelledby="profile-h">
      <CardHead id="profile-h" title="โปรไฟล์" sub="บัญชีเดียวเป็นได้ทั้งครีเอเตอร์และนายจ้าง ไม่ต้องเลือกอย่างใดอย่างหนึ่ง" />
      <form onSubmit={save} className="mt-4 flex flex-wrap items-end gap-2.5">
        <Field label="ชื่อที่แสดง" className="min-w-[200px] max-w-[420px] flex-1">
          <input value={name} onChange={(e) => { setName(e.target.value); setState("idle"); }} maxLength={60} className={inputClass} />
        </Field>
        <Button type="submit" variant="line" disabled={state === "saving" || name.trim() === user.name}>
          {state === "saving" ? "กำลังบันทึก…" : "บันทึกชื่อ"}
        </Button>
        {state === "saved" && (
          <span role="status" className="flex min-h-12 items-center gap-1.5 text-sm text-ink-2">
            <Mark kind="tick" className="h-4 w-4 text-good" /> บันทึกแล้ว
          </span>
        )}
        {state === "error" && (
          <span role="alert" className="flex min-h-12 items-center text-sm text-bad">
            บันทึกไม่สำเร็จ ลองอีกครั้ง
          </span>
        )}
      </form>

      <div className="mt-4 divide-y divide-line-2 border-t border-line-2">
        <Row
          href="/hub/profile"
          icon="user"
          title="โปรไฟล์ครีเอเตอร์"
          sub={
            <>
              {published ? "นายจ้างค้นเจอได้" : creator ? "ฉบับร่าง ยังไม่มีใครเห็น" : "ยังไม่ได้ลงทะเบียน"}
              <span className="block text-sky-deep">{published ? "แก้ไขใน Creator Hub" : "ไปที่ Creator Hub"}</span>
            </>
          }
        />
        <Row
          href="/employer/profile"
          icon="store"
          title="ข้อมูลนายจ้าง"
          sub={
            <>
              ชื่อร้านหรือแบรนด์ที่ครีเอเตอร์เห็นในประกาศงาน
              <span className="block text-sky-deep">จัดการในหน้าสำหรับนายจ้าง</span>
            </>
          }
        />
      </div>
    </Card>
  );
}
