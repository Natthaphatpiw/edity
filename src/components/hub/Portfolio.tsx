"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowDown, ArrowUp, ArrowUpRight, Plus, Trash2 } from "lucide-react";
import { api, ApiError } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import { useSession } from "@/lib/api/session";
import { PLATFORMS, type CreatorVideo, type HubProfile, type Platform, type PortfolioItem } from "@/lib/api/types";
import { cn, count } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Facts } from "@/components/ui/Facts";
import { PlatformIcon } from "@/components/ui/Platform";
import { Page, PageHead } from "@/components/workspace/WorkspaceShell";
import { Chips, Empty, Field, inputClass, NumberInput, PicturePicker, SaveNote, focusFirstInvalid } from "@/components/workspace/form";
import { Problem } from "@/components/workspace/Modal";
import { Skeleton } from "@/components/ui/Skeleton";
import { useUndo } from "@/components/ui/Toast";
import { badSite, useChecks } from "@/lib/util/checks";

const MAX_ITEMS = 12;
const entries = <T extends string>(o: Record<T, string>) => Object.entries(o) as [T, string][];

/** older rows have no id */
const keyOf = (it: PortfolioItem) => it.id ?? `${it.title} ${it.url ?? ""} ${it.thumb}`;

type Draft = { title: string; platform: Platform; url: string; views: string; brand: string; thumb: string; videoUrl?: string };
const emptyDraft = (): Draft => ({ title: "", platform: "tiktok", url: "", views: "", brand: "", thumb: "" });

export function Portfolio() {
  const user = useSession((s) => s.user);
  const { data: profile, setData: setProfile, error } = useApi<HubProfile>("/v1/hub/profile");
  const wanted = useSearchParams().get("video");
  const { data: clip } = useApi<{ video: CreatorVideo }>(wanted ? `/v1/hub/videos/${encodeURIComponent(wanted)}` : null);

  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [err, setErr] = useState<string | null>(null);
  const [typed, setDraft] = useState<Draft | null | undefined>(undefined);

  // taken out: not shown, though the server may still have them
  const [gone, setGone] = useState<string[]>([]);
  const { offer, drop } = useUndo();
  const items = (profile?.creator?.portfolio ?? []).filter((x) => !gone.includes(keyOf(x)));
  // "โชว์ในโปรไฟล์" in the library opens this page with the clip already in the form
  const given = clip?.video;
  const draft = typed !== undefined ? typed : given && items.length < MAX_ITEMS && !items.some((x) => x.videoUrl === given.url) ? { ...emptyDraft(), title: given.title.slice(0, 80), thumb: given.thumb ?? "", videoUrl: given.url } : null;

  const c = useChecks({ title: draft && !draft.title.trim() ? "ใส่ชื่อผลงานก่อน" : null, url: draft ? badSite(draft.url) : null });

  /** the whole list goes back each time: it is short, and the order is part of it */
  const put = async (next: PortfolioItem[]) => {
    setProfile(await api<HubProfile>("/v1/hub/portfolio", { method: "PUT", body: { items: next }, keepalive: true }));
  };
  const saveItems = async (next: PortfolioItem[]) => {
    // `next` is without what was just taken out, so this save removes it too
    drop();
    setState("saving");
    setErr(null);
    try {
      await put(next);
      setState("saved");
      return true;
    } catch (e) {
      setGone([]);
      setErr(e instanceof ApiError ? e.message : "บันทึกไม่สำเร็จ ลองอีกครั้ง");
      setState("error");
      return false;
    }
  };
  const takeOut = (it: PortfolioItem) => {
    offer(`เอา “${it.title}” ออกแล้ว`, { commit: () => put(items.filter((x) => x !== it)), back: () => setGone((l) => l.filter((k) => k !== keyOf(it))) });
    setGone((l) => [...l, keyOf(it)]);
  };
  const move = (i: number, d: -1 | 1) => {
    const next = [...items];
    const [x] = next.splice(i, 1);
    next.splice(i + d, 0, x);
    void saveItems(next);
  };
  const addDraft = async () => {
    if (!draft) return;
    const ok = await saveItems([
      { title: draft.title.trim(), platform: draft.platform, views: Number(draft.views) || 0, thumb: draft.thumb, url: draft.url.trim() || undefined, brand: draft.brand.trim() || undefined, videoUrl: draft.videoUrl },
      ...items,
    ]);
    if (!ok) return;
    setDraft(null);
    c.reset();
  };

  if (!user) return null;

  const note = (
    <p className="text-sm leading-relaxed text-ink-2">
      ยังไม่เคยรับงาน? หยิบของที่ใช้จริงมาถ่าย 30 วินาที แล้ว{" "}
      <Link href="/studio" className="font-medium text-sky-deep hover:text-ink hover:underline">
        ให้ Edity ตัดเป็นคลิปโชว์ฝีมือ
      </Link>{" "}
      เก็บเข้าคลังวิดีโอแล้วนำมาโชว์ที่นี่
    </p>
  );
  const add = draft && (
    <Card
      as="form"
      aria-labelledby="add-h"
      className="grid gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        c.showAll();
        if (!c.ok) return focusFirstInvalid(e.currentTarget);
        void addDraft();
      }}
    >
      <h2 id="add-h" className="text-xl font-semibold">
        เพิ่มผลงาน
      </h2>
      <Field label="ชื่อผลงาน" hint="สินค้าและแนวคลิป เช่น รีวิวเซรั่ม 7 วัน" {...c.field("title")}>
        <input {...c.input("title")} autoFocus value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} maxLength={80} className={inputClass} />
      </Field>
      <Field label="แบรนด์ที่ทำให้" optional>
        <input value={draft.brand} onChange={(e) => setDraft({ ...draft, brand: e.target.value })} maxLength={60} className={inputClass} />
      </Field>
      <div>
        <p className="text-sm font-medium">ลงที่ช่องไหน</p>
        <div className="mt-1.5">
          <Chips
            single
            label="ช่องทาง"
            options={entries(PLATFORMS)}
            value={[draft.platform]}
            onChange={(v) => setDraft({ ...draft, platform: v[0] })}
            render={(k, text) => (
              <>
                <PlatformIcon p={k} size={14} decor /> {text}
              </>
            )}
          />
        </div>
      </div>
      <Field label="ลิงก์โพสต์จริง" hint="นายจ้างกดไปดูคลิปและยอดจริงได้" optional {...c.field("url")}>
        <input {...c.input("url")} value={draft.url} onChange={(e) => setDraft({ ...draft, url: e.target.value })} maxLength={300} className={inputClass} placeholder="https://" inputMode="url" autoCapitalize="none" spellCheck={false} />
      </Field>
      <Field label="ยอดดู" optional>
        <NumberInput value={draft.views} onChange={(v) => setDraft({ ...draft, views: v })} suffix="ครั้ง" />
      </Field>
      {draft.videoUrl ? (
        <div className="flex items-center gap-3 rounded-2xl bg-n-100 p-3">
          {draft.thumb && (
            // eslint-disable-next-line @next/next/no-img-element -- the clip's own poster frame, served from the API
            <img src={draft.thumb} alt="" className="aspect-[9/16] w-11 shrink-0 rounded-lg object-cover" />
          )}
          <p className="text-sm text-ink-2">ใช้คลิปจากคลังวิดีโอ นายจ้างกดเล่นได้ในหน้าโปรไฟล์</p>
        </div>
      ) : (
        <div>
          <p className="text-sm font-medium">
            ภาพปก <span className="ml-1 text-xs font-normal text-muted">ไม่บังคับ</span>
          </p>
          <PicturePicker className="mt-1.5" value={draft.thumb} onChange={(v) => setDraft({ ...draft, thumb: v })} userId={user.id} shape="tall" label="ใส่ภาพปก" />
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" busy={state === "saving"}>
          เพิ่มในโปรไฟล์
        </Button>
        <Button type="button" variant="quiet" onClick={() => (setDraft(null), c.reset())}>
          ยกเลิก
        </Button>
      </div>
    </Card>
  );

  return (
    <Page>
      <PageHead title="ผลงานที่โชว์" sub="สิ่งแรกที่นายจ้างเปิดดูในโปรไฟล์และมีเดียคิท ใส่ชิ้นที่ใกล้กับงานที่อยากได้ที่สุดไว้บนสุด" />
      <Problem className="mt-4">{error}</Problem>

      {!profile ? (
        !error && <Skeleton className="mt-5 h-64 rounded-3xl" aria-busy />
      ) : items.length === 0 && !draft ? (
        <Card as="div" className="mt-5">
          <Empty
            plain
            icon="star"
            title="ยังไม่มีผลงานในโปรไฟล์"
            action={
              <Button onClick={() => setDraft(emptyDraft())}>
                <Plus size={17} /> เพิ่มผลงานแรก
              </Button>
            }
          >
            แปะลิงก์คลิปที่เคยลงได้เลย ใส่ 3 ถึง 6 ชิ้นก็พอ
          </Empty>
          <div className="mx-auto max-w-[58ch] border-t border-line-2 pb-2 pt-4 text-center">{note}</div>
        </Card>
      ) : (
        <div className="mt-5 grid grid-cols-[minmax(0,1fr)] items-start gap-4 md:gap-5 @4xl:grid-cols-[minmax(0,1fr)_400px]">
          {/* ---- what shows on the profile, in its order ---- */}
          <Card aria-labelledby="pf-h">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2 id="pf-h" className="text-xl font-semibold">
                ในโปรไฟล์ตอนนี้
              </h2>
              <span className="tnum text-sm text-ink-2">
                {items.length}/{MAX_ITEMS}
              </span>
              <span className="ml-auto">
                <SaveNote state={state} error={err} />
              </span>
            </div>
            {items.length === 0 ? (
              <p className="mt-2 text-ink-2">ยังไม่มีผลงานในโปรไฟล์</p>
            ) : (
              <ol className="mt-2 divide-y divide-line-2">
                {items.map((it, i) => (
                  <li key={keyOf(it)} className="grid grid-cols-[3.75rem_minmax(0,1fr)] items-center gap-x-4 py-3.5 last:pb-0 sm:grid-cols-[3.75rem_minmax(0,1fr)_auto]">
                    <span className="relative grid aspect-[9/16] w-full place-items-center overflow-hidden rounded-xl bg-n-100 text-n-500 max-sm:row-span-2">
                      {it.thumb ? (
                        // eslint-disable-next-line @next/next/no-img-element -- a picture the creator uploaded, served from the API
                        <img src={it.thumb} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <PlatformIcon p={it.platform} size={22} />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="line-clamp-2 font-medium">{it.title}</p>
                      <Facts className="mt-0.5 text-sm text-ink-2">
                        <span className="inline-flex items-center gap-1.5">
                          <PlatformIcon p={it.platform} size={14} decor /> {PLATFORMS[it.platform]}
                        </span>
                        {it.brand || null}
                        {it.views > 0 && <span className="tnum">{count(it.views)} ครั้ง</span>}
                        {it.videoUrl && "เล่นได้ในโปรไฟล์"}
                      </Facts>
                      {it.url && (
                        <a href={it.url} target="_blank" rel="noreferrer" className="-mb-2 inline-flex min-h-11 items-center gap-0.5 text-sm text-sky-deep hover:text-ink hover:underline">
                          ลิงก์โพสต์ <ArrowUpRight size={14} />
                        </a>
                      )}
                    </div>
                    <div className="flex items-center max-sm:col-start-2 max-sm:-ml-3 max-sm:self-end">
                      <IconBtn label={`เลื่อน ${it.title} ขึ้น`} disabled={i === 0 || state === "saving"} onClick={() => move(i, -1)}>
                        <ArrowUp size={18} />
                      </IconBtn>
                      <IconBtn label={`เลื่อน ${it.title} ลง`} disabled={i === items.length - 1 || state === "saving"} onClick={() => move(i, 1)}>
                        <ArrowDown size={18} />
                      </IconBtn>
                      <IconBtn label={`เอา ${it.title} ออกจากโปรไฟล์`} danger disabled={state === "saving"} onClick={() => takeOut(it)}>
                        <Trash2 size={18} />
                      </IconBtn>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Card>

          {/* ---- adding one: on a phone it comes first, where the button was pressed ---- */}
          <div className={cn("min-w-0", draft && "@max-4xl:order-first", !draft && items.length >= MAX_ITEMS && "hidden")}>
            {add || (
              <Card aria-labelledby="more-h">
                <h2 id="more-h" className="text-lg font-semibold">
                  แปะลิงก์คลิปที่เคยลงได้เลย
                </h2>
                <p className="mt-0.5 text-sm text-ink-2">ใส่ 3 ถึง 6 ชิ้นก็พอ</p>
                <Button className="mt-4" onClick={() => setDraft(emptyDraft())}>
                  <Plus size={17} /> เพิ่มผลงาน
                </Button>
                <div className="mt-4 border-t border-line-2 pt-3.5 @max-4xl:hidden">{note}</div>
              </Card>
            )}
          </div>
        </div>
      )}
    </Page>
  );
}

function IconBtn({ label, danger, children, ...rest }: { label: string; danger?: boolean; children: React.ReactNode; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn("grid size-11 place-items-center rounded-full text-ink-2 transition-colors disabled:opacity-30", danger ? "hover:bg-bad-tint hover:text-bad" : "hover:bg-n-100 hover:text-ink")}
      {...rest}
    >
      {children}
    </button>
  );
}
