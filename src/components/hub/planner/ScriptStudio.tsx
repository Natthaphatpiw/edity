"use client";

/**
 * Before filming: three openings and a spoken script for one product, with the claims that often
 * get a product clip taken down marked and a safer wording one press away. From here it is read
 * off the teleprompter, kept on a planner card, or sent on to the studio with the footage.
 */
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api/client";
import { useSession } from "@/lib/api/session";
import type { ScriptComplianceFlag, ScriptData } from "@/lib/api/types";
import { giveDesk } from "@/lib/studio/handoff";
import { cn } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { Mark } from "@/components/ui/Marks";
import { JobStatus, useJob } from "@/components/clips/useJob";
import { areaClass, Chips, Field, inputClass } from "@/components/workspace/form";
import { Modal, Problem } from "@/components/workspace/Modal";
import { Teleprompter } from "./Teleprompter";

const GOALS = [
  ["รีวิวสินค้า TikTok Shop ชวนกดตะกร้า", "รีวิวปักตะกร้า"],
  ["คลิป UGC สำหรับยิงแอด เน้นหยุดคนดูใน 3 วินาทีแรก", "คลิปยิงแอด"],
  ["เล่าประสบการณ์ใช้จริง ไม่ขายตรง", "เล่าให้ฟัง"],
  ["คลิปไลฟ์สไตล์สำหรับ Lemon8 อ่านง่าย", "Lemon8"],
] as const;
const LENGTHS = [
  ["30", "30 วินาที"],
  ["45", "45 วินาที"],
  ["60", "1 นาที"],
  ["90", "1 นาทีครึ่ง"],
] as const;

/** the spoken words only, the chosen opening first */
const spoken = (s: ScriptData) => [s.hooks[0]?.text, ...s.lines.map((l) => l.spoken)].filter(Boolean).join("\n\n");

/** the script as instructions for the studio's desk */
function forDesk(s: ScriptData): string {
  const onScreen = s.lines.map((l) => l.onScreenText).filter(Boolean);
  return [
    `สินค้า: ${s.product}`,
    s.goal && `แนวคลิป: ${s.goal}`,
    s.hooks[0] && `เปิดเรื่องด้วย: "${s.hooks[0].text}"`,
    `บทที่พูดในคลิป:\n${s.lines.map((l) => `- ${l.section}: ${l.spoken}`).join("\n")}`,
    onScreen.length && `ข้อความที่อยากให้ขึ้นจอ: ${onScreen.join(", ")}`,
  ]
    .filter(Boolean)
    .join("\n")
    .slice(0, 2400);
}

export function ScriptStudio({
  product = "",
  brief = "",
  script: saved,
  plannerId,
  saveLabel = "เก็บลงแพลนเนอร์",
  onSave,
  onClose,
}: {
  product?: string;
  brief?: string;
  script?: ScriptData;
  plannerId?: string;
  saveLabel?: string;
  /** resolves to an error to show, or nothing when it is kept */
  onSave: (s: ScriptData) => Promise<string | void>;
  onClose: () => void;
}) {
  const router = useRouter();
  const isPro = useSession((s) => s.user?.plan === "pro");
  const [form, setForm] = useState({ product: saved?.product || product, points: brief, avoid: "", goal: saved?.goal || (GOALS[0][0] as string), sec: "45" });
  const [script, setScript] = useState<ScriptData | null>(saved ?? null);
  const [writing, setWriting] = useState(!saved);
  const [kept, setKept] = useState(!!saved);
  const [reading, setReading] = useState(false);
  const [saveErr, setSaveErr] = useState<string | null>(null);
  const { job, error, run, cancel } = useJob();

  const change = (next: ScriptData) => {
    setScript(next);
    setKept(false);
  };
  const write = () =>
    void run("กำลังเขียนบท", async ({ signal, step }) => {
      step("กำลังเขียนบท ใช้เวลาไม่ถึงนาที", 35);
      const r = await api<{ script: ScriptData }>("/v1/ai-tools/script", {
        body: { product: form.product.trim(), sellingPoints: form.points.trim(), avoid: form.avoid.trim(), goal: form.goal, durationSec: Number(form.sec) },
        signal,
      });
      change(r.script);
      setWriting(false);
      void useSession.getState().refreshCredits();
    });
  /** the words were edited by hand: look for risky claims again (no AI, no credits) */
  const recheck = () =>
    void run("กำลังตรวจคำ", async ({ signal }) => {
      if (!script) return;
      const r = await api<{ flags: ScriptComplianceFlag[]; safeScore: number }>("/v1/ai-tools/compliance", { body: { text: [...script.hooks.map((h) => h.text), ...script.lines.flatMap((l) => [l.spoken, l.onScreenText ?? ""])].join("\n") }, signal });
      change({ ...script, compliance: r.flags, safeScore: r.safeScore });
    });
  const keep = async () => {
    if (!script) return true;
    setSaveErr(null);
    const bad = await onSave(script);
    if (bad) setSaveErr(bad);
    else setKept(true);
    return !bad;
  };
  const swap = (f: ScriptComplianceFlag) => {
    if (!script) return;
    const fix = (s: string) => s.split(f.phrase).join(f.safeAlternative);
    change({
      ...script,
      hooks: script.hooks.map((h) => ({ ...h, text: fix(h.text) })),
      lines: script.lines.map((l) => ({ ...l, spoken: fix(l.spoken), ...(l.onScreenText ? { onScreenText: fix(l.onScreenText) } : {}) })),
      compliance: script.compliance.filter((x) => x.phrase !== f.phrase),
    });
  };
  const toStudio = async () => {
    if (!script) return;
    // the card keeps the words that were filmed
    if (plannerId && !kept && !(await keep())) return;
    giveDesk({ text: forDesk(script), from: `สคริปต์ "${script.product}"`, plannerId });
    router.push("/studio");
  };

  if (reading && script) return <Teleprompter text={spoken(script)} onClose={() => setReading(false)} />;

  return (
    <Modal
      wide
      busy={!!job}
      title={writing ? "เขียนสคริปต์" : `สคริปต์ ${script?.product ?? ""}`}
      sub={writing ? "ได้ช่วงเปิด 3 แบบ บทพูดทีละช่วง และคำที่ควรเลี่ยง" : undefined}
      onClose={onClose}
      footer={
        !writing && script ? (
          <>
            <Button variant="quiet" className="mr-auto" disabled={!!job} onClick={() => setWriting(true)}>
              เขียนใหม่
            </Button>
            {!kept && (
              <Button variant="line" onClick={() => void keep()} disabled={!!job}>
                {saveLabel}
              </Button>
            )}
            <Button variant="line" onClick={() => setReading(true)}>
              เปิดบทให้อ่านตอนถ่าย
            </Button>
            <Button onClick={() => void toStudio()}>ถ่ายแล้ว ส่งไปตัด</Button>
          </>
        ) : undefined
      }
    >
      {writing ? (
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            write();
          }}
        >
          <fieldset disabled={!!job} className="grid grid-cols-1 gap-5">
            <Field label="สินค้าหรือเรื่องที่จะพูด">
              <input value={form.product} onChange={(e) => setForm({ ...form, product: e.target.value })} maxLength={160} className={inputClass} placeholder="เช่น กันแดดเนื้อเจล SPF50" />
            </Field>
            <Field label="จุดเด่นหรือบรีฟจากแบรนด์" optional hint="ใส่ราคา โปรโมชัน และสิ่งที่ต้องพูด Edity จะไม่แต่งข้อมูลเพิ่ม">
              <textarea value={form.points} onChange={(e) => setForm({ ...form, points: e.target.value })} rows={3} maxLength={600} className={areaClass} />
            </Field>
            <Field label="เรื่องที่ห้ามพูด" optional>
              <input value={form.avoid} onChange={(e) => setForm({ ...form, avoid: e.target.value })} maxLength={600} className={inputClass} placeholder="เช่น ชื่อคู่แข่ง คำว่าขาว" />
            </Field>
            <div>
              <p className="text-sm font-medium">แนวคลิป</p>
              <div className="mt-2">
                <Chips single label="แนวคลิป" options={GOALS} value={[form.goal]} onChange={([goal]) => setForm({ ...form, goal })} />
              </div>
            </div>
            <div>
              <p className="text-sm font-medium">ความยาว</p>
              <div className="mt-2">
                <Chips single label="ความยาว" options={LENGTHS} value={[form.sec]} onChange={([sec]) => setForm({ ...form, sec })} />
              </div>
            </div>
          </fieldset>
          <div className="mt-5 grid gap-3">
            <JobStatus job={job} error={error} cancel={cancel} onPaid={write} />
            {!job && (
              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" disabled={form.product.trim().length < 2}>
                  เขียนสคริปต์
                </Button>
                {script && (
                  <Button variant="quiet" onClick={() => setWriting(false)}>
                    กลับไปบทเดิม
                  </Button>
                )}
                <p className="text-sm text-ink-2">{isPro ? "ใช้ราว 1 เครดิต เขียนได้ไม่จำกัดครั้ง" : "ใช้ราว 1 เครดิต แพ็กเกจฟรีเขียนได้เดือนละ 3 ครั้ง"}</p>
              </div>
            )}
          </div>
        </form>
      ) : (
        script && (
          <div className="grid grid-cols-1 gap-7">
            <Problem>{saveErr}</Problem>
            {script.compliance.length > 0 && (
              <section aria-labelledby="sc-h" className="rounded-2xl bg-warn-tint p-4">
                <h3 id="sc-h" className="text-lg font-semibold">
                  มีคำที่ควรเปลี่ยน {script.compliance.length} จุด
                </h3>
                <ul className="mt-1 divide-y divide-ink/10">
                  {script.compliance.map((f) => (
                    <li key={f.phrase} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5 text-sm">
                      <div className="min-w-0 flex-1 basis-60">
                        <p>
                          <span className="font-medium">“{f.phrase}”</span> เปลี่ยนเป็น “{f.safeAlternative}”
                        </p>
                        <p className="mt-0.5 text-sm text-ink-2">{f.reason}</p>
                      </div>
                      <Button size="sm" variant="line" className="!bg-white hover:!bg-n-50" onClick={() => swap(f)}>
                        เปลี่ยนให้
                      </Button>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section aria-labelledby="ho-h">
              <h3 id="ho-h" className="text-lg font-semibold">
                เปิดเรื่องด้วยประโยคไหน
              </h3>
              <ul className="mt-2.5 grid gap-2">
                {script.hooks.map((h, i) => (
                  <li key={`${h.label}-${h.text}`}>
                    <button
                      type="button"
                      aria-pressed={i === 0}
                      // the chosen opening is the first one: every reader of the script starts there
                      onClick={() => i > 0 && change({ ...script, hooks: [h, ...script.hooks.filter((x) => x !== h)] })}
                      className={cn("flex w-full items-start gap-3 rounded-2xl px-4 py-3.5 text-left transition-colors", i === 0 ? "bg-white shadow-[inset_0_0_0_2px_var(--ink)]" : "bg-n-100 hover:bg-n-200")}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-base font-medium leading-relaxed">{h.text}</span>
                        <span className="mt-1 block text-sm text-ink-2">
                          {h.angle} ภาพ: {h.visualTip}
                        </span>
                      </span>
                      {i === 0 && <Mark kind="tick" className="mt-1 !size-5 shrink-0" />}
                    </button>
                  </li>
                ))}
              </ul>
            </section>

            <section aria-labelledby="li-h">
              <h3 id="li-h" className="text-lg font-semibold">
                บทพูด
              </h3>
              <ol className="mt-1 divide-y divide-line-2">
                {script.lines.map((l, i) => (
                  <li key={i} className="grid grid-cols-1 gap-x-5 gap-y-1 py-3 sm:grid-cols-[88px_minmax(0,1fr)]">
                    <p className="tnum pt-2 text-sm text-ink-2">
                      {l.timeRange}
                      <span className="block">{l.section}</span>
                    </p>
                    <div>
                      <textarea
                        value={l.spoken}
                        rows={Math.max(1, Math.ceil(l.spoken.length / 62))}
                        aria-label={`บทพูดช่วง ${l.section}`}
                        onChange={(e) => change({ ...script, lines: script.lines.map((x, j) => (j === i ? { ...x, spoken: e.target.value } : x)) })}
                        className="block w-full resize-y rounded-xl bg-transparent px-2.5 py-1.5 text-base leading-relaxed outline-none transition-[background-color,box-shadow] hover:bg-n-100 focus:bg-white focus:shadow-[inset_0_0_0_2px_var(--ink)]"
                      />
                      <p className="mt-0.5 px-2.5 text-sm text-ink-2">
                        ภาพ: {l.visual}
                        {l.onScreenText ? ` ขึ้นจอ: ${l.onScreenText}` : ""}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
              <p className="mt-2 text-sm text-ink-2">
                แก้บทเองได้{" "}
                <button type="button" onClick={recheck} disabled={!!job} className="-my-2 min-h-11 font-medium text-sky-deep hover:text-ink hover:underline">
                  ตรวจคำเสี่ยงอีกครั้ง
                </button>{" "}
                เป็นตัวช่วยเตือน ไม่ใช่คำรับรองจาก อย. หรือ TikTok
              </p>
              <div className="mt-2 empty:hidden">
                <JobStatus job={job} error={error} cancel={cancel} />
              </div>
            </section>

            {script.directorTips.length > 0 && (
              <section aria-labelledby="ti-h" className="rounded-2xl bg-n-100 p-4">
                <h3 id="ti-h" className="text-lg font-semibold">
                  ก่อนกดถ่าย
                </h3>
                <ul className="mt-1.5 grid list-disc gap-1 pl-5 text-sm leading-relaxed marker:text-n-400">
                  {script.directorTips.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )
      )}
    </Modal>
  );
}
