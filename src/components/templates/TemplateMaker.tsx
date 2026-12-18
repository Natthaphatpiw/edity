"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { Plus, RotateCcw } from "lucide-react";
import { api, signInHref } from "@/lib/api/client";
import { runAI } from "@/lib/api/ai";
import { dropMade, getMade, heldTool, putMade } from "@/lib/ai/held-tools";
import { useSession } from "@/lib/api/session";
import type { Template } from "@/lib/api/types";
import { TEMPLATE_CATEGORIES, type TemplateSpec } from "@/lib/ai/template-spec";
import { MUSIC_LIBRARY } from "@/lib/library/catalog";
import { FILTER_PRESETS } from "@/lib/editor/presets";
import { drawCover, drawPlaceholder } from "@/lib/templates/compile";
import { openTemplateInEditor } from "@/lib/templates/open";
import { cn } from "@/lib/util/format";
import { MayClose, ToolStopped } from "@/components/ai/HeldTool";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card, CardHead } from "@/components/ui/Card";
import { Facts } from "@/components/ui/Facts";
import { SampleTag } from "@/components/ui/Marks";
import { Page, PageHead } from "@/components/ui/PageHead";
import { Segmented } from "@/components/ui/Pick";
import { areaClass, Field, inputClass } from "@/components/workspace/form";
import { Problem } from "@/components/workspace/Modal";

const IDEAS = [
  "รีวิวลิป 3 เฉด สายน่ารัก จังหวะเร็ว จบด้วยชวนกดตะกร้า",
  "พาเที่ยวคาเฟ่ 1 ร้าน เปิดด้วยหน้าร้าน ปิดด้วยเมนูเด็ด",
  "ก่อน-หลังใช้สกินแคร์ 7 วัน เน้นผลลัพธ์",
  "แกะกล่องแกดเจ็ต โชว์ 3 ฟีเจอร์ ราคาตอนท้าย",
];

const LENGTHS = [
  ["15", "15 วิ"],
  ["20", "20 วิ"],
  ["30", "30 วิ"],
  ["45", "45 วิ"],
] as const;

/** what comes back for the first idea above, by the second each shot starts */
const SAMPLE = [
  ["ฮุก ยิ้มถือลิปทั้ง 3 แท่ง", "“3 สีนี้ ทาแล้วหน้าสว่าง”", "0:00"],
  ["สวอชสีที่ 1 บนแขน", "ชื่อสีและราคา", "0:02"],
  ["สวอชสีที่ 2", "ชื่อสี", "0:04"],
  ["สวอชสีที่ 3", "ชื่อสี", "0:06"],
  ["ทาจริง เทียบ 3 สี", "“ชอบสีไหน คอมเมนต์เลย”", "0:09"],
  ["ชี้ตะกร้า", "“กดตะกร้าด้านล่าง”", "0:12"],
];

/** any price above zero makes a template premium; what it costs in credits is set by the server */
const PREMIUM = 1;

interface Ask {
  prompt: string;
  aspectRatio: "9:16" | "3:4";
  seconds: number;
  /** the template to change */
  base?: TemplateSpec;
  /** the idea the first one was made from, for the field */
  idea: string;
}
/** the template that came out. Kept on this device until it is published, saved or cleared */
interface MadeTemplate {
  spec: TemplateSpec;
  title: string;
  desc: string;
  premium: boolean;
  idea: string;
  aspectRatio: "9:16" | "3:4";
  seconds: number;
}
const MADE = "template";
const templates = heldTool<Ask, MadeTemplate>("template", async ({ idea, ...ask }, t) => {
  const { spec } = await runAI<{ spec: TemplateSpec }>("template", { ...ask }, t.signal, "template", t.log ?? null);
  const before = ask.base && (await getMade<MadeTemplate>(MADE));
  const made: MadeTemplate = { spec, title: spec.title, desc: spec.description, premium: before ? before.premium : false, idea, aspectRatio: ask.aspectRatio, seconds: ask.seconds };
  await putMade(MADE, made);
  return made;
});

export function TemplateMaker() {
  const router = useRouter();
  const params = useSearchParams();
  const user = useSession((s) => s.user);
  const [idea, setIdea] = useState(params.get("idea") ?? "");
  const [aspect, setAspect] = useState<"9:16" | "3:4">("9:16");
  const [seconds, setSeconds] = useState(20);
  const [made, setMade] = useState<MadeTemplate | null>(null);
  const [tweak, setTweak] = useState("");
  const going = templates.useGoing();
  const stopped = templates.useStopped();
  const [own, setOwn] = useState<"idle" | "opening" | "publishing" | "keeping">("idle");
  const state = going ? "making" : own;
  const [error, setError] = useState<string | null>(null);
  const ideaId = useId();
  const { spec, title, desc, premium } = made ?? { spec: null, title: "", desc: "", premium: false };
  const change = (patch: Partial<MadeTemplate>) => {
    if (!made) return;
    const next = { ...made, ...patch };
    setMade(next);
    void putMade(MADE, next);
  };

  // the template made last, and one that was under way when the page was closed
  const userId = user?.id;
  useEffect(() => {
    let live = true;
    void getMade<MadeTemplate>(MADE).then((m) => {
      if (!live || !m) return;
      setMade((cur) => cur ?? m);
      setIdea((cur) => cur || m.idea);
      setAspect(m.aspectRatio);
      setSeconds(m.seconds);
    });
    void templates.open();
    return () => {
      live = false;
    };
  }, [userId]);
  templates.useResult((m) => {
    setMade(m);
    setIdea((cur) => cur || m.idea);
    setTweak("");
  });

  const make = async (base?: TemplateSpec) => {
    const prompt = base ? tweak.trim() : idea.trim();
    if (!prompt) return setError(base ? "พิมพ์ว่าอยากปรับตรงไหน" : "พิมพ์ไอเดียเทมเพลตก่อน");
    setError(null);
    await templates.begin({ prompt, aspectRatio: aspect, seconds, base, idea: idea.trim() });
  };
  const clear = () => {
    setMade(null);
    void dropMade(MADE);
  };

  const named = (s: TemplateSpec): TemplateSpec => ({ ...s, title: title.trim() || s.title, description: desc.trim() || s.description });

  const tryInEditor = async () => {
    if (!spec) return;
    setOwn("opening");
    await openTemplateInEditor(named(spec), title || spec.title);
    router.push("/editor");
  };

  const publish = async (publishIt: boolean) => {
    if (!spec) return;
    setOwn(publishIt ? "publishing" : "keeping");
    setError(null);
    try {
      const s = named(spec);
      const t = await api<Template | { template: Template }>("/v1/templates", {
        body: { spec: s, title: s.title, description: s.description, price: premium ? PREMIUM : 0, cover: drawCover(s), publish: publishIt, fromAI: true },
      });
      const id = "template" in t ? t.template.id : t.id;
      await dropMade(MADE);
      router.push(publishIt ? `/templates/${id}` : "/account#templates");
    } catch (e) {
      setError((e as Error).message);
      setOwn("idle");
    }
  };

  const thumbs = useMemo(
    () => (spec && typeof document !== "undefined" ? spec.slots.map((s, i) => drawPlaceholder(i, spec.slots.length, s.label, s.hint, spec.aspectRatio).url) : []),
    [spec],
  );
  const total = spec?.slots.reduce((a, s) => a + s.duration, 0) ?? 0;
  const song = spec && spec.music !== "none" ? MUSIC_LIBRARY.find((m) => m.id === spec.music) : undefined;

  return (
    <Page>
      <nav aria-label="ตำแหน่ง" className="-mt-2 text-sm text-n-700">
        <Link href="/templates" className="inline-flex min-h-11 items-center hover:text-ink hover:underline">
          เทมเพลต
        </Link>{" "}
        / สร้างใหม่
      </nav>
      <PageHead
        title={
          <>
            <span className="inline-block">เล่าไอเดีย</span> <span className="inline-block">แล้วให้ AI วางเทมเพลต</span>
          </>
        }
        sub="ยังไม่ต้องมีฟุตเทจ AI วางช่องถ่าย ข้อความ เสียงเอฟเฟกต์ และเพลงให้ แก้ต่อใน Editor ได้ เก็บไว้ใช้เองหรือตั้งราคาขายก็ได้"
      />

      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] items-start gap-4 md:gap-5 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)]">
        {/* ---------- the brief ---------- */}
        <Card as="div" className="lg:sticky lg:top-28 low:static">
          <label htmlFor={ideaId} className="text-xl font-semibold">
            ไอเดียของคุณ
          </label>
          <textarea
            id={ideaId}
            value={idea}
            onChange={(e) => setIdea(e.target.value)}
            rows={4}
            placeholder="เช่น รีวิวเซรั่ม 3 ขั้น เปิดด้วยปัญหาผิว ปิดด้วยราคาโปร"
            className={cn(areaClass, "mt-3 resize-none")}
          />
          <ul className="mt-1.5 divide-y divide-line-2" aria-label="ไอเดียตัวอย่าง">
            {IDEAS.map((x) => (
              <li key={x}>
                <button type="button" onClick={() => setIdea(x)} className="-mx-2 flex min-h-11 w-[calc(100%+1rem)] items-center justify-between gap-3 rounded-xl px-2 py-2 text-left text-sm text-ink-2 transition-colors hover:bg-n-100 hover:text-ink">
                  {x}
                  <Plus size={16} className="shrink-0 text-n-400" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-4 grid gap-4">
            <Choice label="สัดส่วน">
              <Segmented
                label="สัดส่วน"
                value={aspect}
                onChange={setAspect}
                options={[
                  ["9:16", "9:16 TikTok"],
                  ["3:4", "3:4 Lemon8"],
                ]}
                size="sm"
                className="w-full"
              />
            </Choice>
            <Choice label="ยาวราว">
              <Segmented label="ยาวราว" value={String(seconds)} onChange={(v) => setSeconds(Number(v))} options={LENGTHS} size="sm" className="w-full" />
            </Choice>
          </div>
          <Button size="lg" variant={spec ? "line" : "ink"} className="mt-5 w-full" onClick={() => void make()} busy={state === "making"} disabled={state !== "idle"}>
            {spec ? "วางใหม่จากไอเดียนี้" : "ให้ AI วางเทมเพลต"}
          </Button>
          {error && <Problem className="mt-3">{error}</Problem>}
          {going && (
            <div className="mt-3 flex items-start justify-between gap-3">
              <div className="min-w-0" role="status">
                {going.resumed && <p className="text-sm font-medium">กำลังทำเทมเพลตที่ค้างไว้ต่อ</p>}
                {going.resumed && <p className="line-clamp-2 text-sm text-ink-2">{going.ask.prompt}</p>}
                {going.kept && <MayClose what="เทมเพลต" />}
              </div>
              <Button size="sm" variant="line" onClick={() => templates.giveUp()}>
                ยกเลิก
              </Button>
            </div>
          )}
          {stopped && !going && <ToolStopped className="mt-3" stopped={stopped} asked={stopped.ask.prompt} onAgain={() => void templates.again()} onLeave={() => templates.giveUp()} />}
        </Card>

        {/* ---------- the result ---------- */}
        {!spec ? (
          <Card as="div" aria-busy={state === "making"}>
            <CardHead
              title={state === "making" ? "กำลังวางช่องถ่ายทีละช่อง…" : "หน้าตาเทมเพลตที่ได้"}
              sub={state === "making" ? undefined : "จากไอเดีย “รีวิวลิป 3 เฉด สายน่ารัก จังหวะเร็ว จบด้วยชวนกดตะกร้า”"}
              action={state !== "making" && <SampleTag />}
            />
            <ol className={cn("mt-3 divide-y divide-line-2", state === "making" && "animate-pulse opacity-60")}>
              {SAMPLE.map(([label, text, at]) => (
                <li key={label} className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-3 gap-y-1 py-3.5 sm:grid-cols-[2.5rem_minmax(0,1fr)_minmax(0,1fr)]">
                  <span className="tnum pt-0.5 text-sm text-ink-2">{at}</span>
                  <span className="font-medium">{label}</span>
                  <span className="text-ink-2 max-sm:col-start-2 max-sm:text-sm">{text}</span>
                </li>
              ))}
            </ol>
            <p className="mt-2 text-sm text-ink-2">ทุกช่องมีคำแนะนำว่าต้องถ่ายอะไร พร้อมเสียงเอฟเฟกต์ตรงจังหวะและเพลงประกอบ</p>
          </Card>
        ) : (
          <div className={cn("grid grid-cols-[minmax(0,1fr)] gap-4 md:gap-5", state === "making" && "opacity-50")}>
            <Card as="div">
              <CardHead
                title={
                  <span className="tnum">
                    {spec.slots.length} ช่อง {Math.round(total)} วินาที
                  </span>
                }
                sub={
                  <Facts as="span">
                    {`หมวด${TEMPLATE_CATEGORIES[spec.category]}`}
                    {song?.label ?? "ไม่ใส่เพลง"}
                    {`โทน${FILTER_PRESETS[spec.filterPreset]?.label ?? "ปกติ"}`}
                  </Facts>
                }
                action={
                  <Button size="sm" variant="quiet" onClick={clear} disabled={state !== "idle"}>
                    ล้าง
                  </Button>
                }
              />
              <ol className="no-scrollbar -mx-4.5 mt-4 flex gap-3 overflow-x-auto px-4.5 pb-1 sm:-mx-6 sm:px-6">
                {spec.slots.map((s, i) => (
                  <li key={i} className="w-32 shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={thumbs[i]} alt={`ช่อง ${i + 1}: ${s.label}`} className="w-full rounded-2xl object-cover" style={{ aspectRatio: spec.aspectRatio === "3:4" ? "3/4" : "9/16" }} />
                    <p className="tnum mt-1.5 text-sm text-ink-2">{s.duration.toFixed(1)} วิ</p>
                    <ul className="mt-1 grid gap-1">
                      {spec.texts
                        .filter((x) => x.slot === i)
                        .map((x, j) => (
                          <li key={j} className="rounded-lg bg-n-100 px-2 py-1 text-xs">
                            {x.text}
                          </li>
                        ))}
                    </ul>
                  </li>
                ))}
              </ol>

              <form
                className="mt-4 flex gap-2 max-sm:flex-col"
                onSubmit={(e) => {
                  e.preventDefault();
                  void make(spec);
                }}
              >
                <input
                  value={tweak}
                  onChange={(e) => setTweak(e.target.value)}
                  aria-label="ปรับเทมเพลต"
                  placeholder="ปรับต่อ เช่น เพิ่มช่องโชว์ราคา ตัดให้เหลือ 15 วิ"
                  className={cn(inputClass, "min-w-0 flex-1 max-sm:flex-none")}
                />
                <Button type="submit" variant="line" disabled={state !== "idle"}>
                  <RotateCcw size={16} /> ปรับ
                </Button>
              </form>
            </Card>

            <Card as="div">
              <CardHead title="ใช้เองหรือเผยแพร่" />
              <div className="mt-4 grid gap-5 sm:grid-cols-2">
                <Field label="ชื่อเทมเพลต">
                  <input value={title} onChange={(e) => change({ title: e.target.value })} maxLength={40} className={inputClass} />
                </Field>
                <Choice label="ใครใช้ได้">
                  <Segmented
                    label="ใครใช้ได้"
                    value={premium ? "premium" : "free"}
                    onChange={(v) => change({ premium: v === "premium" })}
                    options={[
                      ["free", "ทุกคน ฟรี"],
                      ["premium", "พรีเมียม"],
                    ]}
                    className="h-12 w-full [&>button]:min-h-0"
                  />
                </Choice>
                <Field label="เหมาะกับคลิปแบบไหน" className="sm:col-span-2">
                  <input value={desc} onChange={(e) => change({ desc: e.target.value })} maxLength={160} className={inputClass} />
                </Field>
              </div>
              {premium && (
                <p className="mt-3 max-w-[66ch] text-sm text-ink-2">
                  คนที่ใช้แพ็กเกจฟรีปลดล็อกด้วยเครดิต สมาชิก Pro ใช้ได้เลย คุณได้ส่วนแบ่งเป็นเงินตามจำนวนสมาชิก Pro ที่ใช้เทมเพลตนี้ตัดคลิปจนเสร็จในแต่ละเดือน
                </p>
              )}

              <div className="mt-5 flex flex-wrap gap-2.5">
                <Button onClick={() => void tryInEditor()} busy={state === "opening"} disabled={state !== "idle"} className="max-sm:w-full">
                  ลองใช้ใน Editor
                </Button>
                {user ? (
                  <>
                    <Button variant="line" onClick={() => void publish(true)} busy={state === "publishing"} disabled={state !== "idle"} className="max-sm:w-full">
                      {premium ? "เผยแพร่แบบพรีเมียม" : "เผยแพร่ให้ใช้ฟรี"}
                    </Button>
                    <Button variant="quiet" onClick={() => void publish(false)} busy={state === "keeping"} disabled={state !== "idle"} className="max-sm:w-full">
                      เก็บไว้ใช้เอง
                    </Button>
                  </>
                ) : (
                  <ButtonLink variant="line" href={signInHref("/templates/new")} className="max-sm:w-full">
                    เข้าสู่ระบบเพื่อเผยแพร่
                  </ButtonLink>
                )}
              </div>
            </Card>
          </div>
        )}
      </div>
    </Page>
  );
}

/** a name above a segmented control: same spacing as `Field`, without a label that would press the first part */
function Choice({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 text-sm font-medium" aria-hidden>
        {label}
      </p>
      {children}
    </div>
  );
}
