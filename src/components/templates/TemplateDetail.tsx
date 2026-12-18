"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Bookmark, BookmarkCheck, Upload } from "lucide-react";
import { api, ApiError, outOfCredits, signInHref } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import { useSession } from "@/lib/api/session";
import { useCheckout } from "@/lib/billing/checkout-store";
import type { Template } from "@/lib/api/types";
import { TEMPLATE_CATEGORIES, type TemplateSpec } from "@/lib/ai/template-spec";
import { MUSIC_LIBRARY } from "@/lib/library/catalog";
import { FILTER_PRESETS, TRANSITION_LABELS } from "@/lib/editor/presets";
import { openTemplateInEditor } from "@/lib/templates/open";
import { isVideo } from "@/lib/studio/intake";
import { isSample, onePerKind } from "@/lib/templates/mix";
import { cn } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card, CardHead, Pair } from "@/components/ui/Card";
import { SampleTag } from "@/components/ui/Marks";
import { Page, PageHead } from "@/components/ui/PageHead";
import { SaveBar } from "@/components/ui/SaveBar";
import { Empty } from "@/components/workspace/form";
import { Problem } from "@/components/workspace/Modal";
import { TemplateTile } from "./TemplateTile";
import { Skeleton } from "@/components/ui/Skeleton";
import { sayProblem } from "@/components/ui/Toast";
import { ShareButton } from "@/components/ui/CopyButton";
import { Removed } from "@/components/safety/Removed";
import { SafetyMenu } from "@/components/safety/SafetyMenu";

type View = Template & { saved?: boolean; owned?: boolean };

/** where a shot starts in the clip, "0:06" */
const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;

export function TemplateDetail() {
  const { id } = useParams<{ id: string }>();
  const { data, error, setData } = useApi<{ template: View; related: Template[] }>(`/v1/templates/${id}`);
  if (error)
    return (
      <Page narrow>
        <Empty
          icon="templates"
          title={error}
          action={
            <ButtonLink href="/templates" variant="line">
              ดูเทมเพลตทั้งหมด
            </ButtonLink>
          }
        />
      </Page>
    );
  if (!data) return <DetailSkeleton />;
  return <Detail t={data.template} related={data.related} onChange={(t) => setData({ ...data, template: t })} />;
}

/** clip, shots and the buy card: one above the other on a phone, two columns on a tablet, three on a desk */
const GRID =
  "mt-5 grid grid-cols-[minmax(0,1fr)] items-start gap-4 short:grid-cols-[170px_minmax(0,1fr)] md:grid-cols-[minmax(0,300px)_minmax(0,1fr)] md:gap-5 xl:grid-cols-[340px_minmax(0,1fr)_356px]";
/** as tall as the screen allows on a phone, so the clip is seen whole above the floating bar */
const CLIP = "mx-auto w-full max-w-[min(100%,36dvh)] short:max-w-none md:sticky md:top-28 md:row-span-2 md:max-w-none low:static short:row-span-2 xl:row-span-1";

export function DetailSkeleton() {
  return (
    <Page>
      <Skeleton className="h-11 w-2/3 max-w-96" />
      <Skeleton className="mt-2 h-6 w-1/2 max-w-72 rounded-xl" />
      <div className={GRID} aria-busy>
        <Skeleton className={cn(CLIP, "aspect-[9/16] rounded-3xl")} />
        <Skeleton className="h-72 rounded-3xl xl:order-last" />
        <Skeleton className="h-96 rounded-3xl" />
      </div>
    </Page>
  );
}

function Detail({ t, related, onChange }: { t: View; related: Template[]; onChange: (t: View) => void }) {
  const router = useRouter();
  const user = useSession((s) => s.user);
  const openCheckout = useCheckout((s) => s.openCheckout);
  const files = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<null | "use" | "credits">(null);
  // the bookmark moves at once and goes back if the server says no
  const [asked, setAsked] = useState<boolean | null>(null);
  const saved = asked ?? !!t.saved;
  const [error, setError] = useState<string | null>(null);
  const locked = t.price > 0 && !t.owned;
  const creditCost = t.creditPrice ?? 12;

  const use = async (picked: File[]) => {
    setBusy("use");
    setError(null);
    try {
      const { spec } = await api<{ spec: TemplateSpec }>(`/v1/templates/${t.id}/use`, { method: "POST" });
      await openTemplateInEditor(spec, t.title, picked, t.id);
      router.push("/editor");
    } catch (e) {
      setError(e instanceof ApiError && e.status === 402 ? "ปลดล็อกเทมเพลตนี้ก่อนจึงจะใช้ได้" : (e as Error).message);
      setBusy(null);
    }
  };
  const unlockWithCredits = async () => {
    setBusy("credits");
    setError(null);
    try {
      const r = await api<{ template: View; credits: number }>(`/v1/templates/${t.id}/unlock-credits`, { method: "POST" });
      onChange({ ...t, ...r.template, owned: true });
      void useSession.getState().refreshCredits();
    } catch (e) {
      if (outOfCredits(e)) openCheckout({ kind: "credits", heading: "เติมเครดิต", sub: `ปลดล็อกเทมเพลตนี้ใช้ ${creditCost} เครดิต`, onSuccess: () => void unlockWithCredits() });
      else setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const save = async () => {
    if (asked !== null) return;
    setAsked(!t.saved);
    try {
      const r = await api<{ saved: boolean } | { template: View }>(`/v1/templates/${t.id}/save`, { method: "POST" });
      onChange({ ...t, saved: "saved" in r ? r.saved : r.template.saved });
    } catch (e) {
      sayProblem(`บันทึกเทมเพลตไม่สำเร็จ ${(e as Error).message}`);
    }
    setAsked(null);
  };

  const spec = t.spec;
  const song = spec.music !== "none" ? MUSIC_LIBRARY.find((m) => m.id === spec.music) : undefined;
  const starts = spec.slots.map((_, i) => spec.slots.slice(0, i).reduce((a, x) => a + x.duration, 0));

  const price = t.price > 0 && !t.owned ? `${creditCost} เครดิต` : t.price > 0 ? "ปลดล็อกแล้ว" : "ฟรี";

  /** the one main action; a phone gets it in the bar at the bottom, wider screens in the card */
  const main = (className: string) =>
    !locked ? (
      <Button size="lg" className={className} onClick={() => files.current?.click()} busy={busy === "use"} disabled={!!busy}>
        <Upload size={18} /> {`เลือกคลิปใส่ ${t.slotCount} ช่อง`}
      </Button>
    ) : user ? (
      <Button size="lg" className={className} onClick={() => void unlockWithCredits()} busy={busy === "credits"} disabled={!!busy}>
        {`ปลดล็อกด้วย ${creditCost} เครดิต`}
      </Button>
    ) : (
      <ButtonLink size="lg" href={signInHref(`/templates/${t.id}`)} className={className}>
        เข้าสู่ระบบเพื่อปลดล็อก
      </ButtonLink>
    );

  return (
    <Page>
      <div className="-mt-2 flex items-center justify-between gap-3">
        <nav aria-label="ตำแหน่ง" className="text-sm text-n-700">
          <Link href="/templates" className="inline-flex min-h-11 items-center hover:text-ink hover:underline">
            เทมเพลต
          </Link>{" "}
          / {TEMPLATE_CATEGORIES[t.category]}
        </nav>
        {t.status === "published" && !t.removedAt && (
          <div className="-mr-2 flex">
            <ShareButton icon path={`/templates/${t.id}`} title={t.title} />
            {t.author.handle !== "edity" && t.author.id !== user?.id && <SafetyMenu report={{ target: "template", id: t.id, name: t.title }} reportLabel="รายงานเทมเพลตนี้" />}
          </div>
        )}
      </div>
      <PageHead title={t.title} sub={t.description} />
      {t.removedAt && <Removed what="template" className="mt-4" />}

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

      <div className={GRID}>
        <div className={CLIP}>
          <div className="overflow-hidden rounded-3xl bg-n-900 shadow-object" style={{ aspectRatio: t.aspectRatio === "3:4" ? "3/4" : "9/16" }}>
            {t.previewVideo ? (
              <video src={t.previewVideo} poster={t.cover} autoPlay muted loop playsInline className="h-full w-full object-cover" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={t.cover} alt="" className="h-full w-full object-cover" />
            )}
          </div>
        </div>

        {/* what it costs, what is in it, and the way to use it */}
        <Card as="aside" className="xl:sticky xl:top-28 xl:order-last low:static" aria-label="ใช้เทมเพลตนี้">
          <div className="flex items-baseline justify-between gap-3">
            <span className="tnum text-2xl font-semibold">{price}</span>
            {t.price > 0 && <span className="text-right text-sm text-ink-2">{t.owned ? "ใช้ได้ไม่จำกัด" : "ปลดล็อกครั้งเดียว ใช้ได้ตลอด"}</span>}
          </div>

          <div className="mt-4 grid gap-2.5">
            {main("w-full max-md:hidden short:!inline-flex")}
            {!locked && (
              <Button variant="line" className="w-full !px-3" onClick={() => void use([])} disabled={!!busy}>
                เปิดใน Editor ก่อน ใส่คลิปทีหลัง
              </Button>
            )}
          </div>
          {locked && user && (
            <p className="mt-2.5 text-sm text-ink-2">
              หรือ{" "}
              <button
                type="button"
                onClick={() => openCheckout({ kind: "pro_plan", heading: "Edity Pro", sub: "ใช้เทมเพลตได้ทุกชิ้น", onSuccess: () => onChange({ ...t, owned: true }) })}
                className="min-h-9 font-medium text-sky-deep hover:text-ink hover:underline pointer-coarse:min-h-11"
              >
                สมัคร Pro
              </button>{" "}
              แล้วใช้ได้ทุกเทมเพลต
            </p>
          )}
          {!locked && <p className="mt-3 text-sm text-ink-2">เลือกหลายไฟล์ได้ คลิปจะเรียงลงช่องตามลำดับ ช่องที่เหลือใส่ต่อใน Editor</p>}
          {error && <Problem className="mt-3">{error}</Problem>}

          <dl className="mt-4 border-t border-line-2 pt-2">
            <Pair name="โดย">
              <span className="inline-flex items-center gap-2">
                {t.author.handle === "edity" ? "ทีม Edity" : `@${t.author.handle}`} {isSample(t) && <SampleTag />}
              </span>
            </Pair>
            <Pair name="ความยาว">{`${t.slotCount} ช่อง ${Math.round(t.duration)} วินาที`}</Pair>
            <Pair name="สัดส่วน">{t.aspectRatio === "3:4" ? "แนวตั้ง 3:4" : "แนวตั้ง 9:16"}</Pair>
            <Pair name="เพลง">{song?.label ?? "ไม่ใส่เพลง"}</Pair>
            <Pair name="โทนสี">{FILTER_PRESETS[spec.filterPreset]?.label ?? "ปกติ"}</Pair>
            <Pair name="เสียงเอฟเฟกต์">{spec.sfx.length} จุด</Pair>
          </dl>
          {t.tags.length > 0 && <p className="mt-2 text-sm text-ink-2">{t.tags.map((x) => `#${x}`).join("  ")}</p>}

          {user && (
            <Button variant="quiet" size="sm" onClick={() => void save()} aria-pressed={saved} className="-mx-2 mt-3 !px-3">
              {saved ? <BookmarkCheck size={17} className="text-sky-deep" /> : <Bookmark size={17} />}
              {saved ? "บันทึกไว้แล้ว" : "บันทึกไว้ดูทีหลัง"}
            </Button>
          )}
        </Card>

        <Card aria-labelledby="shots-h">
          <CardHead id="shots-h" title="ช่องที่ต้องถ่าย" />
          <ol className="mt-2 divide-y divide-line-2">
            {spec.slots.map((s, i) => {
              const texts = spec.texts.filter((x) => x.slot === i);
              return (
                <li key={i} className="grid grid-cols-[2.5rem_minmax(0,1fr)_auto] gap-3 py-3.5">
                  <span className="tnum pt-0.5 text-sm text-ink-2">{clock(starts[i])}</span>
                  <span className="min-w-0">
                    <span className="block font-medium">{s.label}</span>
                    <span className="block text-sm text-ink-2">{s.hint}</span>
                    {texts.length > 0 && (
                      <span className="mt-2 flex flex-wrap gap-1.5">
                        {texts.map((x, j) => (
                          <span key={j} className="rounded-lg bg-n-100 px-2.5 py-1 text-sm">
                            “{x.text}”
                          </span>
                        ))}
                      </span>
                    )}
                  </span>
                  <span className="tnum pt-0.5 text-right text-sm text-ink-2">
                    {s.duration.toFixed(1)} วิ
                    {i > 0 && s.transition !== "none" && <span className="block">{TRANSITION_LABELS[s.transition] ?? s.transition}</span>}
                  </span>
                </li>
              );
            })}
          </ol>
        </Card>
      </div>

      {related.length > 0 && (
        <section className="mt-9" aria-labelledby="related-h">
          <h2 id="related-h" className="text-xl font-semibold">
            เทมเพลตใกล้เคียง
          </h2>
          <div className="no-scrollbar -mx-4 mt-3 flex snap-x scroll-px-4 gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-y-6 sm:overflow-visible sm:px-0 lg:grid-cols-6">
            {onePerKind(related, 6).map((r) => (
              <TemplateTile key={r.id} t={r} className="w-[38vw] shrink-0 snap-start sm:w-auto" />
            ))}
          </div>
        </section>
      )}

      <SaveBar className="mt-6 !flex-nowrap !rounded-full !py-2 !pl-5 !pr-2 md:hidden short:hidden">
        <span className="tnum min-w-0 font-semibold leading-tight">{price}</span>
        {main("ml-auto !h-12 !px-5")}
      </SaveBar>
    </Page>
  );
}
