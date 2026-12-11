"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Bookmark, BookmarkCheck, Music2, Upload } from "lucide-react";
import { api, ApiError, signInHref } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import { useSession } from "@/lib/api/session";
import type { Template } from "@/lib/api/types";
import { TEMPLATE_CATEGORIES, type TemplateSpec } from "@/lib/ai/template-spec";
import { MUSIC_LIBRARY } from "@/lib/library/catalog";
import { FILTER_PRESETS, TRANSITION_LABELS } from "@/lib/editor/presets";
import { openTemplateInEditor } from "@/lib/templates/open";
import { isVideo } from "@/lib/studio/intake";
import { baht, cn } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { SampleTag } from "@/components/ui/Marks";
import { TemplateTile } from "./TemplateTile";

type View = Template & { saved?: boolean; owned?: boolean };

export function TemplateDetail() {
  const { id } = useParams<{ id: string }>();
  const { data, error, setData } = useApi<{ template: View; related: Template[] }>(`/v1/templates/${id}`);
  if (error) return <p className="mx-auto max-w-[1100px] px-4 py-16 text-ink-2 sm:px-6">{error}</p>;
  if (!data) return <DetailSkeleton />;
  return <Detail t={data.template} related={data.related} onChange={(t) => setData({ ...data, template: t })} />;
}

export function DetailSkeleton() {
  return (
    <div className="mx-auto grid max-w-[1100px] gap-10 px-4 py-10 sm:px-6 md:grid-cols-[320px_1fr]">
      <div className="aspect-[9/16] animate-pulse rounded-[22px] bg-n-100" />
      <div className="space-y-3">
        <div className="h-9 w-2/3 animate-pulse rounded bg-n-100" />
        <div className="h-5 w-1/2 animate-pulse rounded bg-n-100" />
      </div>
    </div>
  );
}

function Detail({ t, related, onChange }: { t: View; related: Template[]; onChange: (t: View) => void }) {
  const router = useRouter();
  const user = useSession((s) => s.user);
  const files = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<null | "use" | "buy" | "save">(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmBuy, setConfirmBuy] = useState(false);
  const locked = t.price > 0 && !t.owned;

  const use = async (picked: File[]) => {
    setBusy("use");
    setError(null);
    try {
      const { spec } = await api<{ spec: TemplateSpec }>(`/v1/templates/${t.id}/use`, { method: "POST" });
      await openTemplateInEditor(spec, t.title, picked);
      router.push("/editor");
    } catch (e) {
      setError(e instanceof ApiError && e.status === 402 ? "ซื้อเทมเพลตนี้ก่อนจึงจะใช้ได้" : (e as Error).message);
      setBusy(null);
    }
  };
  const buy = async () => {
    setBusy("buy");
    setError(null);
    try {
      const r = await api<{ template: View } | View>(`/v1/templates/${t.id}/purchase`, { method: "POST" });
      onChange({ ...t, ...("template" in r ? r.template : r), owned: true });
      setConfirmBuy(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const save = async () => {
    setBusy("save");
    try {
      const r = await api<{ saved: boolean } | { template: View }>(`/v1/templates/${t.id}/save`, { method: "POST" });
      onChange({ ...t, saved: "saved" in r ? r.saved : r.template.saved });
    } finally {
      setBusy(null);
    }
  };

  const spec = t.spec;
  const song = spec.music !== "none" ? MUSIC_LIBRARY.find((m) => m.id === spec.music) : undefined;
  const starts = spec.slots.map((_, i) => spec.slots.slice(0, i).reduce((a, x) => a + x.duration, 0));

  return (
    <div className="mx-auto max-w-[1100px] px-4 pb-10 pt-8 sm:px-6 md:pt-10">
      <nav aria-label="ตำแหน่ง" className="text-[13px] text-ink-2">
        <Link href="/templates" className="inline-flex min-h-11 items-center hover:text-ink hover:underline md:min-h-8">
          เทมเพลต
        </Link>{" "}
        / {TEMPLATE_CATEGORIES[t.category]}
      </nav>

      <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-8 md:grid-cols-[minmax(0,320px)_minmax(0,1fr)] md:gap-12">
        <div className="mx-auto w-full max-w-[320px]">
          <div className="relative overflow-hidden rounded-[22px] bg-n-900 shadow-object ring-1 ring-ink/80" style={{ aspectRatio: t.aspectRatio === "3:4" ? "3/4" : "9/16" }}>
            {t.previewVideo ? (
              <video src={t.previewVideo} poster={t.cover} autoPlay muted loop playsInline className="h-full w-full object-cover" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={t.cover} alt="" className="h-full w-full object-cover" />
            )}
          </div>
        </div>

        <div className="min-w-0">
          <h1 className="text-[1.9rem] font-bold leading-tight tracking-[-0.01em] md:text-[2.3rem]">{t.title}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] text-ink-2">
            โดย {t.author.handle === "edity" ? "ทีม Edity" : `@${t.author.handle}`}
            {t.source === "community" && <SampleTag />}
            <span aria-hidden>·</span> {t.slotCount} ช่อง {Math.round(t.duration)} วิ
            <span aria-hidden>·</span> {t.aspectRatio}
          </p>
          {t.description && <p className="mt-4 max-w-[60ch] text-[16px] leading-relaxed">{t.description}</p>}

          {/* action */}
          <div className="mt-6 rounded-[18px] border border-line bg-white p-5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="tnum text-[1.6rem] font-bold">{t.price > 0 ? baht(t.price) : "ฟรี"}</span>
              {t.price > 0 && <span className="text-[13px] text-ink-2">{t.owned ? "ซื้อแล้ว ใช้ได้ไม่จำกัด" : "ซื้อครั้งเดียว ใช้ได้ไม่จำกัด"}</span>}
            </div>
            <input
              ref={files}
              type="file"
              accept="video/*,image/*,.mov,.mp4,.m4v,.webm"
              multiple
              hidden
              onChange={(e) => {
                const fs = Array.from(e.target.files ?? []).filter((f) => isVideo(f) || f.type.startsWith("image/"));
                e.target.value = "";
                if (fs.length) void use(fs);
              }}
            />
            {locked ? (
              !user ? (
                <Link href={signInHref(`/templates/${t.id}`)} className="mt-4 inline-flex h-11 items-center rounded-full bg-ink px-5 font-semibold text-white">
                  เข้าสู่ระบบเพื่อซื้อ
                </Link>
              ) : confirmBuy ? (
                <div className="mt-4">
                  <p className="text-[14px] text-ink-2">
                    ยืนยันซื้อ {t.title} ราคา {baht(t.price)} ตอนนี้เป็นการชำระเงินจำลอง ไม่มีการตัดเงินจริง
                  </p>
                  <div className="mt-3 flex gap-2">
                    <Button onClick={() => void buy()} disabled={busy === "buy"}>
                      {busy === "buy" ? "กำลังซื้อ…" : `ยืนยันซื้อ ${baht(t.price)}`}
                    </Button>
                    <Button variant="quiet" onClick={() => setConfirmBuy(false)}>
                      ยังไม่ซื้อ
                    </Button>
                  </div>
                </div>
              ) : (
                <Button className="mt-4" onClick={() => setConfirmBuy(true)}>
                  ซื้อเทมเพลตนี้
                </Button>
              )
            ) : (
              <div className="mt-4 flex flex-wrap gap-2.5">
                <Button onClick={() => files.current?.click()} disabled={!!busy}>
                  <Upload size={16} /> {busy === "use" ? "กำลังเตรียม Editor…" : `เลือกคลิปใส่ ${t.slotCount} ช่อง`}
                </Button>
                <Button variant="line" onClick={() => void use([])} disabled={!!busy}>
                  เปิดใน Editor ก่อน ใส่คลิปทีหลัง
                </Button>
              </div>
            )}
            {!locked && <p className="mt-2.5 text-[13px] text-muted">เลือกหลายไฟล์ได้ คลิปจะเรียงลงช่องตามลำดับ ช่องที่เหลือใส่ต่อใน Editor</p>}
            {error && (
              <p role="alert" className="mt-3 text-[14px] text-bad">
                {error}
              </p>
            )}
            {user && (
              <button type="button" onClick={() => void save()} disabled={busy === "save"} className="mt-2 flex min-h-11 items-center gap-1.5 text-[14px] font-medium text-ink-2 hover:text-ink">
                {t.saved ? <BookmarkCheck size={16} className="text-sky-deep" /> : <Bookmark size={16} />}
                {t.saved ? "บันทึกไว้แล้ว" : "บันทึกไว้ดูทีหลัง"}
              </button>
            )}
          </div>

          {/* storyboard */}
          <h2 className="mt-10 text-[17px] font-semibold">ช่องที่ต้องถ่าย</h2>
          <ol className="mt-4 divide-y divide-line-2 border-y border-line-2">
            {spec.slots.map((s, i) => {
              const from = starts[i];
              const texts = spec.texts.filter((x) => x.slot === i);
              return (
                <li key={i} className="grid grid-cols-[2.2rem_minmax(0,1fr)_auto] gap-3 py-3.5">
                  <span className="tnum text-[1.4rem] font-bold leading-none text-n-400">{i + 1}</span>
                  <span className="min-w-0">
                    <span className="block text-[15px] font-medium">{s.label}</span>
                    <span className="block text-[13px] text-ink-2">{s.hint}</span>
                    {texts.length > 0 && (
                      <span className="mt-1.5 flex flex-wrap gap-1.5">
                        {texts.map((x, j) => (
                          <span key={j} className="rounded-[6px] bg-n-50 px-2 py-0.5 text-[12px] ring-1 ring-line">
                            “{x.text}”
                          </span>
                        ))}
                      </span>
                    )}
                  </span>
                  <span className="tnum text-right text-[13px] text-muted">
                    {from.toFixed(1)}–{(from + s.duration).toFixed(1)} วิ
                    {i > 0 && s.transition !== "none" && <span className="block">{TRANSITION_LABELS[s.transition] ?? s.transition}</span>}
                  </span>
                </li>
              );
            })}
          </ol>
          <dl className="mt-5 grid grid-cols-2 gap-4 text-[14px] sm:grid-cols-3">
            <div>
              <dt className="text-muted">เพลง</dt>
              <dd className="mt-0.5 flex items-center gap-1.5">
                <Music2 size={14} /> {song?.label ?? "ไม่ใส่เพลง"}
              </dd>
            </div>
            <div>
              <dt className="text-muted">โทนสี</dt>
              <dd className="mt-0.5">{FILTER_PRESETS[spec.filterPreset]?.label ?? "ปกติ"}</dd>
            </div>
            <div>
              <dt className="text-muted">เสียงเอฟเฟกต์</dt>
              <dd className="mt-0.5">{spec.sfx.length} จุด</dd>
            </div>
          </dl>
          {t.tags.length > 0 && <p className="mt-5 text-[13px] text-ink-2">{t.tags.map((x) => `#${x}`).join("  ")}</p>}
        </div>
      </div>

      {related.length > 0 && (
        <section className="mt-16 border-t border-line-2 pt-10">
          <h2 className="text-xl font-semibold">เทมเพลตใกล้เคียง</h2>
          <div className={cn("mt-5 grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 md:grid-cols-6")}>
            {related.slice(0, 6).map((r) => (
              <TemplateTile key={r.id} t={r} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
