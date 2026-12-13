"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowDown, ArrowUp, ArrowUpRight, Film, Plus, Trash2 } from "lucide-react";
import { api, ApiError } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import { useSession } from "@/lib/api/session";
import { PLATFORMS, type CreatorVideo, type HubProfile, type Platform, type PortfolioItem } from "@/lib/api/types";
import { cn, count } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { PlatformIcon } from "@/components/ui/Platform";
import { Page, PageHead } from "@/components/workspace/WorkspaceShell";
import { Chips, Empty, Field, inputClass, NumberInput, PicturePicker, SaveNote } from "@/components/workspace/form";

const MAX_ITEMS = 12;
const entries = <T extends string>(o: Record<T, string>) => Object.entries(o) as [T, string][];

type Draft = { title: string; platform: Platform; url: string; views: string; brand: string; thumb: string; videoUrl?: string };
const emptyDraft = (): Draft => ({ title: "", platform: "tiktok", url: "", views: "", brand: "", thumb: "" });

export function Portfolio() {
  const user = useSession((s) => s.user);
  const { data: profile, setData: setProfile, error } = useApi<HubProfile>("/v1/hub/profile");
  const { data: vids } = useApi<{ items: CreatorVideo[] }>("/v1/hub/videos");
  const wanted = useSearchParams().get("video");

  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [err, setErr] = useState<string | null>(null);
  const [typed, setDraft] = useState<Draft | null | undefined>(undefined);

  const items = profile?.creator?.portfolio ?? [];
  const videos = vids?.items ?? [];
  // "โชว์ในโปรไฟล์" in the library opens this page with the clip already in the form
  const given = videos.find((v) => v.id === wanted);
  const draft = typed !== undefined ? typed : given && items.length < MAX_ITEMS && !items.some((x) => x.videoUrl === given.url) ? { ...emptyDraft(), title: given.title.slice(0, 80), thumb: given.thumb ?? "", videoUrl: given.url } : null;

  /** the whole list goes back each time: it is short, and the order is part of it */
  const saveItems = async (next: PortfolioItem[]) => {
    setState("saving");
    setErr(null);
    try {
      setProfile(await api<HubProfile>("/v1/hub/portfolio", { method: "PUT", body: { items: next } }));
      setState("saved");
      return true;
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "บันทึกไม่สำเร็จ ลองอีกครั้ง");
      setState("error");
      return false;
    }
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
    if (ok) setDraft(null);
  };

  if (!user) return null;

  return (
    <Page>
      <PageHead title="ผลงานที่โชว์" sub="สิ่งแรกที่นายจ้างเปิดดูในโปรไฟล์และมีเดียคิท ใส่ชิ้นที่ใกล้กับงานที่อยากได้ที่สุดไว้บนสุด" />
      {error && <p className="mt-4 text-[14.5px] text-bad">{error}</p>}

      {/* ---- what shows on the profile ---- */}
      <section aria-labelledby="pf-h" className="mt-8">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="pf-h" className="text-[1.15rem] font-bold">
            ในโปรไฟล์ตอนนี้
          </h2>
          <span className="tnum text-[13.5px] text-ink-2">
            {items.length}/{MAX_ITEMS}
          </span>
          <SaveNote state={state} error={err} />
          {!draft && items.length > 0 && items.length < MAX_ITEMS && (
            <Button size="sm" className="ml-auto" onClick={() => setDraft(emptyDraft())}>
              <Plus size={16} /> เพิ่มผลงาน
            </Button>
          )}
        </div>

        {draft && (
          <form
            className="mt-4 grid gap-4 rounded-[16px] border border-line p-4 sm:p-5"
            onSubmit={(e) => {
              e.preventDefault();
              void addDraft();
            }}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="ชื่อผลงาน" hint="สินค้าและแนวคลิป เช่น รีวิวเซรั่ม 7 วัน">
                <input autoFocus value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} maxLength={80} className={inputClass} />
              </Field>
              <Field label="แบรนด์ที่ทำให้" optional>
                <input value={draft.brand} onChange={(e) => setDraft({ ...draft, brand: e.target.value })} maxLength={60} className={inputClass} />
              </Field>
            </div>
            <div>
              <p className="text-[14px] font-semibold">ลงที่ช่องไหน</p>
              <div className="mt-2">
                <Chips
                  single
                  label="ช่องทาง"
                  options={entries(PLATFORMS)}
                  value={[draft.platform]}
                  onChange={(v) => setDraft({ ...draft, platform: v[0] })}
                  render={(k, text) => (
                    <>
                      <PlatformIcon p={k} size={14} /> {text}
                    </>
                  )}
                />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_190px]">
              <Field label="ลิงก์โพสต์จริง" hint="นายจ้างกดไปดูคลิปและยอดจริงได้" optional>
                <input value={draft.url} onChange={(e) => setDraft({ ...draft, url: e.target.value })} maxLength={300} className={inputClass} placeholder="https://" inputMode="url" autoCapitalize="none" spellCheck={false} />
              </Field>
              <Field label="ยอดดู" optional>
                <NumberInput value={draft.views} onChange={(v) => setDraft({ ...draft, views: v })} suffix="ครั้ง" />
              </Field>
            </div>
            {draft.videoUrl ? (
              <p className="flex items-center gap-2 text-[14px] text-ink-2">
                <Film size={16} /> ใช้คลิปจากคลังวิดีโอ นายจ้างกดเล่นได้ในหน้าโปรไฟล์
              </p>
            ) : (
              <div>
                <p className="text-[14px] font-semibold">
                  ภาพปก <span className="ml-1 text-[12.5px] font-normal text-muted">ไม่บังคับ</span>
                </p>
                <PicturePicker className="mt-2" value={draft.thumb} onChange={(v) => setDraft({ ...draft, thumb: v })} userId={user.id} shape="tall" label="ใส่ภาพปก" />
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Button type="submit" disabled={state === "saving" || !draft.title.trim()}>
                เพิ่มในโปรไฟล์
              </Button>
              <Button type="button" variant="quiet" onClick={() => setDraft(null)}>
                ยกเลิก
              </Button>
            </div>
          </form>
        )}

        {!profile ? (
          <div className="mt-4 h-28 animate-pulse rounded-[16px] bg-n-50" aria-busy />
        ) : items.length === 0 && !draft ? (
          <div className="mt-4">
            <Empty title="ยังไม่มีผลงานในโปรไฟล์" action={<Button onClick={() => setDraft(emptyDraft())}><Plus size={17} /> เพิ่มผลงานแรก</Button>}>
              แปะลิงก์คลิปที่เคยลงได้เลย ใส่ 3 ถึง 6 ชิ้นก็พอ
            </Empty>
            <p className="mx-auto mt-4 max-w-[56ch] text-center text-[14px] leading-relaxed text-ink-2">
              ยังไม่เคยรับงาน? หยิบของที่ใช้จริงมาถ่าย 30 วินาที แล้ว
              <Link href="/studio" className="mx-1 font-medium text-sky-deep underline-offset-4 hover:underline">
                ให้ Edity ตัดเป็นคลิปโชว์ฝีมือ
              </Link>
              เก็บเข้าคลังวิดีโอแล้วนำมาโชว์ที่นี่
            </p>
          </div>
        ) : (
          <ol className="mt-3 divide-y divide-line-2 border-y border-line-2">
            {items.map((it, i) => (
              <li key={it.id ?? i} className="flex items-center gap-3 py-3">
                <span className="relative grid aspect-[9/16] w-11 shrink-0 place-items-center overflow-hidden rounded-[8px] bg-n-100 text-n-500">
                  {it.thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element -- a picture the creator uploaded, served from the API
                    <img src={it.thumb} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <PlatformIcon p={it.platform} size={18} />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-medium">{it.title}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[13.5px] text-ink-2">
                    <span className="inline-flex items-center gap-1">
                      <PlatformIcon p={it.platform} size={13} /> {PLATFORMS[it.platform]}
                    </span>
                    {it.brand && <span>{it.brand}</span>}
                    {it.views > 0 && <span className="tnum">{count(it.views)} ครั้ง</span>}
                    {it.videoUrl && <span>เล่นได้ในโปรไฟล์</span>}
                    {it.url && (
                      <a href={it.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-sky-deep hover:underline">
                        ลิงก์โพสต์ <ArrowUpRight size={13} />
                      </a>
                    )}
                  </p>
                </div>
                <div className="flex shrink-0 items-center">
                  <IconBtn label={`เลื่อน ${it.title} ขึ้น`} disabled={i === 0 || state === "saving"} onClick={() => move(i, -1)}>
                    <ArrowUp size={16} />
                  </IconBtn>
                  <IconBtn label={`เลื่อน ${it.title} ลง`} disabled={i === items.length - 1 || state === "saving"} onClick={() => move(i, 1)}>
                    <ArrowDown size={16} />
                  </IconBtn>
                  <IconBtn label={`เอา ${it.title} ออกจากโปรไฟล์`} danger disabled={state === "saving"} onClick={() => void saveItems(items.filter((_, j) => j !== i))}>
                    <Trash2 size={16} />
                  </IconBtn>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

    </Page>
  );
}

function IconBtn({ label, danger, children, ...rest }: { label: string; danger?: boolean; children: React.ReactNode; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn("grid h-10 w-10 place-items-center rounded-[10px] text-ink-2 transition-colors hover:bg-n-100 disabled:opacity-30", danger ? "hover:text-bad" : "hover:text-ink")}
      {...rest}
    >
      {children}
    </button>
  );
}
