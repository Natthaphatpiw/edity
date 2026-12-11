"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, ArrowUpRight, Film, Play, Plus, Trash2, Upload, X } from "lucide-react";
import { api, ApiError } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import { uploadVideo } from "@/lib/api/media";
import { useSession } from "@/lib/api/session";
import { PLATFORMS, type CreatorVideo, type HubProfile, type PlanState, type Platform, type PortfolioItem } from "@/lib/api/types";
import { fileSize } from "@/lib/market/labels";
import { baht, clock, cn, count, thDate } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { PlatformIcon } from "@/components/ui/Platform";
import { Page, PageHead } from "@/components/workspace/WorkspaceShell";
import { Chips, Empty, Field, inputClass, NumberInput, PicturePicker, SaveNote } from "@/components/workspace/form";

const MAX_ITEMS = 12;
const VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm"];
const entries = <T extends string>(o: Record<T, string>) => Object.entries(o) as [T, string][];

type Draft = { title: string; platform: Platform; url: string; views: string; brand: string; thumb: string; videoUrl?: string };
const emptyDraft = (): Draft => ({ title: "", platform: "tiktok", url: "", views: "", brand: "", thumb: "" });

export function Portfolio() {
  const user = useSession((s) => s.user);
  const { data: profile, setData: setProfile, error } = useApi<HubProfile>("/v1/hub/profile");
  const { data: vids, setData: setVids } = useApi<{ items: CreatorVideo[] }>("/v1/hub/videos");
  const { data: plan, reload: reloadPlan } = useApi<PlanState>("/v1/hub/plan");

  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [err, setErr] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);

  const items = profile?.creator?.portfolio ?? [];
  const videos = vids?.items ?? [];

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
      <PageHead title="ผลงานและคลังวิดีโอ" sub="ผลงานคือสิ่งแรกที่นายจ้างเปิดดู ใส่ชิ้นที่ใกล้กับงานที่อยากได้ที่สุดไว้บนสุด" />
      {error && <p className="mt-4 text-[14.5px] text-bad">{error}</p>}

      {/* ---- what shows on the profile ---- */}
      <section aria-labelledby="pf-h" className="mt-8">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="pf-h" className="text-[1.15rem] font-bold">
            ผลงานที่โชว์ในโปรไฟล์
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
              แปะลิงก์คลิปที่เคยลงใน TikTok หรือช่องอื่นได้เลย ไม่ต้องอัปโหลดไฟล์ ใส่ 3 ถึง 6 ชิ้นที่ภูมิใจที่สุดก็พอ
            </Empty>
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

      <VideoLibrary
        userId={user.id}
        plan={plan}
        videos={vids ? videos : null}
        shown={new Set(items.map((x) => x.videoUrl).filter(Boolean) as string[])}
        canShow={items.length < MAX_ITEMS && !draft}
        onShow={(v) => setDraft({ ...emptyDraft(), title: v.title, thumb: "", videoUrl: v.url })}
        onChange={(next) => {
          setVids({ items: next });
          reloadPlan();
        }}
        onRemoved={(v) => {
          // the API drops the clip from the profile too
          if (profile?.creator) setProfile({ ...profile, creator: { ...profile.creator, portfolio: items.map((x) => (x.videoUrl === v.url ? { ...x, videoUrl: undefined } : x)) } });
        }}
      />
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

type Job = { name: string; pct: number; error?: string; abort: AbortController };

function VideoLibrary({
  userId,
  plan,
  videos,
  shown,
  canShow,
  onShow,
  onChange,
  onRemoved,
}: {
  userId: string;
  plan: PlanState | null;
  videos: CreatorVideo[] | null;
  shown: Set<string>;
  canShow: boolean;
  onShow: (v: CreatorVideo) => void;
  onChange: (next: CreatorVideo[]) => void;
  onRemoved: (v: CreatorVideo) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [job, setJob] = useState<Job | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const pro = plan?.plan === "pro";
  const proInfo = plan?.plans.pro;
  const left = plan ? Math.max(0, plan.storage.limitBytes - plan.storage.usedBytes) : 0;

  const pick = async (file: File | undefined) => {
    if (input.current) input.current.value = "";
    if (!file || !plan || !videos) return;
    setErr(null);
    // say exactly why before any byte is sent
    if (!VIDEO_TYPES.includes(file.type)) return setErr("ใช้ได้เฉพาะไฟล์ MP4 MOV หรือ WebM");
    if (file.size > plan.plans.pro.maxVideoBytes) return setErr(`ไฟล์นี้ ${fileSize(file.size)} ใหญ่เกินไฟล์ละ ${fileSize(plan.plans.pro.maxVideoBytes)}`);
    if (file.size > left) return setErr(`พื้นที่เหลือ ${fileSize(left)} ไม่พอสำหรับไฟล์ ${fileSize(file.size)} ลบคลิปที่ไม่ใช้ก่อน`);
    const abort = new AbortController();
    const j: Job = { name: file.name, pct: 0, abort };
    setJob(j);
    try {
      const up = await uploadVideo(file, file.name, userId, (pct) => setJob((x) => (x ? { ...x, pct } : x)), abort.signal);
      const { video } = await api<{ video: CreatorVideo }>("/v1/hub/videos", {
        method: "POST",
        body: { ...up, title: file.name.replace(/\.\w+$/, "").slice(0, 100), source: "upload" },
      });
      onChange([video, ...videos]);
      setJob(null);
    } catch (e) {
      if (abort.signal.aborted) return setJob(null);
      setJob(null);
      setErr(e instanceof ApiError || e instanceof Error ? e.message : "อัปโหลดไม่สำเร็จ ลองอีกครั้ง");
    }
  };

  const rename = async (v: CreatorVideo, title: string) => {
    const t = title.trim();
    if (!t || t === v.title || !videos) return;
    onChange(videos.map((x) => (x.id === v.id ? { ...x, title: t } : x)));
    await api(`/v1/hub/videos/${v.id}`, { method: "PATCH", body: { title: t } }).catch(() => onChange(videos));
  };
  const remove = async (v: CreatorVideo) => {
    if (!videos) return;
    setConfirm(null);
    try {
      await api(`/v1/hub/videos/${v.id}`, { method: "DELETE" });
      onChange(videos.filter((x) => x.id !== v.id));
      onRemoved(v);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "ลบไม่สำเร็จ ลองอีกครั้ง");
    }
  };

  return (
    <section aria-labelledby="lib-h" className="mt-14 border-t border-line-2 pt-9">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h2 id="lib-h" className="text-[1.15rem] font-bold">
            คลังวิดีโอ
          </h2>
          <p className="mt-1 max-w-[60ch] text-[14.5px] text-ink-2">เก็บไฟล์คลิปไว้กับ Edity แล้วเลือกชิ้นที่อยากโชว์ให้นายจ้างกดเล่นได้ในหน้าโปรไฟล์ คลิปที่ตัดใน Edity บันทึกมาที่นี่ได้จากหน้าส่งออก</p>
        </div>
        {pro && videos && (
          <div className="ml-auto">
            <Button variant="line" onClick={() => input.current?.click()} disabled={!!job}>
              <Upload size={17} /> อัปโหลดคลิป
            </Button>
          </div>
        )}
      </div>
      <input ref={input} type="file" accept={VIDEO_TYPES.join(",")} className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => void pick(e.target.files?.[0])} />

      {plan && pro && (
        <div className="mt-5 max-w-[420px]">
          <p className="tnum flex justify-between text-[13.5px] text-ink-2">
            <span>
              ใช้ไป {fileSize(plan.storage.usedBytes)} จาก {fileSize(plan.storage.limitBytes)}
            </span>
            <span>{plan.storage.videos} คลิป</span>
          </p>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-n-100" role="meter" aria-label="พื้นที่คลังวิดีโอที่ใช้ไป" aria-valuemin={0} aria-valuemax={plan.storage.limitBytes} aria-valuenow={plan.storage.usedBytes}>
            <div className={cn("h-full rounded-full", left < plan.storage.limitBytes * 0.1 ? "bg-warn" : "bg-ink")} style={{ width: `${Math.min(100, (plan.storage.usedBytes / Math.max(1, plan.storage.limitBytes)) * 100)}%` }} />
          </div>
          <p className="mt-1.5 text-[13px] text-ink-2">ไฟล์ละไม่เกิน {fileSize(plan.plans.pro.maxVideoBytes)} · MP4 MOV WebM</p>
        </div>
      )}

      {plan && !pro && proInfo && (
        <div className="mt-5 rounded-[16px] border border-line p-5 sm:flex sm:items-center sm:gap-6">
          <div className="min-w-0 flex-1">
            <p className="text-[15.5px] font-semibold">คลังวิดีโอเป็นของแพ็กเกจ Pro</p>
            <p className="tnum mt-1 text-[14.5px] text-ink-2">
              {baht(proInfo.priceThb)} ต่อเดือน เก็บคลิปได้ {fileSize(proInfo.storageBytes)} ไฟล์ละไม่เกิน {fileSize(proInfo.maxVideoBytes)} และได้เครดิต AI {proInfo.monthlyCredits} เครดิตทุกเดือน
            </p>
            <p className="mt-1 text-[14px] text-ink-2">
              {videos && videos.length > 0 ? "คลิปที่เก็บไว้ก่อนหน้านี้ยังดูและโชว์ในโปรไฟล์ได้ แต่อัปโหลดเพิ่มไม่ได้" : "ไม่ใช้ Pro ก็โชว์ผลงานได้ด้วยการแปะลิงก์โพสต์ด้านบน"}
            </p>
          </div>
          <ButtonLink href="/hub/plan" variant="line" className="mt-4 shrink-0 sm:mt-0">
            ดูแพ็กเกจ Pro
          </ButtonLink>
        </div>
      )}

      {err && (
        <p role="alert" className="mt-4 text-[14.5px] text-bad">
          {err}
        </p>
      )}

      {job && (
        <div className="mt-5 flex items-center gap-3 rounded-[14px] border border-line px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14.5px] font-medium">{job.name}</p>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-n-100">
              <div className="h-full rounded-full bg-sky-deep transition-[width]" style={{ width: `${job.pct}%` }} />
            </div>
          </div>
          <span className="tnum w-12 shrink-0 text-right text-[14px] text-ink-2">{job.pct}%</span>
          <button type="button" onClick={() => job.abort.abort()} aria-label="ยกเลิกการอัปโหลด" className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] text-ink-2 hover:bg-n-100 hover:text-ink">
            <X size={16} />
          </button>
        </div>
      )}

      {!videos ? (
        <div className="mt-5 h-24 animate-pulse rounded-[16px] bg-n-50" aria-busy />
      ) : videos.length === 0 ? (
        pro && !job ? (
          <div className="mt-5">
            <Empty title="คลังยังว่าง" action={<Button onClick={() => input.current?.click()}><Upload size={17} /> อัปโหลดคลิปแรก</Button>}>
              อัปโหลดไฟล์จากเครื่อง หรือกด “เก็บไว้ใน Creator Hub” ตอนส่งออกคลิปจากหน้าตัดต่อ
            </Empty>
          </div>
        ) : null
      ) : (
        <ul className="mt-5 divide-y divide-line-2 border-y border-line-2">
          {videos.map((v) => (
            <li key={v.id} className="py-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setPlaying(playing === v.id ? null : v.id)}
                  aria-label={playing === v.id ? `ปิดคลิป ${v.title}` : `เล่นคลิป ${v.title}`}
                  aria-expanded={playing === v.id}
                  className="group relative grid aspect-[9/16] w-11 shrink-0 place-items-center overflow-hidden rounded-[8px] bg-n-900 text-white"
                >
                  {v.thumb && (
                    // eslint-disable-next-line @next/next/no-img-element -- a poster frame the browser made at upload, served from the API
                    <img src={v.thumb} alt="" className="absolute inset-0 h-full w-full object-cover opacity-80 group-hover:opacity-60" />
                  )}
                  <Play size={15} className="relative" fill="currentColor" />
                </button>
                <div className="min-w-0 flex-1">
                  <input
                    defaultValue={v.title}
                    key={v.title}
                    onBlur={(e) => void rename(v, e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                    maxLength={100}
                    aria-label="ชื่อคลิป"
                    className="-mx-1.5 w-full truncate rounded-[8px] border border-transparent bg-transparent px-1.5 py-0.5 text-[15px] font-medium outline-none hover:border-line focus:border-sky-deep"
                  />
                  <p className="tnum mt-0.5 flex flex-wrap gap-x-3 text-[13.5px] text-ink-2">
                    {v.duration > 0 && <span>{clock(v.duration)}</span>}
                    <span>{fileSize(v.bytes)}</span>
                    <span>{v.source === "edity" ? "ตัดใน Edity" : "อัปโหลด"}</span>
                    <span>{thDate(v.createdAt)}</span>
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                  {confirm === v.id ? (
                    <>
                      <span className="text-[13.5px] text-ink-2">ลบไฟล์ถาวร?</span>
                      <Button size="sm" variant="danger" onClick={() => void remove(v)}>
                        ลบ
                      </Button>
                      <Button size="sm" variant="quiet" onClick={() => setConfirm(null)}>
                        ไม่ลบ
                      </Button>
                    </>
                  ) : (
                    <>
                      {shown.has(v.url) ? (
                        <span className="px-2 text-[13.5px] text-ink-2">โชว์ในโปรไฟล์อยู่</span>
                      ) : (
                        <Button size="sm" variant="line" disabled={!canShow} onClick={() => onShow(v)}>
                          โชว์ในโปรไฟล์
                        </Button>
                      )}
                      <IconBtn label={`ลบคลิป ${v.title}`} danger onClick={() => setConfirm(v.id)}>
                        <Trash2 size={16} />
                      </IconBtn>
                    </>
                  )}
                </div>
              </div>
              {playing === v.id && (
                <video src={v.url} poster={v.thumb} controls autoPlay playsInline className="mt-3 max-h-[70vh] w-full max-w-[320px] rounded-[12px] bg-n-900" />
              )}
            </li>
          ))}
        </ul>
      )}
      {!pro && videos && videos.length > 0 && (
        <p className="mt-3 text-[13.5px] text-ink-2">
          <Link href="/hub/plan" className="font-medium text-ink underline underline-offset-4">
            กลับมาใช้ Pro
          </Link>{" "}
          เพื่ออัปโหลดเพิ่ม
        </p>
      )}
    </section>
  );
}
