"use client";

/** What the public page shows and how it looks, with the page itself next to it as it changes. */
import { useMemo, useState } from "react";
import { Check } from "lucide-react";
import { api } from "@/lib/api/client";
import type { MediaKitConfig, PublicMediaKit, Service } from "@/lib/api/types";
import { cn } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { SaveBar } from "@/components/ui/SaveBar";
import { Chips, Field, Group, inputClass, SaveNote, Switch } from "@/components/workspace/form";
import { KIT_DEFAULT, KitPage, THEMES } from "./KitPage";

const ACCENTS = ["#1E7FC2", "#16191D", "#2F7D32", "#C2410C", "#BE185D", "#6D4AA8"];
const MAX_CLIPS = 6;

export function KitDesign({ kit, services, onSaved }: { kit: PublicMediaKit; services: Service[]; onSaved: () => void }) {
  const cr = kit.creator;
  const [cfg, setCfg] = useState<MediaKitConfig>({ ...KIT_DEFAULT, ...(cr.mediaKit ?? {}) });
  const [saved, setSaved] = useState(() => JSON.stringify(cfg));
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [err, setErr] = useState<string | null>(null);
  const dirty = JSON.stringify(cfg) !== saved;
  const set = (p: Partial<MediaKitConfig>) => {
    setCfg((x) => ({ ...x, ...p }));
    setState("idle");
  };

  const clips = cr.portfolio.filter((p) => !!p.id);
  const featured = cfg.featuredIds.filter((x) => clips.some((c) => c.id === x));
  const toggle = (id: string) => set({ featuredIds: featured.includes(id) ? featured.filter((x) => x !== id) : [...featured, id].slice(0, MAX_CLIPS) });

  /** the page as it would come back from the server with these choices */
  const shown = useMemo<PublicMediaKit>(() => {
    const typed = cr.platforms.filter((p) => p.avgViews > 0);
    const own = kit.avgViewsFrom !== "none";
    const avg = own ? kit.avgViewsComputed : typed.length ? Math.round(typed.reduce((s, p) => s + p.avgViews, 0) / typed.length) : 0;
    const picked = cfg.featuredIds.map((x) => cr.portfolio.find((p) => p.id === x)).filter((p) => !!p);
    return {
      ...kit,
      creator: { ...cr, mediaKit: cfg },
      services: cfg.showRateCard ? services.filter((s) => s.status === "published" && !s.removedAt).map((s) => ({ ...s, creator: cr, startingPrice: Math.min(...s.packages.map((p) => p.price)) })) : [],
      avgViewsComputed: cfg.showStats ? avg : 0,
      avgViewsFrom: !cfg.showStats || !avg ? "none" : own ? kit.avgViewsFrom : "platforms",
      totalFollowers: cfg.showStats ? cr.platforms.reduce((s, p) => s + (p.followers || 0), 0) : 0,
      topClips: picked.length ? picked : [...cr.portfolio].sort((a, b) => (b.views || 0) - (a.views || 0)).slice(0, MAX_CLIPS),
    };
  }, [kit, cr, cfg, services]);

  const save = async () => {
    setState("saving");
    setErr(null);
    try {
      const { mediaKit } = await api<{ mediaKit: MediaKitConfig }>("/v1/mediakit/hub/config", { method: "PUT", body: { ...cfg, featuredIds: featured } });
      setCfg(mediaKit);
      setSaved(JSON.stringify(mediaKit));
      setState("saved");
      onSaved();
    } catch (e) {
      setErr((e as Error).message);
      setState("error");
    }
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:gap-5 @4xl:grid-cols-[minmax(0,1fr)_390px]">
      <form
        className="min-w-0"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <Group title="สิ่งที่แสดง" sub="ชื่อ รูป แนะนำตัว และช่องทาง มาจากโปรไฟล์ของคุณ">
          <Field label="ประโยคใต้ชื่อ" hint={cr.tagline ? `ไม่ใส่จะใช้คำโปรยในโปรไฟล์: ${cr.tagline}` : "บอกแบรนด์ว่าคุณทำคลิปแนวไหนให้ใครดู"} count={`${cfg.headline.length}/120`} optional>
            <input value={cfg.headline} onChange={(e) => set({ headline: e.target.value })} maxLength={120} className={inputClass} />
          </Field>
          <Switch checked={cfg.showStats} onChange={(v) => set({ showStats: v })} label="ผู้ติดตามและยอดดูเฉลี่ย" sub="เมื่อโพสต์จากแพลนเนอร์มียอดดูครบ 3 คลิป ยอดดูเฉลี่ยจะคิดจากโพสต์จริงแทนตัวเลขในโปรไฟล์" />
          <Switch checked={cfg.showRateCard} onChange={(v) => set({ showRateCard: v })} label="เรตการ์ด" sub="ดึงจากบริการที่เปิดขายอยู่" />
          {cfg.showRateCard && !shown.services.length && (
            <p className="-mt-3 text-sm text-ink-2">
              ยังไม่มีบริการที่เปิดขาย{" "}
              <ButtonLink href="/hub/services" variant="quiet" size="sm">
                ไปตั้งราคา
              </ButtonLink>
            </p>
          )}
          <Switch checked={cfg.showInquiry} onChange={(v) => set({ showInquiry: v })} label="ปุ่มขอใบเสนอราคา" sub="แบรนด์ฝากชื่อและช่องทางติดต่อไว้ แล้วขึ้นเป็นงานใหม่ในแพลนเนอร์ของคุณ" />
        </Group>

        <Group title="คลิปที่อยากให้เห็นก่อน" sub={`เลือกได้ ${MAX_CLIPS} คลิป ตามลำดับที่กด ถ้าไม่เลือก จะใช้คลิปที่ยอดดูสูงสุด`}>
          {clips.length === 0 ? (
            <p className="text-sm text-ink-2">
              ยังไม่มีผลงาน{" "}
              <ButtonLink href="/hub/portfolio" variant="line" size="sm">
                เพิ่มผลงาน
              </ButtonLink>
            </p>
          ) : (
            <ul className="grid grid-cols-3 gap-3 sm:grid-cols-5">
              {clips.map((c) => {
                const n = featured.indexOf(c.id!) + 1;
                const full = !n && featured.length >= MAX_CLIPS;
                return (
                  <li key={c.id}>
                    <button type="button" aria-pressed={n > 0} disabled={full} onClick={() => toggle(c.id!)} className="block w-full text-left disabled:opacity-45">
                      <span className={cn("relative block aspect-[9/16] overflow-hidden rounded-2xl bg-n-800 outline-2 outline-offset-2", n > 0 ? "outline outline-ink" : "outline-transparent")}>
                        {c.thumb ? (
                          // eslint-disable-next-line @next/next/no-img-element -- a picture the creator uploaded, served from the API
                          <img src={c.thumb} alt="" loading="lazy" className="size-full object-cover" />
                        ) : (
                          <span className="absolute inset-x-2 top-1/2 line-clamp-4 -translate-y-1/2 text-center text-xs text-white">{c.title}</span>
                        )}
                        {n > 0 && <span className="tnum absolute left-2 top-2 grid size-6 place-items-center rounded-full bg-ink text-sm font-semibold text-white ring-2 ring-white">{n}</span>}
                      </span>
                      <span className="mt-2 line-clamp-2 block text-sm">{c.title}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <div>
            <p className="text-sm font-medium">การวางคลิป</p>
            <div className="mt-2">
              <Chips
                single
                label="การวางคลิป"
                options={[
                  ["grid", "เท่ากันทุกคลิป"],
                  ["spotlight", "คลิปแรกใหญ่"],
                ] as const}
                value={[cfg.layout]}
                onChange={(v) => set({ layout: v[0] })}
              />
            </div>
          </div>
        </Group>

        <Group title="สีของหน้า">
          <div role="radiogroup" aria-label="พื้นหน้า" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(Object.keys(THEMES) as MediaKitConfig["theme"][]).map((k) => {
              const on = cfg.theme === k;
              const v = THEMES[k].vars;
              return (
                <button key={k} type="button" role="radio" aria-checked={on} onClick={() => set({ theme: k })} className={cn("rounded-2xl border-[1.5px] bg-white p-2 text-left text-sm transition-[border-color,box-shadow]", on ? "border-ink" : "border-line shadow-note hover:border-n-300")}>
                  {/* the page in small: its sky, one card, a name and the button */}
                  <span aria-hidden className="block rounded-xl border px-2.5 pb-2.5 pt-3.5" style={{ background: `linear-gradient(180deg, color-mix(in srgb, ${cfg.accent} 38%, ${v["--k-bg"]}), ${v["--k-bg"]} 75%)`, borderColor: v["--k-line"] }}>
                    <span className="block rounded-lg p-2.5" style={{ background: v["--k-fill"], boxShadow: `0 0 0 1px ${v["--k-line"]}` }}>
                      <span className="block h-1.5 w-2/3 rounded-full" style={{ background: v["--k-ink"] }} />
                      <span className="mt-2.5 block h-3.5 rounded-full" style={{ background: cfg.accent }} />
                    </span>
                  </span>
                  <span className="mt-2 flex items-center justify-between gap-1 px-1 pb-0.5 font-medium">
                    {THEMES[k].name}
                    {on && (
                      <span aria-hidden className="grid size-5 place-items-center rounded-full bg-ink text-white">
                        <Check size={12} strokeWidth={3} />
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
          <div>
            <p className="text-sm font-medium">สีปุ่ม</p>
            <div className="mt-2 flex flex-wrap items-center gap-2.5">
              {ACCENTS.map((a) => (
                <button
                  key={a}
                  type="button"
                  aria-label={`สี ${a}`}
                  aria-pressed={cfg.accent.toLowerCase() === a.toLowerCase()}
                  onClick={() => set({ accent: a })}
                  className={cn("size-11 rounded-full border-[3px] border-white outline-2", cfg.accent.toLowerCase() === a.toLowerCase() ? "outline outline-ink" : "outline-transparent")}
                  style={{ background: a }}
                />
              ))}
              <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-raise px-3.5 text-sm transition-colors hover:bg-raise-hover has-focus-visible:outline-2 has-focus-visible:outline-ink">
                <input type="color" value={cfg.accent} onChange={(e) => set({ accent: e.target.value })} className="size-6 cursor-pointer rounded-full border-0 bg-transparent p-0" />
                เลือกเอง
              </label>
            </div>
          </div>
        </Group>

        <SaveBar stick={dirty} className="mt-5">
          <Button type="submit" disabled={state === "saving" || !dirty}>
            บันทึก
          </Button>
          <SaveNote state={dirty && state === "saved" ? "idle" : state} error={err} />
          {dirty && state === "idle" && <span className="text-sm text-ink-2">หน้าจริงยังไม่เปลี่ยนจนกว่าจะบันทึก</span>}
        </SaveBar>
      </form>

      <aside aria-label="ตัวอย่างหน้า" className="min-w-0">
        <div className="card @4xl:sticky @4xl:top-28 low:static">
          <p className="text-xl font-semibold">ตัวอย่างบนมือถือ</p>
          <div className="mt-3 h-[min(680px,70vh)] overflow-y-auto overscroll-contain rounded-2xl bg-white shadow-[0_0_0_1px_var(--line)]" tabIndex={0} role="group" aria-label="เลื่อนดูตัวอย่าง">
            <KitPage kit={shown} preview />
          </div>
        </div>
      </aside>
    </div>
  );
}
