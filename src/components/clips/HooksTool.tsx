"use client";

/**
 * Three openings for one clip, to find out which one stops people:
 *   - from the clip itself: Edity picks three moments or lines, each version opens with one
 *   - filmed openings: the creator films three openings (one file or three), the body stays
 * Every version is a whole clip with its words and sounds, saved next to the original.
 *
 * What the AI said outlives the page (lib/ai/held-tools.ts): the choice of openings goes on when this clip is
 * opened again, the chosen openings wait until they are made, and a filmed opening that was listened to
 * comes back with its files. Only making the clips happens in this page and has to be started again.
 */
import { useEffect, useRef, useState } from "react";
import { askDirect } from "@/lib/api/ai";
import { useApi } from "@/lib/api/hooks";
import { useSession } from "@/lib/api/session";
import { TOOL_CREDITS, type CreatorVideo, type HookPick, type HookPicks } from "@/lib/api/types";
import { dropMade, fileKey, getMade, hear, heldTool, putMade } from "@/lib/ai/held-tools";
import { KEEP_MS } from "@/lib/ai/held-runs";
import { clipFile, clipProject, saveClip } from "@/lib/clips/library";
import { forget, renderProject, tempAsset } from "@/lib/clips/render";
import { linesOf, openingProject, retitled, sentences, splitTakes, takeProject, type Line } from "@/lib/clips/variants";
import { analyzeAudio } from "@/lib/editor/audio-analysis";
import { blobForAsset } from "@/lib/editor/persist";
import type { MediaAsset, Project } from "@/lib/editor/types";
import { cn } from "@/lib/util/format";
import { MayClose, ToolStopped } from "@/components/ai/HeldTool";
import { Button } from "@/components/ui/Button";
import { Duo } from "@/components/ui/Duo";
import { Segmented } from "@/components/ui/Pick";
import { Field, inputClass, Switch } from "@/components/workspace/form";
import { Problem, Progress } from "@/components/workspace/Modal";
import { JobStatus, useJob } from "./useJob";
import { Skeleton } from "@/components/ui/Skeleton";

const WAYS = [
  ["clip", "จากคลิปนี้"],
  ["takes", "ถ่ายช่วงเปิดมาเพิ่ม"],
] as const;

const at = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const extOf = (type: string) => (type.includes("webm") ? "webm" : "mp4");

interface Props {
  video: CreatorVideo;
  onBusy: (b: boolean) => void;
  onAdded: (v: CreatorVideo) => void;
}

export function HooksTool(p: Props) {
  const [way, setWay] = useState<"clip" | "takes">("clip");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    void getMade(takesOf(p.video.id)).then((held) => live && held && setWay("takes"));
    return () => {
      live = false;
    };
  }, [p.video.id]);
  const onBusy = (b: boolean) => {
    setBusy(b);
    p.onBusy(b);
  };
  return (
    <div className="grid grid-cols-1 gap-5">
      <fieldset disabled={busy} className="disabled:opacity-50">
        <Segmented label="ช่วงเปิดมาจากไหน" options={WAYS} value={way} onChange={setWay} className="max-sm:w-full" />
      </fieldset>
      {way === "clip" ? <FromClip {...p} onBusy={onBusy} /> : <FromTakes {...p} onBusy={onBusy} />}
    </div>
  );
}

/** the finished versions, ready to download */
function Made({ items }: { items: CreatorVideo[] }) {
  return (
    <div>
      <p className="text-base font-semibold">เก็บเข้าคลังแล้ว {items.length} คลิป</p>
      <p className="mt-1 text-sm text-ink-2">ลงหรือยิงแอดพร้อมกันด้วยงบเท่ากัน 2 ถึง 3 วัน แล้วเก็บแบบที่คนดูเกิน 3 วินาทีมากที่สุดไว้</p>
      <ul className="mt-2 divide-y divide-line-2">
        {items.map((v) => (
          <li key={v.id} className="flex items-center gap-3 py-1.5">
            <span className="min-w-0 flex-1 truncate text-sm">{v.variantLabel}</span>
            <a href={v.url} download={`${v.title}.${extOf(v.url)}`} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 text-sm font-medium text-sky-deep hover:text-ink hover:underline">
              <Duo name="download" size={18} /> ดาวน์โหลด
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------------- openings from the clip itself ---------------- */

type Opening = HookPick & { on: boolean };
interface Choice {
  video: Pick<CreatorVideo, "id" | "url" | "title" | "duration" | "bytes">;
  product: string;
  /** what is said, when the clip's own captions say it; else Edity listens first */
  lines: Line[] | null;
}
const picksOf = (id: string) => `openings:${id}`;
const choices = heldTool<Choice, Opening[]>("openings", async ({ video, product, lines }, t) => {
  if (!lines) {
    t.say("กำลังเตรียมคลิป", 0);
    const opened: MediaAsset[] = [];
    try {
      lines = await hear(
        `video:${video.id}`,
        async () => {
          opened.push(await tempAsset(await clipFile(video, t.signal, (pct) => t.say("กำลังโหลดคลิป", pct * 0.1))));
          t.say("กำลังฟังเสียงในคลิป", 10);
          return opened[0];
        },
        t.signal,
      );
    } finally {
      forget(opened);
    }
  }
  t.say("กำลังเลือกช่วงเปิด", 70);
  const r = await askDirect<HookPicks>("/v1/ai-tools/hooks", { title: video.title, product, durationSec: video.duration, lines }, "hooks", t.log ?? null, t.signal);
  const picks = r.picks.map((x) => ({ ...x, on: true }));
  await putMade(picksOf(video.id), picks);
  return picks;
});

function FromClip({ video, onBusy, onAdded }: Props) {
  const user = useSession((s) => s.user);
  const detail = useApi<{ video: CreatorVideo }>(`/v1/hub/videos/${video.id}`);
  const stored = detail.data?.video.projectJson as unknown as Project | undefined;
  const known = stored && Array.isArray(stored.clips) ? sentences(linesOf(stored)) : [];
  const [product, setProduct] = useState("");
  const [picks, setPicks] = useState<Opening[] | null>(null);
  const [made, setMade] = useState<CreatorVideo[]>([]);
  const going = choices.useGoing(video.id);
  const stopped = choices.useStopped(video.id);
  const { job, error, run, cancel } = useJob(onBusy);

  /** the chosen openings wait here until every one of them is made */
  const change = (next: Opening[] | null) => {
    setPicks(next);
    void (next?.some((x) => x.on) ? putMade(picksOf(video.id), next) : dropMade(picksOf(video.id)));
  };
  useEffect(() => {
    let live = true;
    void getMade<Opening[]>(picksOf(video.id)).then((p) => live && p && setPicks((cur) => cur ?? p));
    void choices.open(video.id);
    return () => {
      live = false;
    };
  }, [video.id]);
  choices.useResult(setPicks, video.id);

  // the window may be closed once the request is written down
  const tied = !!going && !going.kept;
  const busy = useRef(onBusy);
  useEffect(() => {
    busy.current = onBusy;
  });
  useEffect(() => {
    if (!tied) return;
    busy.current(true);
    return () => busy.current(false);
  }, [tied]);

  const choose = () =>
    void choices.begin({ video: { id: video.id, url: video.url, title: video.title, duration: video.duration, bytes: video.bytes }, product: product.trim(), lines: known.length ? known : null }, video.id);

  const build = () => {
    let all = picks ?? [];
    const chosen = all.filter((x) => x.on);
    if (!user || !chosen.length) return;
    void run("กำลังเตรียมคลิป", async ({ signal, step }) => {
      const asset = await tempAsset(await clipFile(video, signal, (pct) => step("กำลังโหลดคลิป", pct * 0.1)));
      // words only: on the editable project, when its footage is here, so titles do not pile up
      const editable = chosen.some((x) => x.to <= x.from) && video.hasProject ? await clipProject(video.id).catch(() => null) : null;
      try {
        for (const [i, x] of chosen.entries()) {
          const name = `${video.title} แบบเปิด ${i + 1}`;
          const textOnly = x.to <= x.from;
          const project = textOnly && editable ? retitled(editable, x.headline, name) : openingProject(asset, { headline: x.headline, from: x.from, to: x.to, name });
          const span = 90 / chosen.length;
          const r = await renderProject(project, { fps: 30, signal, onProgress: (pct) => step(`กำลังทำแบบที่ ${i + 1} จาก ${chosen.length}`, 10 + span * (i + (pct * 0.8) / 100)) });
          const v = await saveClip({
            blob: r.blob,
            name: `${name}.${r.ext}`,
            title: name,
            aspectRatio: project.aspectRatio,
            parentVideoId: video.id,
            variantLabel: `แบบเปิด: ${x.label}`,
            signal,
            onProgress: (pct) => step(`กำลังเก็บแบบที่ ${i + 1}`, 10 + span * (i + 0.8 + (pct * 0.2) / 100)),
          });
          onAdded(v);
          setMade((m) => [...m, v]);
          // done: pressing again after a stop only makes what is missing
          all = all.map((y) => (y.from === x.from && y.label === x.label ? { ...y, on: false } : y));
          change(all);
        }
      } finally {
        forget([asset]);
      }
    });
  };

  if (video.duration < 6) return <Problem>คลิปต้องยาวอย่างน้อย 6 วินาที</Problem>;
  if (detail.loading && !detail.data) return <Skeleton className="h-40" aria-busy="true" aria-label="กำลังเปิดคลิป" />;
  const left = picks?.some((x) => x.on);
  return (
    <div className="grid grid-cols-1 gap-5">
      {made.length > 0 && !job && <Made items={made} />}
      {!picks ? (
        <>
          <p className="max-w-[60ch] text-ink-2">
            Edity เลือกช่วงเด็ดในคลิป 3 ช่วง ย้ายมาเปิดเรื่องก่อนเนื้อเดิม พร้อมซูม ข้อความ และเสียง ได้ 3 คลิปเต็มไปลองยิงแอดว่าแบบไหนคนหยุดดูมากกว่า
          </p>
          <Field label="สินค้าหรือเรื่องในคลิป" optional>
            <input value={product} onChange={(e) => setProduct(e.target.value)} maxLength={160} disabled={!!going} placeholder="เช่น เซรั่มวิตามินซี" className={inputClass} />
          </Field>
          {!known.length && <p className="text-sm text-ink-2">คลิปนี้ไม่มีซับที่แก้ได้ Edity ต้องฟังเสียงก่อนเลือก จึงใช้เครดิตเพิ่มตามความยาวคลิป</p>}
        </>
      ) : (
        left && (
          <ul className="-my-4 divide-y divide-line-2">
            {picks.map((x, i) => (
              <li key={i} className={cn("py-4 transition-opacity", !x.on && "opacity-60")}>
                <label className="flex min-h-11 cursor-pointer items-start gap-3">
                  <input type="checkbox" checked={x.on} disabled={!!job} onChange={(e) => change(picks.map((y, j) => (j === i ? { ...y, on: e.target.checked } : y)))} className="mt-0.5 size-5 shrink-0 accent-[var(--ink)]" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">
                      {x.label}
                      <span className="tnum ml-2 text-sm font-normal text-ink-2">{x.to > x.from ? `ช่วง ${at(x.from)} ถึง ${at(x.to)}` : "เปลี่ยนข้อความเปิด"}</span>
                    </span>
                    <span className="mt-0.5 block text-sm text-ink-2">{x.reason}</span>
                  </span>
                </label>
                <input
                  value={x.headline}
                  disabled={!!job}
                  onChange={(e) => change(picks.map((y, j) => (j === i ? { ...y, headline: e.target.value } : y)))}
                  maxLength={60}
                  aria-label={`ข้อความขึ้นจอของแบบ ${x.label}`}
                  className={cn(inputClass, "mt-2.5 sm:ml-8 sm:w-[calc(100%-2rem)]")}
                />
              </li>
            ))}
          </ul>
        )
      )}
      {going && (
        <div className="rounded-2xl bg-n-50 px-4 pb-1.5 pt-3.5">
          <Progress label={going.resumed ? `${going.label ?? "กำลังเลือกช่วงเปิด"} ต่อจากที่ค้างไว้` : (going.label ?? "กำลังเลือกช่วงเปิด")} pct={going.pct ?? 0} />
          <div className="mt-1 flex items-center justify-between gap-3 text-sm text-ink-2">
            {going.kept ? <MayClose what="ช่วงเปิดที่เลือก" /> : <p>เปิดหน้านี้ค้างไว้จนเสร็จ</p>}
            <button type="button" onClick={() => choices.giveUp(video.id)} className="min-h-11 shrink-0 font-medium text-ink hover:underline">
              ยกเลิก
            </button>
          </div>
        </div>
      )}
      {stopped && !going && !picks && <ToolStopped stopped={stopped} asked={stopped.ask.product} onAgain={() => void choices.again(video.id)} onLeave={() => choices.giveUp(video.id)} />}
      <JobStatus job={job} error={error} cancel={cancel} />
      {!job &&
        !going &&
        (picks ? (
          left && (
            <div>
              <div className="flex flex-wrap gap-2">
                <Button onClick={build}>สร้าง {picks.filter((x) => x.on).length} คลิป</Button>
                <Button variant="quiet" onClick={() => change(null)}>
                  เลือกช่วงใหม่
                </Button>
              </div>
              <p className="mt-2 text-sm text-ink-2">ขั้นนี้ไม่ใช้เครดิต เรนเดอร์ในเครื่องของคุณแล้วเก็บเข้าคลัง</p>
            </div>
          )
        ) : (
          !stopped && (
            <div>
              <Button onClick={choose}>เลือกช่วงเปิดให้ ใช้ {TOOL_CREDITS.hooks} เครดิต</Button>
            </div>
          )
        ))}
    </div>
  );
}

/* ---------------- openings filmed separately ---------------- */

interface Take {
  no: number;
  asset: MediaAsset;
  from: number;
  to: number;
  headline: string;
}

/** what was being made from filmed openings, with the files themselves: they come back after the page was closed */
interface HeldTakes {
  id: string;
  at: number;
  /** the ones still to be made */
  takes: (Omit<Take, "asset"> & { file: number })[];
  bodyFrom: string;
  subs: boolean;
}
interface HeldFiles {
  id: string;
  at: number;
  files: File[];
}
const takesOf = (id: string) => `takes:${id}`;
const filesOf = (id: string) => `take-files:${id}`;
const letGoOfTakes = async (id: string) => {
  await dropMade(takesOf(id));
  await dropMade(filesOf(id));
};
/** more than this is not copied into the browser: the same files picked again are recognised instead */
const MAX_HELD = 400_000_000;

function FromTakes({ video, onBusy, onAdded }: Props) {
  const user = useSession((s) => s.user);
  const input = useRef<HTMLInputElement>(null);
  const [takes, setTakes] = useState<Take[]>([]);
  const [bodyFrom, setBodyFrom] = useState("0");
  const [subs, setSubs] = useState(true);
  const [made, setMade] = useState<CreatorVideo[]>([]);
  const [bad, setBad] = useState<string | null>(null);
  const { job, error, run, cancel } = useJob(onBusy);

  // the filmed takes live in memory only
  const held = useRef<MediaAsset[]>([]);
  useEffect(() => () => forget(held.current), []);

  // what was under way here when the page was closed
  const [back, setBack] = useState(false);
  useEffect(() => {
    void Promise.all([getMade<HeldTakes>(takesOf(video.id)), getMade<HeldFiles>(filesOf(video.id))]).then(([h, f]) => {
      if (!h) return;
      if (!f || !h.takes.length || Date.now() - h.at > KEEP_MS) return void letGoOfTakes(video.id);
      void run("กำลังเปิดเทคที่ค้างไว้", async ({ signal }) => {
        const assets: MediaAsset[] = [];
        for (const file of f.files) assets.push(await tempAsset(file));
        if (signal.aborted) return forget(assets);
        held.current = assets;
        setTakes(h.takes.map(({ file, ...t }) => ({ ...t, asset: assets[file] })));
        setBodyFrom(h.bodyFrom);
        setSubs(h.subs);
        setBack(true);
      });
    });
  }, [video.id, run]);

  const pick = (files: File[]) => {
    if (!files.length) return;
    setBad(null);
    setMade([]);
    setBack(false);
    void letGoOfTakes(video.id);
    void run("กำลังอ่านไฟล์", async () => {
      const assets: MediaAsset[] = [];
      for (const f of files.slice(0, 3)) assets.push(await tempAsset(f));
      if (assets.some((a) => a.kind !== "video")) {
        forget(assets);
        throw new Error("ใช้ได้เฉพาะไฟล์วิดีโอ");
      }
      forget(held.current);
      held.current = assets;
      if (assets.length > 1) setTakes(assets.map((asset, i) => ({ no: i + 1, asset, from: 0, to: +Math.min(asset.duration, 15).toFixed(1), headline: "" })));
      else {
        const [asset] = assets;
        const signals = await analyzeAudio(asset.id, asset.url);
        setTakes(splitTakes(asset.duration, signals?.silences ?? []).map((r, i) => ({ no: i + 1, asset, ...r, headline: "" })));
      }
    });
  };

  const build = () => {
    if (!user || !takes.length) return;
    const start = Math.max(0, Number(bodyFrom) || 0);
    if (start > video.duration - 2) return setBad("เนื้อคลิปต้องเหลืออย่างน้อย 2 วินาที");
    if (takes.some((t) => t.to - t.from < 0.5 || t.from < 0 || t.to > t.asset.duration + 0.1)) return setBad("ช่วงของเทคเปิดไม่ถูกต้อง ตรวจเวลาเริ่มและจบอีกครั้ง");
    setBad(null);
    setMade([]);
    setBack(false);
    void run("กำลังเตรียมคลิป", async ({ signal, step }) => {
      const assets = [...new Set(takes.map((t) => t.asset))];
      const files = (await Promise.all(assets.map((a) => blobForAsset(a.id, a.url)))) as File[];
      const row: HeldTakes = { id: takesOf(video.id), at: Date.now(), takes: takes.map(({ asset, ...t }) => ({ ...t, file: assets.indexOf(asset) })), bodyFrom, subs };
      const kept = files.reduce((n, f) => n + f.size, 0) <= MAX_HELD && (await putMade(filesOf(video.id), { id: filesOf(video.id), at: row.at, files } satisfies HeldFiles)) && (await putMade(row.id, row));
      const spoken = new Map<string, Line[]>();
      if (subs) {
        try {
          for (const [i, a] of assets.entries()) {
            step("กำลังฟังเสียงเทคเปิด", 4);
            // a file that was listened to before is not paid for again
            spoken.set(a.id, await hear(await fileKey(files[i]), async () => a, signal));
          }
        } finally {
          void useSession.getState().refreshCredits();
        }
      }
      const body = await tempAsset(await clipFile(video, signal, (pct) => step("กำลังโหลดคลิป", 4 + pct * 0.04)));
      try {
        for (const [i, t] of takes.entries()) {
          const name = `${video.title} เทคเปิด ${t.no}`;
          const project = takeProject({ take: t.asset, from: t.from, to: t.to, lines: spoken.get(t.asset.id) ?? [], headline: t.headline.trim(), body, bodyFrom: start, name });
          const span = 92 / takes.length;
          const r = await renderProject(project, { fps: 30, signal, onProgress: (pct) => step(`กำลังทำแบบที่ ${i + 1} จาก ${takes.length}`, 8 + span * (i + (pct * 0.8) / 100)) });
          const v = await saveClip({
            blob: r.blob,
            name: `${name}.${r.ext}`,
            title: name,
            aspectRatio: project.aspectRatio,
            parentVideoId: video.id,
            variantLabel: t.headline.trim() ? `เทคเปิด: ${t.headline.trim().slice(0, 40)}` : `เทคเปิดที่ ${t.no}`,
            signal,
            onProgress: (pct) => step(`กำลังเก็บแบบที่ ${i + 1}`, 8 + span * (i + 0.8 + (pct * 0.2) / 100)),
          });
          onAdded(v);
          setMade((m) => [...m, v]);
          row.takes = row.takes.filter((x) => x.no !== t.no);
          if (kept && row.takes.length) await putMade(row.id, row);
        }
        await letGoOfTakes(video.id);
      } finally {
        forget([body]);
      }
    });
  };

  const edit = (i: number, patch: Partial<Take>) => setTakes((all) => all.map((t, j) => (j === i ? { ...t, ...patch } : t)));
  return (
    <div className="grid grid-cols-1 gap-5">
      {made.length > 0 && !job && <Made items={made} />}
      <p className="max-w-[60ch] text-ink-2">ถ่ายช่วงเปิดใหม่ 3 แบบ แบบละ 3 ถึง 5 วินาที จะอยู่ในไฟล์เดียวแล้วเว้นเงียบระหว่างเทค หรือแยก 3 ไฟล์ก็ได้ Edity ต่อเข้ากับเนื้อคลิปเดิมให้ครบ 3 คลิป</p>
      <input
        ref={input}
        type="file"
        multiple
        accept="video/mp4,video/quicktime,video/webm"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          pick([...(e.target.files ?? [])]);
          e.target.value = "";
        }}
      />
      {back && !job && <p role="status" className="rounded-2xl bg-n-100 px-4 py-3 text-sm">เทคที่ค้างไว้กลับมาแล้ว กดสร้างเพื่อทำต่อ เสียงที่ฟังไปแล้วไม่คิดเครดิตซ้ำ</p>}
      {takes.length > 0 && (
        <fieldset disabled={!!job} className="grid grid-cols-1 gap-4">
          <div className="divide-y divide-line-2">
          {takes.map((t, i) => (
            <div key={i} className="grid grid-cols-[84px_minmax(0,1fr)] gap-4 py-4 first:pt-0">
              <video
                src={`${t.asset.url}#t=${t.from + 0.1}`}
                muted
                playsInline
                preload="metadata"
                className="aspect-[9/16] w-[84px] rounded-xl bg-n-900 object-cover"
                onClick={(e) => {
                  const el = e.currentTarget;
                  el.currentTime = t.from;
                  el.muted = false;
                  void el.play();
                }}
                onTimeUpdate={(e) => e.currentTarget.currentTime >= t.to && e.currentTarget.pause()}
              />
              <div className="grid grid-cols-1 content-start gap-2.5">
                <p className="font-medium">แบบที่ {t.no}</p>
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="block w-16 sm:w-24">
                    <input type="number" step={0.1} min={0} max={t.asset.duration} value={t.from} onChange={(e) => edit(i, { from: Number(e.target.value) })} aria-label={`แบบที่ ${t.no} เริ่มวินาทีที่`} className={cn(inputClass, "tnum max-sm:!px-3")} />
                  </span>
                  ถึง
                  <span className="block w-16 sm:w-24">
                    <input type="number" step={0.1} min={0} max={t.asset.duration} value={t.to} onChange={(e) => edit(i, { to: Number(e.target.value) })} aria-label={`แบบที่ ${t.no} จบวินาทีที่`} className={cn(inputClass, "tnum max-sm:!px-3")} />
                  </span>
                  วินาที
                </div>
                <input value={t.headline} onChange={(e) => edit(i, { headline: e.target.value })} maxLength={60} placeholder="ข้อความขึ้นจอ ไม่ใส่ก็ได้" aria-label={`ข้อความขึ้นจอแบบที่ ${t.no}`} className={inputClass} />
              </div>
            </div>
          ))}
          </div>
          <Field label="เนื้อคลิปเดิมเริ่มที่วินาทีที่" hint="ข้ามช่วงเปิดเดิมได้ เช่น 3">
            <span className="block w-28">
              <input type="number" min={0} step={0.5} value={bodyFrom} onChange={(e) => setBodyFrom(e.target.value)} className={cn(inputClass, "tnum")} />
            </span>
          </Field>
          <Switch checked={subs} onChange={setSubs} label="ใส่ซับให้ช่วงเปิด" sub="ใช้เครดิตเล็กน้อยตามความยาวเสียงพูด ปิดไว้ก็ได้ถ้าจะใส่ข้อความเอง" />
        </fieldset>
      )}
      <Problem>{bad}</Problem>
      <JobStatus job={job} error={error} cancel={cancel} onPaid={takes.length ? build : undefined} />
      {!job && (
        <div className="flex flex-wrap gap-2">
          {takes.length > 0 && <Button onClick={build}>สร้าง {takes.length} คลิป</Button>}
          <Button variant={takes.length ? "quiet" : "ink"} onClick={() => input.current?.click()}>
            <Duo name="upload" size={20} invert={!takes.length} /> {takes.length ? "เลือกไฟล์ใหม่" : "เลือกไฟล์ช่วงเปิด"}
          </Button>
        </div>
      )}
    </div>
  );
}
