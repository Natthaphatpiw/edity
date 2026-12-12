"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Check, Pencil, Trash2, X } from "lucide-react";
import { api, signInHref } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import { useSession } from "@/lib/api/session";
import type { CreatorMemory, CreatorProfile, MemoryEventKind, Order, StyleProfile, Template, User } from "@/lib/api/types";
import { styleHighlights } from "@/lib/ai/reference";
import { CAPTION_MODE, MUSIC_MODE, ORDER_STATUS, PACING } from "@/lib/market/labels";
import { baht, cn, thDate } from "@/lib/util/format";
import { Note } from "@/components/ui/Note";
import { Mark } from "@/components/ui/Marks";
import { Button, ButtonLink } from "@/components/ui/Button";
import { TemplateTile } from "@/components/templates/TemplateTile";
import { Initial } from "@/components/shell/AccountButton";
import { CreditsSection } from "./Credits";
import { ListSkeleton } from "@/components/home/Sections";
import { Switch } from "@/components/workspace/form";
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

  if (!ready) return <div className="mx-auto max-w-[1100px] px-4 py-16 sm:px-6"><ListSkeleton rows={3} /></div>;
  if (!user)
    return (
      <div className="mx-auto max-w-[640px] px-4 py-14 sm:px-6">
        <h1 className="text-[1.9rem] font-bold leading-tight">บัญชีของฉัน</h1>
        <p className="mt-2 max-w-[52ch] text-ink-2">เข้าสู่ระบบก่อน แล้วจะเห็นเครดิต สิ่งที่ Edity จำเกี่ยวกับคุณ เทมเพลต และออเดอร์ทั้งหมด</p>
        <div className="mt-7 flex flex-wrap gap-3">
          <ButtonLink href={signInHref("/account")}>เข้าสู่ระบบ</ButtonLink>
          <ButtonLink href="/auth/sign-up?redirectTo=%2Faccount" variant="line">
            สมัครสมาชิกฟรี
          </ButtonLink>
        </div>
      </div>
    );

  return (
    <div className="mx-auto max-w-[1100px] px-4 pb-10 pt-10 sm:px-6">
      <header className="flex flex-wrap items-center gap-4">
        <Initial name={user.name} size={56} image={user.image} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[1.8rem] font-bold leading-tight">{user.name}</h1>
          <p className="break-words text-[14px] text-ink-2">
            {user.role === "creator" ? "ครีเอเตอร์" : "นายจ้าง"} · {user.email}
            {user.status === "trial" && " · ทดลองใช้ฟรี"}
          </p>
        </div>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          {user.isAdmin && (
            <ButtonLink href="/admin" variant="sky" size="sm">
              หน้าผู้ดูแลระบบ
            </ButtonLink>
          )}
          <ButtonLink href="/account/settings/account" variant="line" size="sm">
            ตั้งค่าบัญชี
          </ButtonLink>
          <Button variant="quiet" size="sm" onClick={() => void signOut()}>
            ออกจากระบบ
          </Button>
        </div>
      </header>

      <WaitingRow />

      <nav aria-label="ส่วนของหน้าบัญชี" className="sticky top-16 z-10 -mx-4 mt-8 flex gap-1 overflow-x-auto border-b border-line bg-white/95 px-4 backdrop-blur sm:mx-0 sm:px-0">
        {SECTIONS.map(([id, label]) => (
          <a key={id} href={`#${id}`} className="shrink-0 border-b-2 border-transparent px-3 py-3 text-[15px] font-medium text-ink-2 hover:border-n-300 hover:text-ink">
            {label}
          </a>
        ))}
      </nav>

      <CreditsSection user={user} />
      <div className="mt-14 border-t border-line-2">
        <MemorySection />
      </div>
      <TemplatesSection />
      <OrdersSection userId={user.id} />
      <ProfileSection user={user} creator={creator} />
    </div>
  );
}

/* ---------------- what waits for this person on each side ---------------- */
function WaitingRow() {
  const hub = useWaiting("hub");
  const employer = useWaiting("employer");
  if (hub <= 0 && employer <= 0) return null;
  const pill = "inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-white px-4 text-[14.5px] font-medium transition-colors hover:border-n-400";
  return (
    <ul aria-label="งานที่รอคุณ" className="mt-6 flex flex-wrap gap-2">
      {hub > 0 && (
        <li>
          <Link href="/hub" className={pill}>
            <Mark kind="now" className="h-4 w-4" />
            <span>
              Creator Hub มี <span className="tnum">{hub}</span> ออเดอร์รอคุณทำต่อ
            </span>
            <ArrowRight size={15} className="text-ink-2" />
          </Link>
        </li>
      )}
      {employer > 0 && (
        <li>
          <Link href="/employer" className={pill}>
            <Mark kind="now" className="h-4 w-4" />
            <span>
              ฝั่งนายจ้างมี <span className="tnum">{employer}</span> เรื่องรอคุณตอบ
            </span>
            <ArrowRight size={15} className="text-ink-2" />
          </Link>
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
    <section id="memory" className="scroll-mt-32 pt-10" aria-labelledby="memory-h">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="memory-h" className="text-[1.5rem] font-bold leading-tight">
            สิ่งที่ AI จำเกี่ยวกับคุณ
          </h2>
          <p className="mt-1 max-w-[62ch] text-ink-2">แก้หรือลบข้อไหนก็ได้ ข้อที่คุณพิมพ์บอกใน “กฎของฉัน” สำคัญที่สุด จะปิดความจำไว้ชั่วคราวโดยไม่ลบก็ได้</p>
        </div>
        {mem && (mem.styles.length > 0 || mem.notes.length > 0 || mem.habits.edits > 0) && (
          <div className="flex items-center gap-2">
            {confirmForget ? (
              <>
                <span className="text-[14px] text-ink-2">ลบทุกอย่างที่จำไว้?</span>
                <Button variant="danger" size="sm" onClick={() => void forget()}>
                  ลบทั้งหมด
                </Button>
                <Button variant="quiet" size="sm" onClick={() => setConfirmForget(false)}>
                  ไม่ลบ
                </Button>
              </>
            ) : (
              <Button variant="quiet" size="sm" onClick={() => setConfirmForget(true)}>
                ให้ลืมทั้งหมด
              </Button>
            )}
          </div>
        )}
      </div>

      {loading && !mem ? (
        <div className="mt-6">
          <ListSkeleton rows={2} />
        </div>
      ) : error ? (
        <p className="mt-6 text-bad">{error}</p>
      ) : mem ? (
        <>
        <div className="mt-6 max-w-[62ch] rounded-[14px] border border-line px-4 py-3.5">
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
        <div className={cn("mt-8 grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]", !mem.enabled && "opacity-60")}>
          <div>
            <h3 className="text-[15px] font-semibold">สไตล์จากคลิปตัวอย่าง</h3>
            {mem.styles.length === 0 ? (
              <p className="mt-3 rounded-[14px] border border-dashed border-line px-4 py-5 text-[14px] text-ink-2">
                ยังไม่มีสไตล์ที่บันทึกไว้ ส่งคลิปต้นแบบใน{" "}
                <Link href="/studio" className="font-medium text-sky-deep hover:underline">
                  ตัดคลิปด้วย AI
                </Link>{" "}
                แล้วกด “จำสไตล์นี้”
              </p>
            ) : (
              <ul className="mt-4 space-y-4">
                {mem.styles.map((s) => (
                  <StyleRow key={s.id} s={s} onPatch={(b) => void patchStyle(s.id, b)} onDelete={() => void deleteStyle(s.id)} />
                ))}
              </ul>
            )}

            <NotesEditor notes={mem.notes} onSaved={setData} />
          </div>

          <div>
            <h3 className="text-[15px] font-semibold">สิ่งที่สังเกตได้จากงานของคุณ</h3>
            {habits.length ? (
              <ul className="mt-5 grid grid-cols-2 gap-x-4 gap-y-5">
                {habits.map((h, i) => (
                  <Note as="li" key={h} tone={i % 2 ? "white" : "sky"} tilt={i % 2 ? 1.1 : -1.2} className="text-[14px]">
                    {h}
                  </Note>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-[14px] text-ink-2">ยังไม่มี ตัดครบหนึ่งคลิปแล้ว Edity จะเริ่มจดว่าคุณชอบซับ เพลง และจังหวะแบบไหน</p>
            )}

            <h3 className="mt-10 text-[15px] font-semibold">ล่าสุด</h3>
            {mem.events.length ? (
              <ol className="mt-3 space-y-2.5">
                {mem.events.slice(0, 8).map((e) => (
                  <li key={e.id} className="grid grid-cols-[84px_minmax(0,1fr)] gap-3 text-[14px]">
                    <span className="tnum text-muted">{thDate(e.at)}</span>
                    <span>
                      <span className="text-ink-2">{EVENT_LABEL[e.kind]}: </span>
                      {e.text}
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-3 text-[14px] text-ink-2">ยังไม่มีบันทึก</p>
            )}
          </div>
        </div>
        </>
      ) : null}
    </section>
  );
}

function StyleRow({ s, onPatch, onDelete }: { s: StyleProfile; onPatch: (b: { name?: string; isDefault?: boolean }) => void; onDelete: () => void }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(s.name);
  return (
    <li className="rounded-[16px] border border-line bg-white p-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          {editing ? (
            <form
              className="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (name.trim()) onPatch({ name: name.trim() });
                setEditing(false);
              }}
            >
              <input autoFocus value={name} onChange={(e) => setName(e.target.value)} aria-label="ชื่อสไตล์" className="h-9 min-w-0 flex-1 rounded-[10px] border border-line px-3 outline-none focus:border-sky-deep" />
              <button type="submit" aria-label="บันทึกชื่อ" className="grid h-9 w-9 place-items-center rounded-full bg-ink text-white">
                <Check size={16} />
              </button>
              <button type="button" aria-label="ยกเลิก" onClick={() => setEditing(false)} className="grid h-9 w-9 place-items-center rounded-full hover:bg-n-100">
                <X size={16} />
              </button>
            </form>
          ) : (
            <p className="flex items-center gap-2 text-[16px] font-semibold">
              <span className="truncate">{s.name}</span>
              <button type="button" onClick={() => setEditing(true)} aria-label="เปลี่ยนชื่อสไตล์" className="grid h-7 w-7 place-items-center rounded-full text-ink-2 hover:bg-n-100">
                <Pencil size={14} />
              </button>
            </p>
          )}
          <p className="mt-0.5 text-[13px] text-muted">
            จาก {s.sourceName} · {thDate(s.createdAt)}
          </p>
        </div>
        <button type="button" onClick={onDelete} aria-label={`ลบสไตล์ ${s.name}`} className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-bad-tint hover:text-bad">
          <Trash2 size={16} />
        </button>
      </div>
      <p className="mt-3 text-[14px] text-ink-2">{s.dna.summary}</p>
      <ul className="mt-3 flex flex-wrap gap-1.5">
        {styleHighlights(s.dna).map((h) => (
          <li key={h} className="rounded-full bg-n-50 px-2.5 py-1 text-[13px] ring-1 ring-line">
            {h}
          </li>
        ))}
      </ul>
      <label className="mt-4 flex items-center gap-2 text-[14px]">
        <input type="radio" name="default-style" checked={s.isDefault} onChange={() => onPatch({ isDefault: true })} className="accent-[var(--ink)]" />
        {s.isDefault ? "สไตล์หลัก ใช้ทุกครั้งที่ไม่ได้ส่งคลิปตัวอย่าง" : "ตั้งเป็นสไตล์หลัก"}
      </label>
    </li>
  );
}

function NotesEditor({ notes, onSaved }: { notes: string[]; onSaved: (m: CreatorMemory) => void }) {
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
    <div className="mt-10">
      <label htmlFor="my-rules" className="text-[15px] font-semibold">
        กฎของฉัน
      </label>
      <p className="mt-0.5 text-[13px] text-ink-2">บรรทัดละข้อ เช่น “ไม่ชอบเพลงดังกลบเสียงพูด” “ปิดท้ายด้วยชวนกดตะกร้าทุกครั้ง”</p>
      <div data-tone="lime" className="note mt-3 !p-0" style={{ rotate: "-0.4deg" }}>
        <textarea
          id="my-rules"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setState("idle");
          }}
          rows={5}
          className="block w-full resize-y bg-transparent px-4 py-3.5 font-hand text-[17px] leading-relaxed text-note-ink outline-none placeholder:text-note-ink/45"
          placeholder="ยังไม่มีกฎ พิมพ์ได้เลย"
        />
      </div>
      <div className="mt-3 flex items-center gap-3">
        <Button size="sm" disabled={!dirty || state === "saving"} onClick={() => void save()}>
          {state === "saving" ? "กำลังบันทึก…" : "บันทึกกฎ"}
        </Button>
        {state === "saved" && !dirty && (
          <span className="flex items-center gap-1.5 text-[14px] text-ink-2">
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
        ["ที่ซื้อไว้", data.bought],
        ["ที่บันทึกไว้", data.saved],
      ] as const)
    : [];
  return (
    <section id="templates" className="scroll-mt-32 border-t border-line-2 pt-10 mt-14" aria-labelledby="tpl-h">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="tpl-h" className="text-[1.5rem] font-bold leading-tight">
            เทมเพลตของฉัน
          </h2>
          {data && data.earnings > 0 && (
            <p className="mt-1 text-ink-2">
              รายได้จากการขาย <b className="tnum font-semibold text-ink">{baht(data.earnings)}</b> (จำลอง)
            </p>
          )}
        </div>
        <ButtonLink href="/templates/new" variant="line" size="sm">
          สร้างเทมเพลตใหม่
        </ButtonLink>
      </div>
      {!data ? (
        <div className="mt-6">
          <ListSkeleton rows={1} />
        </div>
      ) : (
        <div className="mt-6 space-y-8">
          {groups.map(([label, items]) => (
            <div key={label}>
              <h3 className="text-[15px] font-semibold">
                {label} <span className="tnum font-normal text-muted">{items.length}</span>
              </h3>
              {items.length ? (
                <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-6">
                  {items.map((t) => (
                    <TemplateTile key={t.id} t={t} />
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-[14px] text-ink-2">ยังไม่มี</p>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/* ---------------- orders ---------------- */
function OrdersSection({ userId }: { userId: string }) {
  const { data } = useApi<Order[] | { items: Order[] }>("/v1/market/orders");
  const orders = Array.isArray(data) ? data : (data?.items ?? null);
  return (
    <section id="orders" className="mt-14 scroll-mt-32 border-t border-line-2 pt-10" aria-labelledby="orders-h">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="orders-h" className="text-[1.5rem] font-bold leading-tight">
          ออเดอร์
        </h2>
        <ButtonLink href="/hire" variant="line" size="sm">
          จ้างครีเอเตอร์
        </ButtonLink>
      </div>
      {!orders ? (
        <div className="mt-6">
          <ListSkeleton rows={2} />
        </div>
      ) : orders.length === 0 ? (
        <p className="mt-4 text-[14px] text-ink-2">ยังไม่มีออเดอร์ จ้างครีเอเตอร์จากหน้า จ้างครีเอเตอร์ หรือรับงานจากประกาศของแบรนด์</p>
      ) : (
        <ul className="mt-5 divide-y divide-line-2 rounded-[16px] border border-line bg-white">
          {orders.map((o) => {
            const st = ORDER_STATUS[o.status];
            const asBuyer = o.buyerId === userId;
            return (
              <li key={o.id}>
                <Link href={`/orders/${o.id}`} className="grid grid-cols-[24px_minmax(0,1fr)_auto] items-start gap-3 px-4 py-3.5 hover:bg-desk-2 sm:px-5">
                  <Mark kind={st.mark} className={cn("mt-0.5", st.mark === "tick" && "text-good")} />
                  <span className="min-w-0">
                    <span className="block truncate text-[15px] font-medium">{o.title}</span>
                    <span className="block text-[13px] text-ink-2">
                      {st.label} · {asBuyer ? `จ้าง ${o.creatorName}` : `ลูกค้า ${o.buyerName}`} · {thDate(o.createdAt)}
                    </span>
                  </span>
                  <span className="tnum text-[15px] font-semibold">{baht(asBuyer ? o.price + o.buyerFee : o.price - o.creatorFee)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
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
    <section id="profile" className="mt-14 scroll-mt-32 border-t border-line-2 pt-10" aria-labelledby="profile-h">
      <h2 id="profile-h" className="text-[1.5rem] font-bold leading-tight">
        โปรไฟล์
      </h2>
      <form onSubmit={save} className="mt-6 flex max-w-[560px] flex-wrap items-end gap-3">
        <div className="min-w-[220px] flex-1">
          <Field label="ชื่อที่แสดง">
            <input value={name} onChange={(e) => { setName(e.target.value); setState("idle"); }} maxLength={60} className={inputCls} />
          </Field>
        </div>
        <Button type="submit" variant="line" disabled={state === "saving" || name.trim() === user.name}>
          {state === "saving" ? "กำลังบันทึก…" : "บันทึกชื่อ"}
        </Button>
        {state === "saved" && (
          <span className="flex items-center gap-1.5 pb-2.5 text-[14px] text-ink-2">
            <Mark kind="tick" className="h-4 w-4 text-good" /> บันทึกแล้ว
          </span>
        )}
        {state === "error" && <span className="pb-2.5 text-[14px] text-bad">บันทึกไม่สำเร็จ ลองอีกครั้ง</span>}
      </form>

      <dl className="mt-8 max-w-[720px] divide-y divide-line-2 border-y border-line-2 text-[15px]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3.5">
          <dt className="w-44 font-medium">โปรไฟล์ครีเอเตอร์</dt>
          <dd className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1 text-ink-2">
            <span className="flex items-center gap-1.5">
              <Mark kind={published ? "tick" : "wait"} className={cn("h-4 w-4", published ? "text-good" : "text-n-500")} />
              {published ? "นายจ้างค้นเจอได้" : creator ? "ฉบับร่าง ยังไม่มีใครเห็น" : "ยังไม่ได้ลงทะเบียน"}
            </span>
            <Link href="/hub/profile" className="ml-auto inline-flex min-h-10 items-center font-medium text-sky-deep hover:underline">
              {published ? "แก้ไขใน Creator Hub" : "ไปที่ Creator Hub"}
            </Link>
          </dd>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3.5">
          <dt className="w-44 font-medium">ข้อมูลนายจ้าง</dt>
          <dd className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1 text-ink-2">
            <span>ชื่อร้านหรือแบรนด์ที่ครีเอเตอร์เห็นในประกาศงาน</span>
            <Link href="/employer/profile" className="ml-auto inline-flex min-h-10 items-center font-medium text-sky-deep hover:underline">
              จัดการในหน้าสำหรับนายจ้าง
            </Link>
          </dd>
        </div>
      </dl>
      <p className="mt-3 max-w-[60ch] text-[13.5px] text-ink-2">บัญชีเดียวเป็นได้ทั้งครีเอเตอร์และนายจ้าง ไม่ต้องเลือกอย่างใดอย่างหนึ่ง</p>
    </section>
  );
}

const inputCls = "h-11 w-full rounded-[12px] border border-line bg-white px-3.5 text-[15px] text-ink outline-none transition-colors focus:border-sky-deep";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm font-medium">
      <span className="mb-1.5 block">{label}</span>
      {children}
    </label>
  );
}
