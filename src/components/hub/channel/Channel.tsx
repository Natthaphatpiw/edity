"use client";

/**
 * /hub/channel: the numbers of the creator's own TikTok. Read from TikTok once it is connected, typed in
 * until then. Only the creator sees this page; nothing on it goes to the profile, the media kit or a ranking.
 */
import { useState } from "react";
import { ExternalLink, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { api } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import type { ChannelClip, ChannelConnect, ChannelDay, ChannelStats } from "@/lib/api/types";
import { useSubmit } from "@/lib/util/use-submit";
import { count, thDate } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { Card, CardHead } from "@/components/ui/Card";
import { Segmented } from "@/components/ui/Pick";
import { PlatformIcon } from "@/components/ui/Platform";
import { Skeleton } from "@/components/ui/Skeleton";
import { useUndo } from "@/components/ui/Toast";
import { Empty } from "@/components/workspace/form";
import { Confirm, Modal, Problem } from "@/components/workspace/Modal";
import { Page, PageHead } from "@/components/workspace/WorkspaceShell";
import { ClipForm, NumbersForm } from "./Forms";
import { Change, Trend, type Point } from "./Trend";

type Metric = "followers" | "likes" | "videos";
const METRICS: readonly (readonly [Metric, string, string])[] = [
  ["followers", "ผู้ติดตาม", "คน"],
  ["likes", "ถูกใจทั้งหมด", "ครั้ง"],
  ["videos", "จำนวนคลิป", "คลิป"],
];
const thaiToday = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
const seriesOf = (days: ChannelDay[], k: Metric): Point[] => days.flatMap((d) => (d[k] === undefined ? [] : [{ day: d.day, value: d[k] }]));
/** the newest number and the oldest one of the 30 days before it */
function monthOf(points: Point[]) {
  const last = points[points.length - 1];
  const first = last && points.find((p) => daysBetween(p.day, last.day) <= 30);
  return first && first !== last ? { from: first.value, to: last.value, days: daysBetween(first.day, last.day) } : null;
}
/** goes to TikTok's own page, which comes back to /hub/channel/connected */
const connect = async () => location.assign((await api<ChannelConnect>("/v1/hub/channel/connect", { method: "POST", body: { client: "web" } })).url);

export function Channel() {
  const { data, error, reload, setData } = useApi<ChannelStats>("/v1/hub/channel");
  const [open, show] = useState<"numbers" | "clip" | "forget" | { clip: ChannelClip } | null>(null);
  const [gone, setGone] = useState<string[]>([]);
  const { offer, sendNow } = useUndo();
  const link = useSubmit();
  const read = useSubmit();
  const forget = useSubmit();

  const days = (data?.days ?? []).filter((d) => !gone.includes(d.day));
  const clips = (data?.clips ?? []).filter((c) => !gone.includes(c.id));
  const typed = data?.source === "manual";
  const take = (key: string, text: string, path: string) => {
    const unhide = () => setGone((l) => l.filter((k) => k !== key));
    const commit = async () => {
      setData(await api<ChannelStats>(path, { method: "DELETE", keepalive: true }));
      // the same day or link may be put in again
      unhide();
    };
    offer(text, { commit, back: unhide });
    setGone((l) => [...l, key]);
  };
  /** a deletion that waits goes out first: it must not take away what this form is about to save under the same day or link */
  const setOpen = (o: typeof open) => {
    sendNow();
    show(o);
  };
  const close = () => show(null);

  return (
    <Page>
      <PageHead title="สถิติช่อง TikTok" sub="ดูว่าช่องโตแค่ไหนและคลิปแบบไหนไปได้ดี คุณเห็นหน้านี้คนเดียว" />

      {error ? (
        <div className="mt-5">
          <Problem>{error}</Problem>
          <Button size="sm" variant="line" className="mt-3" onClick={reload}>
            ลองอีกครั้ง
          </Button>
        </div>
      ) : !data ? (
        <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-4 md:gap-5 @4xl:grid-cols-[minmax(0,1fr)_356px]" role="status" aria-label="กำลังโหลดสถิติช่อง">
          <Skeleton className="h-96 rounded-3xl" />
          <Skeleton className="h-72 rounded-3xl" />
        </div>
      ) : data.source === "none" ? (
        <Card className="mt-5 max-w-[760px]" aria-labelledby="start-h">
          <CardHead id="start-h" title="เริ่มจากตัวเลขวันนี้" sub="เปิดหน้าโปรไฟล์ TikTok ของคุณ แล้วใส่ตัวเลขที่เห็น กลับมาใส่สัปดาห์ละครั้ง กราฟจะค่อย ๆ ขึ้นเอง" />
          <div className="mt-5">
            <NumbersForm stats={data} onSaved={setData} submit="บันทึกตัวเลขวันนี้" />
          </div>
          {data.canConnect && (
            <div className="mt-6 border-t border-line-2 pt-5">
              <p className="font-medium">หรือให้ TikTok ส่งตัวเลขมาเอง</p>
              <p className="mt-0.5 text-sm text-ink-2">อนุญาตครั้งเดียว Edity อ่านยอดของช่องและคลิปล่าสุดวันละครั้ง โพสต์แทนคุณไม่ได้</p>
              <Button variant="line" className="mt-3" busy={link.busy} onClick={() => void link.run(connect, "leave")}>
                <PlatformIcon p="tiktok" size={18} decor /> เชื่อม TikTok
              </Button>
              <Problem className="mt-3">{link.error}</Problem>
            </div>
          )}
        </Card>
      ) : (
        <div className="mt-5 grid grid-cols-[minmax(0,1fr)] items-start gap-4 md:gap-5 @4xl:grid-cols-[minmax(0,1fr)_356px]">
          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 md:gap-5">
            <History days={days} typed={typed} onDelete={(d) => take(d.day, `ลบตัวเลขวันที่ ${thDate(d.day)} แล้ว`, `/v1/hub/channel/days/${d.day}`)} />
            <Clips clips={clips} typed={typed} onAdd={() => setOpen("clip")} onEdit={(clip) => setOpen({ clip })} />
          </div>

          <Card as="aside" className="order-first @4xl:order-none @4xl:sticky @4xl:top-28 low:static" aria-label="ตัวเลขล่าสุดของช่อง">
            {data.expired && <Problem className="mb-4">TikTok หยุดส่งตัวเลขมาแล้ว เชื่อมใหม่เพื่ออ่านต่อ ตัวเลขเดิมยังอยู่ครบ</Problem>}
            {data.url && (
              <a href={data.url} target="_blank" rel="noreferrer" className="-mt-2 inline-flex min-h-11 max-w-full items-center gap-2 font-medium hover:underline">
                <PlatformIcon p="tiktok" size={18} decor />
                <span className="truncate">@{data.handle}</span>
                <ExternalLink size={14} className="shrink-0 text-muted" aria-label="เปิดใน TikTok" />
              </a>
            )}
            <dl className="grid grid-cols-2 gap-x-4 gap-y-4 @4xl:grid-cols-1 @4xl:gap-y-0 @4xl:divide-y @4xl:divide-line-2">
              {METRICS.map(([k, label]) => {
                const points = seriesOf(days, k);
                const now = points[points.length - 1];
                const month = monthOf(points);
                if (!now) return null;
                return (
                  <div key={k} className="@4xl:py-3.5">
                    <dt className="text-sm text-ink-2">{label}</dt>
                    <dd>
                      <span className="tnum block text-2xl font-semibold">{now.value.toLocaleString("th-TH")}</span>
                      {month && <Change {...month} />}
                    </dd>
                  </div>
                );
              })}
            </dl>
            {days.length > 0 && <p className="mt-3 text-sm text-ink-2">{data.source === "tiktok" && data.syncedAt ? `อ่านจาก TikTok เมื่อ ${thDate(data.syncedAt, true)}` : `ตัวเลขของวันที่ ${thDate(days[days.length - 1].day)}`}</p>}
            <div className="mt-4 grid gap-2">
              {typed ? (
                <Button onClick={() => setOpen("numbers")}>{days[days.length - 1]?.day === thaiToday() ? "แก้ตัวเลขวันนี้" : "ใส่ตัวเลขวันนี้"}</Button>
              ) : data.expired ? (
                <Button busy={link.busy} onClick={() => void link.run(connect, "leave")}>
                  เชื่อม TikTok ใหม่
                </Button>
              ) : (
                <Button variant="line" {...read.button} onClick={() => void read.run(async () => setData(await api<ChannelStats>("/v1/hub/channel/refresh", { method: "POST" })))}>
                  <RefreshCw size={16} aria-hidden /> อ่านใหม่ตอนนี้
                </Button>
              )}
              {typed && data.canConnect && (
                <Button variant="line" busy={link.busy} onClick={() => void link.run(connect, "leave")}>
                  <PlatformIcon p="tiktok" size={18} decor /> ให้ TikTok ส่งตัวเลขมาเอง
                </Button>
              )}
              <Problem>{read.error ?? link.error}</Problem>
              <button type="button" onClick={() => setOpen("forget")} className="min-h-11 text-sm text-ink-2 hover:text-bad hover:underline">
                {typed ? "ลบสถิติทั้งหมด" : "ยกเลิกการเชื่อม TikTok"}
              </button>
            </div>
          </Card>
        </div>
      )}

      {open === "numbers" && data && (
        <Modal title="ตัวเลขวันนี้" sub="ดูได้ที่หน้าโปรไฟล์ TikTok ของคุณ" onClose={close}>
          <NumbersForm
            stats={data}
            submit="บันทึก"
            onSaved={(s) => {
              setData(s);
              close();
            }}
          />
        </Modal>
      )}
      {open === "clip" && <ClipForm onSaved={setData} onClose={close} />}
      {open && typeof open === "object" && (
        <ClipForm
          clip={open.clip}
          onSaved={setData}
          onClose={close}
          onDelete={() => {
            close();
            take(open.clip.id, `ลบ “${open.clip.title}” แล้ว`, `/v1/hub/channel/clips/${encodeURIComponent(open.clip.id)}`);
          }}
        />
      )}
      {open === "forget" && (
        <Confirm
          title={typed ? "ลบสถิติทั้งหมด" : "ยกเลิกการเชื่อม TikTok"}
          yes={typed ? "ลบสถิติ" : "ยกเลิกการเชื่อม"}
          danger
          busy={forget.busy}
          error={forget.error}
          onClose={close}
          onYes={() =>
            void forget.run(async () => {
              setData(await api<ChannelStats>("/v1/hub/channel", { method: "DELETE" }));
              setGone([]);
              close();
            })
          }
        >
          {typed ? "ตัวเลขทุกวันและทุกคลิปในหน้านี้จะถูกลบ เอากลับมาไม่ได้" : "Edity จะเลิกอ่านช่องของคุณ และลบตัวเลขที่เก็บไว้ทั้งหมด กราฟย้อนหลังเอากลับมาไม่ได้"}
        </Confirm>
      )}
    </Page>
  );
}

function History({ days, typed, onDelete }: { days: ChannelDay[]; typed: boolean; onDelete: (d: ChannelDay) => void }) {
  const [metric, setMetric] = useState<Metric>("followers");
  const has = METRICS.filter(([k]) => days.some((d) => d[k] !== undefined));
  const [k, label, unit] = has.find(([m]) => m === metric) ?? has[0] ?? METRICS[0];
  const points = seriesOf(days, k);
  return (
    <Card aria-labelledby="trend-h">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <h2 id="trend-h" className="text-xl font-semibold">
          ย้อนหลัง
        </h2>
        {has.length > 1 && <Segmented size="sm" label="ตัวเลขที่แสดงในกราฟ" options={has.map(([m, name]) => [m, name] as const)} value={k} onChange={setMetric} className="max-sm:w-full max-sm:[&>button]:px-2" />}
      </div>
      {points.length > 1 ? (
        <div className="mt-4">
          <Trend key={k} points={points} label={label} unit={unit} />
        </div>
      ) : (
        <p className="mt-4 rounded-2xl bg-n-100 px-4 py-6 text-sm text-ink-2">
          {points.length ? `มีตัวเลขของวันที่ ${thDate(points[0].day)} วันเดียว กราฟขึ้นเมื่อมีวันที่สอง` : "ยังไม่มีตัวเลข กราฟขึ้นเมื่อมีตัวเลขสองวัน"}
        </p>
      )}
      {days.length > 0 && (
        <details className="group mt-3 border-t border-line-2 pt-1">
          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center text-sm text-sky-deep hover:text-ink hover:underline [&::-webkit-details-marker]:hidden">
            <span className="group-open:hidden">ดูตัวเลขทีละวัน</span>
            <span className="hidden group-open:inline">ซ่อนตัวเลขทีละวัน</span>
          </summary>
          <div className="max-h-80 overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-ink-2">
                <tr>
                  <th className="py-2 font-medium">วันที่</th>
                  {has.map(([m, name]) => (
                    <th key={m} className="py-2 text-right font-medium">
                      {name}
                    </th>
                  ))}
                  {typed && <th className="w-11" aria-label="ลบ" />}
                </tr>
              </thead>
              <tbody className="tnum divide-y divide-line-2">
                {days.toReversed().map((d) => (
                  <tr key={d.day}>
                    <td className="py-2">{thDate(d.day)}</td>
                    {has.map(([m]) => (
                      <td key={m} className="py-2 text-right">
                        {d[m]?.toLocaleString("th-TH") ?? "ไม่ได้ใส่"}
                      </td>
                    ))}
                    {typed && (
                      <td className="text-right">
                        <button type="button" onClick={() => onDelete(d)} aria-label={`ลบตัวเลขวันที่ ${thDate(d.day)}`} className="-mr-2 grid size-11 place-items-center rounded-full text-ink-2 transition-colors hover:bg-bad-tint hover:text-bad">
                          <Trash2 size={16} />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </Card>
  );
}

const FIRST = 10;
function Clips({ clips, typed, onAdd, onEdit }: { clips: ChannelClip[]; typed: boolean; onAdd: () => void; onEdit: (c: ChannelClip) => void }) {
  const [by, setBy] = useState<"new" | "views" | "engagement">("new");
  const shown = by === "new" ? clips : clips.toSorted((a, b) => (by === "views" ? b.views - a.views : (b.engagementPct ?? 0) - (a.engagementPct ?? 0)));
  const [all, setAll] = useState(false);
  const seen = clips.filter((c) => c.views > 0);
  const views = seen.reduce((n, c) => n + c.views, 0);
  const reacted = seen.reduce((n, c) => n + c.likes + c.comments + c.shares, 0);
  return (
    <Card aria-labelledby="clips-h">
      <CardHead
        id="clips-h"
        title="คลิป"
        sub={seen.length > 1 ? `ยอดดูเฉลี่ย ${count(Math.round(views / seen.length))} มีส่วนร่วม ${((reacted / views) * 100).toFixed(1)}%` : undefined}
        action={
          typed && clips.length > 0 ? (
            <Button size="sm" variant="line" onClick={onAdd}>
              <Plus size={16} /> เพิ่มคลิป
            </Button>
          ) : undefined
        }
      />
      {clips.length === 0 ? (
        typed ? (
          <Empty
            plain
            icon="video"
            title="ยังไม่มีคลิป"
            action={
              <Button variant="line" onClick={onAdd}>
                <Plus size={17} /> เพิ่มคลิปแรก
              </Button>
            }
          >
            วางลิงก์คลิปและใส่ยอดดู แล้วเทียบกันได้ว่าคลิปไหนคนดูมีส่วนร่วมมากที่สุด
          </Empty>
        ) : (
          <p className="mt-4 text-sm text-ink-2">ช่องนี้ยังไม่มีคลิปสาธารณะ</p>
        )
      ) : (
        <>
          {clips.length > 2 && (
            <Segmented
              size="sm"
              label="เรียงคลิปตาม"
              className="mt-4 max-sm:w-full max-sm:[&>button]:px-2"
              value={by}
              onChange={setBy}
              options={[
                ["new", "ล่าสุด"],
                ["views", "ยอดดู"],
                ["engagement", "การมีส่วนร่วม"],
              ]}
            />
          )}
          <ul className="mt-2 divide-y divide-line-2">
            {(all ? shown : shown.slice(0, FIRST)).map((c) => (
              <li key={c.id} className="flex items-center gap-3.5 py-3.5">
                <Cover clip={c} />
                <div className="min-w-0 flex-1">
                  <a href={c.url} target="_blank" rel="noreferrer" className="line-clamp-2 font-medium hover:underline">
                    {c.title}
                  </a>
                  <dl className="tnum mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-sm text-ink-2">
                    {(
                      [
                        ["ดู", c.views],
                        ["ถูกใจ", c.likes],
                        ["ความเห็น", c.comments],
                        ["แชร์", c.shares],
                      ] as const
                    ).map(([name, v]) => (
                      <div key={name} className="flex gap-1">
                        <dt>{name}</dt>
                        <dd className="font-medium text-ink">{count(v)}</dd>
                      </div>
                    ))}
                    {c.postedAt && (
                      <div>
                        <dt className="sr-only">โพสต์เมื่อ</dt>
                        <dd>{thDate(c.postedAt)}</dd>
                      </div>
                    )}
                  </dl>
                </div>
                {c.engagementPct !== undefined && (
                  <p className="shrink-0 text-right">
                    <span className="tnum block font-semibold">{c.engagementPct}%</span>
                    <span className="block text-xs text-ink-2">มีส่วนร่วม</span>
                  </p>
                )}
                {typed && (
                  <button type="button" onClick={() => onEdit(c)} aria-label={`แก้ตัวเลขของ ${c.title}`} className="-mr-2 grid size-11 shrink-0 place-items-center rounded-full text-ink-2 transition-colors hover:bg-n-100 hover:text-ink">
                    <Pencil size={16} />
                  </button>
                )}
              </li>
            ))}
          </ul>
          {!all && shown.length > FIRST && (
            <Button variant="line" className="mb-4 mt-1 w-full" onClick={() => setAll(true)}>
              ดูอีก {shown.length - FIRST} คลิป
            </Button>
          )}
          <p className="border-t border-line-2 pt-3 text-sm text-ink-2">มีส่วนร่วม คือถูกใจ ความเห็น และแชร์รวมกัน ต่อยอดดู 100 ครั้ง</p>
        </>
      )}
    </Card>
  );
}

/** TikTok's cover works for a few hours; after that, and for a clip typed in, the plain tile */
function Cover({ clip }: { clip: ChannelClip }) {
  const [broken, setBroken] = useState(false);
  return (
    <span className="grid h-16 w-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-n-100 max-sm:hidden">
      {clip.thumb && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element -- TikTok's own cover, a link that changes every few hours
        <img src={clip.thumb} alt="" referrerPolicy="no-referrer" loading="lazy" onError={() => setBroken(true)} className="size-full object-cover" />
      ) : (
        <PlatformIcon p="tiktok" size={18} decor />
      )}
    </span>
  );
}
