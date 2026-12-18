"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";
import { aiStatus } from "@/lib/api/ai";
import { useApi } from "@/lib/api/hooks";
import { useSession } from "@/lib/api/session";
import { PLANNER_STATUS, type PlannerData } from "@/lib/api/types";
import { isVideo, useIntake, type DeskMode } from "@/lib/studio/intake";
import { cn, thDate } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { CardHead, MoreLink } from "@/components/ui/Card";
import { Duo } from "@/components/ui/Duo";
import { Star } from "@/components/ui/Star";
import { Skeleton } from "@/components/ui/Skeleton";

const MAX_CLIPS = 6;

/** first screen: put a clip in and say how to cut it, or see what is next on the calendar */
export function HomeDesk() {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-[minmax(0,1fr)_290px] md:gap-5 xl:grid-cols-[minmax(0,1fr)_356px]">
      <div className="flex flex-col">
        <div className="px-1 pb-5 sm:px-2 sm:pb-6">
          <h1 className="text-3xl font-semibold sm:text-5xl short:text-3xl">วันนี้ตัดคลิปอะไรดี</h1>
          <p className="mt-1 text-base text-n-700">ใส่คลิปแล้วกดตัด หรือเลือกเครื่องมือด้านล่าง</p>
        </div>
        <DropCard />
      </div>
      <div className="flex flex-col">
        {/* น้อง Edity stands on the card: the picture ends where the card begins */}
        <div className="flex h-44 grow items-end justify-center overflow-hidden md:h-auto md:min-h-48">
          <Star size={236} priority className="-mb-11 max-md:!w-52 max-md:-mb-9" />
        </div>
        <NextCard />
      </div>
    </div>
  );
}

function DropCard() {
  const router = useRouter();
  const prepare = useIntake((s) => s.prepare);
  const [clips, setClips] = useState<File[]>([]);
  const [over, setOver] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const add = (list: FileList | null) => {
    const files = Array.from(list ?? []);
    const ok = files.filter(isVideo);
    setNote(ok.length < files.length ? "ใส่ได้เฉพาะไฟล์วิดีโอ" : ok.length + clips.length > MAX_CLIPS ? `ใส่ได้สูงสุด ${MAX_CLIPS} คลิป` : null);
    if (ok.length) setClips((c) => [...c, ...ok].slice(0, MAX_CLIPS));
  };
  const go = (mode: DeskMode) => {
    prepare({ mode, footage: clips });
    router.push("/studio");
  };

  return (
    <div
      className="card flex grow flex-col gap-3.5"
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        add(e.dataTransfer.files);
      }}
    >
      <input
        ref={input}
        type="file"
        accept="video/*,.mov,.mp4,.m4v,.webm"
        multiple
        hidden
        onChange={(e) => {
          add(e.target.files);
          e.target.value = "";
        }}
      />
      {clips.length === 0 ? (
        <button type="button" onClick={() => input.current?.click()} data-over={over ? "" : undefined} className="dropzone flex min-h-44 grow flex-col items-center justify-center px-5 py-8 text-center sm:min-h-64">
          <Duo name="scissors" size={34} />
          <span className="mt-2.5 text-lg font-medium">วางคลิปที่นี่ หรือเลือกไฟล์</span>
          <span className="mt-0.5 text-balance text-sm text-ink-2">
            MP4, MOV, M4V หรือ WebM <span className="whitespace-nowrap">ใส่ได้ {MAX_CLIPS} คลิป</span>
          </span>
        </button>
      ) : (
        <div data-over={over ? "" : undefined} className="dropzone grow p-4 sm:min-h-64">
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-3" aria-label="คลิปที่เลือก">
            {clips.map((f, i) => (
              <ClipThumb key={`${f.name}-${f.lastModified}-${i}`} file={f} onRemove={() => setClips((c) => c.filter((_, j) => j !== i))} />
            ))}
            {clips.length < MAX_CLIPS && (
              <li>
                <button type="button" onClick={() => input.current?.click()} className="grid aspect-[3/4] w-full place-items-center content-center gap-1 rounded-xl bg-white text-sm text-ink-2 shadow-note transition-colors hover:text-ink">
                  <Plus size={20} />
                  เพิ่มคลิป
                </button>
              </li>
            )}
          </ul>
        </div>
      )}
      {note && (
        <p role="alert" className="text-sm text-bad">
          {note}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2.5">
        <Button size="lg" className="!px-3" onClick={() => go("reference")}>
          ตัดตามต้นแบบ
        </Button>
        <Button size="lg" variant="line" className="!px-3 font-semibold" onClick={() => go("brief")}>
          ให้ Edity คิดให้
        </Button>
      </div>
    </div>
  );
}

function ClipThumb({ file, onRemove }: { file: File; onRemove: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const u = URL.createObjectURL(file);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- an object URL must be made and revoked in the same effect
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return (
    <li className="relative aspect-[3/4] overflow-hidden rounded-xl bg-ink">
      {url && <video src={`${url}#t=0.1`} muted playsInline preload="metadata" className="h-full w-full object-cover" />}
      <p className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-ink/80 to-transparent px-2 pb-1.5 pt-5 text-xs text-white">{file.name}</p>
      <button type="button" onClick={onRemove} aria-label={`เอา ${file.name} ออก`} className="absolute right-1 top-1 grid size-8 place-items-center rounded-full bg-white/90 text-ink before:absolute before:-inset-1.5 before:content-['']">
        <X size={15} />
      </button>
    </li>
  );
}

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** signed in: the next things on the planner. Signed out: what an account gives */
function NextCard() {
  const ready = useSession((s) => s.ready);
  const user = useSession((s) => s.user);
  if (ready && user) return <NextUp />;
  return <Welcome />;
}

function NextUp() {
  const { data, error } = useApi<PlannerData>("/v1/hub/planner");
  const t = today();
  const next = (data?.items ?? [])
    .filter((i) => i.date && i.date >= t && i.status !== "posted")
    .sort((a, b) => `${a.date} ${a.time ?? "99"}`.localeCompare(`${b.date} ${b.time ?? "99"}`))
    .slice(0, 3);
  return (
    <section className="card relative" aria-labelledby="next-up">
      <CardHead id="next-up" title="งานถัดไป" action={<MoreLink href="/hub/planner">แพลนเนอร์</MoreLink>} />
      {!data && !error ? (
        <div className="mt-3 space-y-2" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-14 rounded-xl" />
          ))}
        </div>
      ) : next.length ? (
        <ul className="mt-1.5">
          {next.map((i) => {
            const [day, month] = thDate(i.date!).split(" ");
            return (
              <li key={i.id}>
                <Link href="/hub/planner" className="-mx-2 flex items-center gap-4 rounded-2xl px-2 py-2 transition-colors hover:bg-n-100">
                  <span className="w-11 shrink-0 text-center">
                    <span className="tnum block text-xl font-semibold leading-7">{day}</span>
                    <span className="block text-xs text-ink-2">{month}</span>
                  </span>
                  <span aria-hidden className={cn("h-9 w-1 shrink-0 rounded-full", i.date === t ? "bg-alert" : i.kind === "job" ? "bg-[#6aa9ee]" : "bg-[#a6afbb]")} />
                  <span className="min-w-0">
                    <span className="block truncate text-[0.9375rem] font-medium">{i.title}</span>
                    <span className="block truncate text-sm text-ink-2">{[i.date === t ? "วันนี้" : null, i.time, i.brand || PLANNER_STATUS[i.status]].filter(Boolean).join(" ")}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="mt-2">
          <p className="text-sm text-ink-2">{error ? "ตอนนี้โหลดแพลนเนอร์ไม่ได้ ลองเปิดหน้านี้ใหม่อีกครั้ง" : "ยังไม่มีงานข้างหน้า ใส่วันถ่ายและวันลงโพสต์ไว้ แล้วจะขึ้นที่นี่"}</p>
          <ButtonLink href="/hub/planner" variant="line" className="mt-4 w-full">
            เปิดแพลนเนอร์
          </ButtonLink>
        </div>
      )}
    </section>
  );
}

function Welcome() {
  const [bonus, setBonus] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    aiStatus()
      .then((s) => live && setBonus(s.credits?.signupBonus || null))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  return (
    <section className="card relative" aria-labelledby="welcome">
      <h2 id="welcome" className="text-xl font-semibold">
        {bonus ? `สมัครใหม่ได้ ${bonus} เครดิตฟรี` : "เริ่มใช้ได้ฟรี"}
      </h2>
      <p className="mt-1 text-sm text-ink-2">บัญชีเดียวใช้ได้ทั้งตัดคลิป เก็บคลิป ลงแผนโพสต์ รับงาน และจ้างครีเอเตอร์</p>
      <ButtonLink href="/auth/sign-up" variant="line" size="lg" className="mt-4 w-full font-semibold">
        สมัครสมาชิก
      </ButtonLink>
      <p className="mt-2 text-center text-sm text-ink-2">
        มีบัญชีแล้ว{" "}
        <Link href="/auth/sign-in" className="inline-flex min-h-11 items-center font-medium text-sky-deep hover:text-ink hover:underline">
          เข้าสู่ระบบ
        </Link>
      </p>
    </section>
  );
}
