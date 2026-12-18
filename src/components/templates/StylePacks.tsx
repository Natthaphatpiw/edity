"use client";

/**
 * Editing styles made by other creators (/templates?tab=styles). A style taken here lands in the
 * account's own styles, so the studio can cut with it. Authors put up one of their own styles with
 * a sample clip from their library; a paid one always shows what it looks like.
 */
import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { Check, Plus } from "lucide-react";
import { api, signInHref } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import { usePages } from "@/lib/api/pages";
import { useSession } from "@/lib/api/session";
import { FEES, STYLE_PACK_PRICE, type CreatorMemory, type CreatorVideo, type StylePack } from "@/lib/api/types";
import { useCheckout } from "@/lib/billing/checkout-store";
import { baht, cn, count } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card, CardHead, IconTile, Row, Tag } from "@/components/ui/Card";
import { Duo } from "@/components/ui/Duo";
import { LoadMore } from "@/components/ui/LoadMore";
import { areaClass, Chips, Empty, Field, inputClass, NumberInput, Switch, focusFirstInvalid } from "@/components/workspace/form";
import { Modal, Problem } from "@/components/workspace/Modal";
import { RACK } from "./TemplateTile";
import { Skeleton } from "@/components/ui/Skeleton";
import { HoldButton } from "@/components/ui/HoldButton";
import { tooShort, useChecks } from "@/lib/util/checks";
import { useSubmit } from "@/lib/util/use-submit";
import { RemovedTag } from "@/components/safety/Removed";
import { SafetyMenu } from "@/components/safety/SafetyMenu";

export function StylePacks() {
  const user = useSession((s) => s.user);
  const { data, error, reload, more } = usePages<StylePack>("/v1/style-packs?others=1", [user?.id]);
  const mine = useApi<{ made: StylePack[]; bought: StylePack[]; earningsNetThb: number }>(user ? "/v1/style-packs/mine" : null, [user?.id]);
  const [editing, setEditing] = useState<StylePack | "new" | null>(null);
  const refresh = () => {
    reload();
    mine.reload();
  };
  const made = mine.data?.made ?? [];
  const others = data?.items ?? [];

  return (
    <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-8">
      {error && !data ? (
        <Empty
          icon="filter"
          title="โหลดสไตล์ไม่ได้"
          action={
            <Button variant="line" onClick={reload}>
              ลองอีกครั้ง
            </Button>
          }
        >
          {error}
        </Empty>
      ) : !data ? (
        <div className={RACK} aria-busy>
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="aspect-[9/16]" />
          ))}
        </div>
      ) : others.length === 0 ? (
        <Empty icon="filter" title="ยังไม่มีสไตล์ให้เลือก">
          สไตล์ที่ครีเอเตอร์คนอื่นแบ่งปันจะขึ้นที่นี่ ระหว่างนี้ให้ Edity เรียนสไตล์จากคลิปของคุณเองได้ในสตูดิโอ
        </Empty>
      ) : (
        <div>
          <p role="status" className="tnum mb-3 text-sm text-n-700">
            {data.total.toLocaleString("th-TH")} สไตล์
          </p>
          <ul className={RACK}>
            {others.map((p) => (
              <Pack key={p.id} pack={p} onGot={refresh} />
            ))}
          </ul>
          <LoadMore more={more} unit="สไตล์" />
        </div>
      )}

      {user && (
        <Card aria-labelledby="my-packs">
          <CardHead
            id="my-packs"
            title="สไตล์ที่ฉันแบ่งปัน"
            className="max-sm:flex-col"
            sub={
              made.length === 0 ? (
                <>
                  แจกฟรี หรือขาย {STYLE_PACK_PRICE.min} ถึง {STYLE_PACK_PRICE.max} บาท ได้รับ {100 - FEES.stylePackPct}% ของทุกยอดขาย
                </>
              ) : mine.data?.earningsNetThb ? (
                <>
                  ได้รับจากการขายแล้ว <span className="tnum font-medium text-ink">{baht(mine.data.earningsNetThb)}</span>
                </>
              ) : undefined
            }
            action={
              <Button variant="line" size="sm" onClick={() => setEditing("new")}>
                <Plus size={17} /> แบ่งปันหรือขายสไตล์
              </Button>
            }
          />
          {made.length > 0 && (
            <div className="mt-2 divide-y divide-line-2">
              {made.map((p) => (
                <Row
                  key={p.id}
                  media={p.sampleAfter ? <span className="block h-14 w-11 shrink-0 overflow-hidden rounded-lg"><Sample url={p.sampleAfter} /></span> : <IconTile name="filter" />}
                  title={<span className="block truncate">{p.title}</span>}
                  sub={
                    <span className="tnum">
                      {p.price ? baht(p.price) : "ฟรี"} มีคนใช้ {count(p.sales)} คน
                    </span>
                  }
                  right={
                    <>
                      {p.removedAt ? <RemovedTag /> : p.status === "draft" && <Tag>ปิดการขายอยู่</Tag>}
                      {!p.removedAt && (
                        <Button size="sm" variant="line" onClick={() => setEditing(p)}>
                          แก้ไข
                        </Button>
                      )}
                    </>
                  }
                />
              ))}
            </div>
          )}
        </Card>
      )}
      {editing && (
        <PackForm
          pack={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            refresh();
          }}
        />
      )}
    </div>
  );
}

const isClip = (url: string) => /\.(mp4|mov|webm|m4v)(\?|$)/i.test(url);

function Sample({ url, label }: { url: string; label?: string }) {
  return (
    <span className="relative block h-full w-full overflow-hidden bg-n-900">
      {isClip(url) ? (
        <video
          src={`${url}#t=0.5`}
          muted
          loop
          playsInline
          preload="metadata"
          className="h-full w-full object-cover"
          onMouseEnter={(e) => void e.currentTarget.play().catch(() => undefined)}
          onMouseLeave={(e) => e.currentTarget.pause()}
        />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- a sample the author uploaded, served from the API
        <img src={url} alt="" className="h-full w-full object-cover" />
      )}
      {label && <span className="absolute bottom-2 left-2 rounded-full bg-ink/75 px-2.5 py-0.5 text-xs text-white">{label}</span>}
    </span>
  );
}

function Pack({ pack: p, onGot }: { pack: StylePack; onGot: () => void }) {
  const user = useSession((s) => s.user);
  const openCheckout = useCheckout((s) => s.openCheckout);
  const take = useSubmit();
  const claim = () =>
    take.run(async () => {
      await api(`/v1/style-packs/${p.id}/claim`, { method: "POST" });
      onGot();
    });
  const full = "w-full !px-3";
  return (
    <li className="flex flex-col">
      <div className={cn("grid aspect-[9/16] gap-0.5 overflow-hidden rounded-2xl bg-white shadow-object", p.sampleBefore && p.sampleAfter ? "grid-cols-2" : "grid-cols-1")}>
        {p.sampleBefore && p.sampleAfter && <Sample url={p.sampleBefore} label="ก่อน" />}
        {p.sampleAfter ? (
          <Sample url={p.sampleAfter} label={p.sampleBefore ? "หลัง" : undefined} />
        ) : (
          <p className="grid place-items-center content-center gap-3 p-5 text-center text-sm text-ink-2">
            <Duo name="filter" size={34} />
            {p.summary || "ยังไม่มีคลิปตัวอย่าง"}
          </p>
        )}
      </div>
      <div className="mt-2 flex items-center gap-1">
        <p className="min-w-0 flex-1 truncate text-[0.9375rem] font-medium">{p.title}</p>
        {!p.removedAt && p.authorId !== user?.id && <SafetyMenu className="-my-2.5 -mr-2 shrink-0" report={{ target: "style_pack", id: p.id, name: p.title }} reportLabel="รายงาน Style Pack นี้" />}
      </div>
      <p className="flex items-baseline justify-between gap-2 text-sm text-ink-2">
        {p.authorHandle ? (
          <Link href={`/hire/creators/${p.authorHandle}`} className="-my-3 truncate py-3 hover:text-ink hover:underline">
            @{p.authorHandle}
          </Link>
        ) : (
          <span className="truncate">{p.authorName}</span>
        )}
        {p.sales > 0 && <span className="tnum shrink-0">ใช้แล้ว {count(p.sales)} คน</span>}
      </p>
      {p.description && <p className="mt-1 line-clamp-2 text-sm text-ink-2">{p.description}</p>}
      <div className="mt-auto pt-3">
        {p.owned ? (
          <ButtonLink href="/studio" variant="line" size="sm" className={full}>
            <Check size={16} className="text-good" /> ใช้ในสตูดิโอ
          </ButtonLink>
        ) : !user ? (
          <ButtonLink href={signInHref("/templates?tab=styles")} variant="line" size="sm" className={full}>
            เข้าสู่ระบบเพื่อรับสไตล์
          </ButtonLink>
        ) : p.price === 0 ? (
          <Button size="sm" variant="line" className={full} {...take.button} onClick={() => void claim()}>
            เก็บฟรี
          </Button>
        ) : (
          <Button
            size="sm"
            variant="line"
            className={full}
            onClick={() => openCheckout({ kind: "style_pack", itemId: p.id, heading: `ซื้อสไตล์ ${p.title}`, sub: "จ่ายครั้งเดียว เก็บไว้ในบัญชีตลอด", onSuccess: onGot })}
          >
            ซื้อ {baht(p.price)}
          </Button>
        )}
        <Problem className="mt-2">{take.error}</Problem>
      </div>
    </li>
  );
}

function PackForm({ pack, onClose, onSaved }: { pack?: StylePack; onClose: () => void; onSaved: () => void }) {
  const user = useSession((s) => s.user);
  const mem = useApi<CreatorMemory>(pack ? null : "/v1/me/memory", [user?.id]);
  const vids = usePages<CreatorVideo>("/v1/hub/videos", [user?.id]);
  const [styleId, setStyleId] = useState("");
  const [title, setTitle] = useState(pack?.title ?? "");
  const [description, setDescription] = useState(pack?.description ?? "");
  const [priceText, setPrice] = useState(String(pack?.price ?? 0));
  const price = Math.round(Number(priceText) || 0);
  const [after, setAfter] = useState(pack?.sampleAfter ?? "");
  const [before, setBefore] = useState(pack?.sampleBefore ?? "");
  const [live, setLive] = useState(pack ? pack.status === "published" : true);
  const root = useRef<HTMLFormElement>(null);
  const save = useSubmit();
  const drop = useSubmit();
  const busy = save.busy || drop.busy;

  const own = (mem.data?.styles ?? []).filter((s) => !s.packId);
  const c = useChecks({
    style: !pack && !styleId && "เลือกสไตล์ที่จะแบ่งปันก่อน",
    title: tooShort(title, 3),
    price: price > 0 && (price < STYLE_PACK_PRICE.min || price > STYLE_PACK_PRICE.max) && `ราคาต้องเป็น 0 หรือ ${STYLE_PACK_PRICE.min} ถึง ${STYLE_PACK_PRICE.max} บาท`,
    after: price > 0 && !after && "เลือกคลิปตัวอย่างก่อน คนซื้อดูจากคลิปนี้",
  });

  const send = async (e: FormEvent) => {
    e.preventDefault();
    c.showAll();
    if (!c.ok) return focusFirstInvalid(root.current);
    await save.run(async () => {
      const body = { title: title.trim(), description: description.trim(), price, sampleAfter: after, sampleBefore: before, publish: live, ...(pack ? {} : { styleProfileId: styleId }) };
      await api(pack ? `/v1/style-packs/${pack.id}` : "/v1/style-packs", { method: pack ? "PATCH" : "POST", body });
      onSaved();
    }, "leave");
  };
  const remove = () =>
    drop.run(async () => {
      await api(`/v1/style-packs/${pack!.id}`, { method: "DELETE" });
      onSaved();
    }, "leave");

  return (
    <Modal
      title={pack ? "แก้ไขสไตล์ที่แบ่งปัน" : "แบ่งปันหรือขายสไตล์"}
      busy={busy}
      onClose={onClose}
      footer={
        <>
          {pack && pack.sales > 0 && (
            <Button variant="danger" className="mr-auto" {...drop.button} disabled={busy} onClick={() => void remove()}>
              หยุดแจกหรือขาย
            </Button>
          )}
          {pack && !pack.sales && (
            <HoldButton size="md" className="mr-auto" busy={drop.busy} error={drop.error} disabled={busy} onConfirm={remove} ask={{ title: "ลบสไตล์ที่แบ่งปัน", text: `“${pack.title}” จะหายไปจากหน้าเทมเพลต เอากลับมาไม่ได้ สไตล์ในบัญชีของคุณยังอยู่`, yes: "ลบ" }}>
              กดค้างเพื่อลบ
            </HoldButton>
          )}
          <Button type="submit" form="pack-form" {...save.button} disabled={busy}>
            {pack ? "บันทึก" : "เผยแพร่"}
          </Button>
        </>
      }
    >
      <form id="pack-form" ref={root} noValidate onSubmit={(e) => void send(e)} className="grid grid-cols-1 gap-5">
        {!pack && (
          <div data-invalid={c.error("style") ? "" : undefined}>
            <p className="text-sm font-medium">สไตล์ไหน</p>
            {mem.data && own.length === 0 ? (
              <p className="mt-1.5 text-sm text-ink-2">
                ยังไม่มีสไตล์ของตัวเอง{" "}
                <Link href="/studio" className="font-medium text-sky-deep hover:text-ink hover:underline">
                  ให้ Edity เรียนจากคลิปของคุณก่อน
                </Link>
              </p>
            ) : (
              <div className="mt-2">
                <Chips
                  single
                  label="สไตล์"
                  options={own.map((s) => [s.id, s.name] as [string, string])}
                  value={[styleId]}
                  onChange={([v]) => {
                    setStyleId(v);
                    const s = own.find((x) => x.id === v);
                    if (s && !title) setTitle(s.name);
                    if (s && !description) setDescription(s.dna.summary);
                  }}
                />
                {c.error("style") && (
                  <p role="alert" className="mt-1 text-sm text-bad">
                    {c.error("style")}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
        <Field label="ชื่อ" {...c.field("title")}>
          <input {...c.input("title")} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} className={inputClass} placeholder="เช่น รีวิวน้ำหอม ตัดช้า โทนอุ่น" />
        </Field>
        <Field label="คลิปที่ได้เป็นแบบไหน" optional>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} maxLength={400} className={areaClass} />
        </Field>
        <Field label="ราคา" hint={`0 คือแจกฟรี หรือ ${STYLE_PACK_PRICE.min} ถึง ${STYLE_PACK_PRICE.max} บาท คุณได้รับ ${100 - FEES.stylePackPct}%`} {...c.field("price")}>
          <NumberInput {...c.input("price")} value={priceText} onChange={setPrice} suffix="บาท" />
        </Field>
        <Clips error={c.error("after")} label="คลิปตัวอย่างที่ตัดด้วยสไตล์นี้" hint={price > 0 ? "จำเป็นเมื่อตั้งราคา คนซื้อดูจากคลิปนี้" : undefined} vids={vids} value={after} onChange={setAfter} />
        {after && <Clips label="คลิปก่อนตัด" hint="ไม่บังคับ ใส่แล้วคนเห็นความต่างชัดขึ้น" vids={vids} value={before} onChange={setBefore} />}
        {pack && <Switch checked={live} onChange={setLive} label="แสดงให้คนอื่นเห็น" />}
        <Problem>{save.error ?? drop.error}</Problem>
      </form>
    </Modal>
  );
}

function Clips({ label, hint, error, vids, value, onChange }: { label: string; hint?: string; error?: string | null; vids: ReturnType<typeof usePages<CreatorVideo>>; value: string; onChange: (url: string) => void }) {
  const clips = vids.data?.items ?? [];
  const { more } = vids;
  return (
    <div>
      <p className="text-sm font-medium">{label}</p>
      {hint && <p className="mt-0.5 text-sm text-ink-2">{hint}</p>}
      {vids.error && !vids.data ? (
        <p role="alert" className="mt-1.5 flex flex-wrap items-center gap-x-3 text-sm text-bad">
          โหลดคลิปไม่ได้ {vids.error}
          <Button variant="line" size="sm" onClick={vids.reload}>
            ลองอีกครั้ง
          </Button>
        </p>
      ) : !vids.data ? (
        <div className="mt-1.5 flex gap-2.5 py-1.5" aria-busy="true" aria-label="กำลังโหลดคลิป">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="aspect-[9/16] w-18 rounded-xl" />
          ))}
        </div>
      ) : clips.length === 0 ? (
        <p className="mt-1.5 text-sm text-ink-2">
          ยังไม่มีคลิปใน{" "}
          <Link href="/hub/videos" className="font-medium text-sky-deep hover:text-ink hover:underline">
            คลังวิดีโอ
          </Link>
        </p>
      ) : (
        <ul className="no-scrollbar -mx-1 mt-1.5 flex gap-2.5 overflow-x-auto px-1 py-1.5">
          {clips.map((v) => (
            <li key={v.id}>
              <button
                type="button"
                aria-pressed={value === v.url}
                aria-label={v.title}
                title={v.title}
                onClick={() => onChange(value === v.url ? "" : v.url)}
                className={cn("block aspect-[9/16] w-18 overflow-hidden rounded-xl bg-n-900 ring-offset-2", value === v.url ? "ring-2 ring-ink" : "opacity-80 hover:opacity-100")}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- poster frame served from the API */}
                {v.thumb ? <img src={v.thumb} alt="" className="h-full w-full object-cover" /> : <video src={`${v.url}#t=0.5`} muted preload="metadata" className="h-full w-full object-cover" />}
              </button>
            </li>
          ))}
          {more.left && (
            <li className="flex shrink-0 items-center px-1">
              <Button variant="line" size="sm" busy={more.busy} onClick={more.load}>
                {more.error ? "โหลดไม่ได้ ลองอีกครั้ง" : `ดูเพิ่ม (${more.shown} จาก ${more.total})`}
              </Button>
            </li>
          )}
        </ul>
      )}
      {error && (
        <p role="alert" className="mt-1 text-sm text-bad">
          {error}
        </p>
      )}
    </div>
  );
}
