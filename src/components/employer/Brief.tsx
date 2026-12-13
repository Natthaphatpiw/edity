"use client";

/**
 * "ให้ AI ช่วยหา": the employer writes a brief, Edity answers with up to five creators, each with
 * a fit score, the reasons, and what to check before hiring (POST /v1/employer/match).
 * The last answer is kept for the browser tab, so going to a profile and back does not lose it.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useSyncExternalStore } from "react";
import { BadgeCheck, ChevronDown, Loader2 } from "lucide-react";
import { api, needsPlan } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import { useSession } from "@/lib/api/session";
import type { CreatorCard, DealType, MarketCategory, MatchRequest, MatchResponse, MatchResult, Platform } from "@/lib/api/types";
import { baht, cn, count } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Dash, SampleTag } from "@/components/ui/Marks";
import { PlatformIcon } from "@/components/ui/Platform";
import { Initial } from "@/components/shell/AccountButton";
import { Empty, Field, NumberInput } from "@/components/workspace/form";
import { CreatorAvailability, CreatorRating, SaveToggle, topPlatform } from "@/components/market/CreatorCard";
import { CATEGORY_OPTIONS, DEAL_OPTIONS, Dropdown, FOLLOWER_STEPS, PLATFORM_OPTIONS } from "./controls";
import { checksOf, CreatorFacts, FactsHelp } from "./CreatorFacts";
import { InviteBar } from "./InviteBar";
import { PlanLimit, useEmployerPlan } from "./plan-state";

const BRIEF_MIN = 20;
const BRIEF_MAX = 1500;
export const MATCH_RESULT_ID = "match-result";

const EXAMPLES = [
  ["เซรั่มสำหรับผิวแพ้ง่าย", "ขายเซรั่มวิตามินซีสำหรับผิวแพ้ง่าย ลูกค้าเป็นผู้หญิงวัยทำงานอายุ 25-34 อยากได้คลิปรีวิวใช้จริง 7 วัน พูดตรง ๆ ลง TikTok พร้อมปักตะกร้า"],
  ["ขนมคลีนส่งทั่วประเทศ", "ร้านขนมคลีนโปรตีนสูง ส่งทั่วประเทศ ลูกค้าเป็นคนออกกำลังกายและคนคุมน้ำหนัก อยากได้คลิปแกะกล่องชิมจริง บอกรสชาติตามจริง ยาวไม่เกิน 45 วินาที"],
  ["ที่นอนสัตว์เลี้ยง", "ขายที่นอนสัตว์เลี้ยงถอดซักได้ ลูกค้าเป็นคนเลี้ยงหมาแมวในคอนโด อยากได้คลิปเล่าเรื่องน้องใช้จริงที่บ้าน โทนอบอุ่น ลง Instagram และ TikTok"],
] as const;

/* ---- the last answer, kept for this tab ---- */
const KEY = "edity:employer:match";
type Kept = { uid: string; req: MatchRequest; res: MatchResponse };
let kept: Kept | null | undefined;
const watchers = new Set<() => void>();
const watch = (f: () => void) => {
  watchers.add(f);
  return () => {
    watchers.delete(f);
  };
};

function readKept(): Kept | null {
  if (kept !== undefined) return kept;
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(KEY);
    const v = raw ? (JSON.parse(raw) as Kept) : null;
    kept = v && typeof v.req?.brief === "string" && Array.isArray(v.res?.results) ? v : null;
  } catch {
    kept = null;
  }
  return kept;
}

function keep(v: Kept | null) {
  kept = v;
  try {
    if (v) window.sessionStorage.setItem(KEY, JSON.stringify(v));
    else window.sessionStorage.removeItem(KEY);
  } catch {
    /* storage is off (private window): the answer just lasts until the page is closed */
  }
  watchers.forEach((f) => f());
}

/** a star pressed in the answer: the kept copy follows, read fresh so two quick presses both land */
function markSaved(creatorId: string, saved: boolean) {
  const now = readKept();
  if (!now) return;
  keep({ ...now, res: { ...now.res, results: now.res.results.map((r) => (r.creator.id === creatorId ? { ...r, creator: { ...r.creator, saved } } : r)) } });
}

function useKept(uid: string | undefined) {
  const v = useSyncExternalStore(watch, readKept, () => null);
  return v && v.uid === uid ? v : null;
}

/** the last AI Match of this account, for picking people from it elsewhere */
export function useLastMatch() {
  return useKept(useSession((s) => s.user?.id));
}

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------------- the brief ---------------- */
export function BriefBox({ compact }: { compact?: boolean }) {
  const router = useRouter();
  const user = useSession((s) => s.user);
  const refreshCredits = useSession((s) => s.refreshCredits);
  const id = useId();
  const area = useRef<HTMLTextAreaElement>(null);

  // on the find page the brief that produced the answer below stays in the box
  const [last] = useState(() => {
    const k = compact ? null : readKept();
    return k && k.uid === user?.id ? k.req : null;
  });
  const [brief, setBrief] = useState(last?.brief ?? "");
  const [category, setCategory] = useState<MarketCategory | "">(last?.category ?? "");
  const [platform, setPlatform] = useState<Platform | "">(last?.platform ?? "");
  const [budgetMax, setBudgetMax] = useState(last?.budgetMax ? String(last.budgetMax) : "");
  const [followerMin, setFollowerMin] = useState(last?.followerMin ? String(last.followerMin) : "");
  const [dealType, setDealType] = useState<DealType | "">(last?.dealType ?? "");
  const set = [category, platform, budgetMax, followerMin, dealType].filter(Boolean).length;
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [limit, setLimit] = useState<string | null>(null);
  const plan = useEmployerPlan();
  const perMonth = plan.data ? plan.data.plans[plan.data.plan].aiMatchesPerMonth : -1;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !user) return;
    const text = brief.trim();
    if (text.length < BRIEF_MIN) {
      setError(
        text.length === 0
          ? `ยังไม่ได้เล่างาน บอกว่าขายอะไร ขายให้ใคร และอยากได้คลิปแบบไหน อย่างน้อย ${BRIEF_MIN} ตัวอักษร`
          : `เล่าเพิ่มอีกนิด อย่างน้อย ${BRIEF_MIN} ตัวอักษร ตอนนี้มี ${text.length} ตัว`,
      );
      area.current?.focus();
      return;
    }
    const req: MatchRequest = {
      brief: text,
      ...(category ? { category } : {}),
      ...(platform ? { platform } : {}),
      ...(Number(budgetMax) > 0 ? { budgetMax: Number(budgetMax) } : {}),
      ...(Number(followerMin) > 0 ? { followerMin: Number(followerMin) } : {}),
      ...(dealType ? { dealType } : {}),
    };
    setBusy(true);
    setError(null);
    setLimit(null);
    try {
      const res = await api<MatchResponse>("/v1/employer/match", { body: req });
      keep({ uid: user.id, req, res });
      void refreshCredits();
      plan.reload();
      if (compact) router.push(`/employer/find#${MATCH_RESULT_ID}`);
      else
        requestAnimationFrame(() => {
          const el = document.getElementById(MATCH_RESULT_ID);
          el?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
          el?.querySelector<HTMLElement>("[data-result-heading]")?.focus({ preventScroll: true });
        });
    } catch (er) {
      if (needsPlan(er)) setLimit((er as Error).message);
      else setError((er as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate aria-busy={busy}>
      <label htmlFor={id} className="block text-[14px] font-semibold">
        เล่าว่าขายอะไร ขายให้ใคร และอยากได้คลิปแบบไหน
      </label>
      <div className="mt-2 rounded-[16px] border border-line bg-white transition-colors focus-within:border-sky-deep">
        <textarea
          id={id}
          ref={area}
          value={brief}
          onChange={(e) => {
            setBrief(e.target.value);
            if (error) setError(null);
          }}
          rows={compact ? 3 : 4}
          maxLength={BRIEF_MAX}
          readOnly={busy}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-err` : `${id}-cost`}
          placeholder="เช่น ขายสบู่สมุนไพรทำมือ ลูกค้าเป็นคนผิวแพ้ง่ายอายุ 25-40 อยากได้คลิปรีวิวใช้จริง พูดตรง ๆ ลง TikTok งบคนละไม่เกิน 3,000 บาท"
          className="block w-full resize-none rounded-t-[16px] bg-transparent px-4 pb-2 pt-3.5 text-[16px] leading-relaxed text-ink outline-none placeholder:text-muted"
        />

        {more && (
          <div id={`${id}-more`} className="grid gap-x-3 gap-y-4 border-t border-line-2 px-4 py-4 sm:grid-cols-2 xl:grid-cols-3">
            <Field label="หมวดสินค้า">
              <Dropdown value={category} onChange={setCategory} options={[["", "ไม่กำหนด"], ...CATEGORY_OPTIONS]} />
            </Field>
            <Field label="ช่องทางที่อยากให้ลง">
              <Dropdown value={platform} onChange={setPlatform} options={[["", "ไม่กำหนด"], ...PLATFORM_OPTIONS]} />
            </Field>
            <Field label="งบต่อครีเอเตอร์ 1 คน">
              <NumberInput value={budgetMax} onChange={setBudgetMax} suffix="บาท" placeholder="ไม่กำหนด" />
            </Field>
            <Field label="ผู้ติดตามขั้นต่ำ">
              <Dropdown value={followerMin} onChange={setFollowerMin} options={[["", "ไม่กำหนด"], ...FOLLOWER_STEPS]} />
            </Field>
            <Field label="รูปแบบค่าตอบแทน">
              <Dropdown value={dealType} onChange={setDealType} options={[["", "ไม่กำหนด"], ...DEAL_OPTIONS]} />
            </Field>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-line-2 px-2.5 py-2.5">
          <button
            type="button"
            aria-expanded={more}
            aria-controls={`${id}-more`}
            onClick={() => setMore((v) => !v)}
            className="inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-[14px] font-medium text-ink-2 transition-colors hover:bg-n-100 hover:text-ink"
          >
            ตั้งเงื่อนไขเพิ่ม
            {set > 0 && <span className="tnum">({set})</span>}
            <ChevronDown size={16} className={cn("transition-transform", more && "rotate-180")} aria-hidden />
          </button>
          <Button type="submit" disabled={busy} className="max-sm:w-full">
            {busy && <Loader2 size={16} className="animate-spin" aria-hidden />}
            {busy ? "กำลังหา" : "หาครีเอเตอร์จากบรีฟนี้"}
          </Button>
        </div>
      </div>

      <div role="status" className="mt-2.5 text-[14px]">
        {busy && <p className="font-medium">กำลังอ่านบรีฟและโปรไฟล์ครีเอเตอร์ ใช้เวลาราว 10 วินาที</p>}
      </div>
      {error && (
        <p id={`${id}-err`} role="alert" className="text-[14px] text-bad">
          {error}
        </p>
      )}
      {limit && (
        <div className="mb-3">
          <PlanLimit
            message={limit}
            onUpgraded={() => {
              setLimit(null);
              plan.reload();
            }}
          />
        </div>
      )}

      {!busy && (
        <>
          <p className="flex flex-wrap items-center gap-x-3 text-[14px] text-ink-2">
            <span>ลองจากตัวอย่าง</span>
            {EXAMPLES.map(([label, text]) => (
              <button
                key={label}
                type="button"
                onClick={() => {
                  setBrief(text);
                  setError(null);
                  area.current?.focus();
                }}
                className="inline-flex min-h-10 items-center text-left font-medium text-ink underline decoration-n-300 underline-offset-4 hover:decoration-ink"
              >
                {label}
              </button>
            ))}
          </p>
          <p id={`${id}-cost`} className="mt-1 max-w-[70ch] text-[13.5px] leading-relaxed text-ink-2">
            {plan.data && perMonth >= 0 && (
              <>
                เดือนนี้ใช้ไป{" "}
                <span className="tnum">
                  {Math.min(plan.data.matchesThisMonth, perMonth)} จาก {perMonth}
                </span>{" "}
                ครั้ง{" "}
              </>
            )}
            {user?.status === "trial" ? (
              "บัญชีทดลองใช้ฟรี หาครีเอเตอร์ด้วย AI ได้โดยไม่ตัดเครดิต"
            ) : (
              <>
                ใช้ประมาณ 2 เครดิตต่อครั้ง{user ? <> ตอนนี้คุณมี <span className="tnum">{user.credits.toLocaleString("th-TH")}</span> เครดิต</> : null} ถ้าเครดิตไม่พอ
                Edity ยังจัดอันดับให้จากข้อมูลในโปรไฟล์ แต่ AI จะไม่ได้อ่านบรีฟ
              </>
            )}
          </p>
        </>
      )}
    </form>
  );
}

/* ---------------- the answer ---------------- */
export function MatchResults() {
  const user = useSession((s) => s.user);
  const k = useKept(user?.id);
  // the kept answer can be older than a star pressed elsewhere (a profile page, the saved list)
  const savedNow = useApi<{ items: CreatorCard[] }>(k ? "/v1/employer/saved" : null, [user?.id]);
  if (!k) return null;
  const { res } = k;
  const n = res.results.length;
  const savedIds = savedNow.data ? new Set(savedNow.data.items.map((c) => c.id)) : null;

  return (
    <section id={MATCH_RESULT_ID} aria-labelledby={`${MATCH_RESULT_ID}-h`} className="mt-8 scroll-mt-28 lg:scroll-mt-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 id={`${MATCH_RESULT_ID}-h`} data-result-heading tabIndex={-1} className="text-[1.15rem] font-bold leading-tight outline-none">
          {n > 0 ? (
            <>
              ครีเอเตอร์ที่เข้ากับบรีฟนี้ <span className="tnum">{n}</span> คน
            </>
          ) : (
            "ผลการหาจากบรีฟ"
          )}
        </h3>
        <button type="button" onClick={() => keep(null)} className="inline-flex min-h-10 items-center text-[13.5px] text-ink-2 underline decoration-n-300 underline-offset-4 hover:text-ink hover:decoration-ink">
          ล้างผลนี้
        </button>
      </div>

      {n === 0 ? (
        <div className="mt-3">
          {res.considered === 0 ? (
            <Empty title="ยังไม่มีครีเอเตอร์ที่เปิดโปรไฟล์ให้เทียบ" action={<ButtonLink href="/employer/jobs/new">ลงประกาศงาน</ButtonLink>}>
              ครีเอเตอร์กำลังทยอยเปิดโปรไฟล์ ระหว่างนี้ลงประกาศงานไว้ได้ คนที่สนใจจะยื่นข้อเสนอเข้ามาเอง ครั้งนี้ไม่ได้ใช้เครดิต
            </Empty>
          ) : (
            <Empty title="ไม่พบคนที่เข้ากับบรีฟนี้">
              เทียบจากครีเอเตอร์ <span className="tnum">{res.considered}</span> คนแล้วยังไม่มีใครตรง ลองเล่าบรีฟให้กว้างขึ้น เอาเงื่อนไขออกบางข้อ หรือเลือกดูเองด้านล่าง
            </Empty>
          )}
        </div>
      ) : (
        <>
          {res.summary && (
            <p className="mt-2 max-w-[72ch] text-[15.5px] leading-relaxed">
              <span className="font-semibold">Edity เข้าใจว่า</span> {res.summary.replace(/^Edity\s*เข้าใจว่า\s*/, "")}
            </p>
          )}
          {res.by === "rules" && (
            <p className="mt-3 max-w-[72ch] rounded-[12px] bg-n-50 px-4 py-3 text-[14.5px] leading-relaxed">
              {res.fallback === "credits" ? (
                <>
                  เครดิตไม่พอให้ AI อ่านบรีฟ อันดับนี้จึงเรียงจากข้อมูลในโปรไฟล์เท่านั้น คือหมวด ช่องทาง ผู้ติดตาม และราคา{" "}
                  <Link href="/account#credits" className="font-semibold underline underline-offset-4">
                    ดูเครดิตและวิธีเติม
                  </Link>{" "}
                  แล้วกดหาอีกครั้งเพื่อให้ AI อ่านบรีฟ
                </>
              ) : res.fallback === "unavailable" ? (
                "ตอนนี้ AI ใช้ไม่ได้ อันดับนี้จึงเรียงจากข้อมูลในโปรไฟล์เท่านั้น คือหมวด ช่องทาง ผู้ติดตาม และราคา ลองกดหาอีกครั้งในอีกสักครู่"
              ) : (
                "อันดับนี้เรียงจากข้อมูลในโปรไฟล์เท่านั้น คือหมวด ช่องทาง ผู้ติดตาม และราคา AI ไม่ได้อ่านบรีฟ"
              )}
              {/* without a category the rules cannot tell a snack brief from a serum brief */}
              {!k.req.category && " ถ้าอยากได้อันดับที่ตรงขึ้นตอนนี้ เลือกหมวดสินค้าใน “ตั้งเงื่อนไขเพิ่ม” แล้วกดหาอีกครั้ง"}
            </p>
          )}
          <p className="mt-2 text-[13.5px] text-ink-2">
            เทียบจากครีเอเตอร์ที่เปิดโปรไฟล์อยู่ <span className="tnum">{res.considered}</span> คน คะแนนบอกว่าเข้ากับบรีฟนี้แค่ไหน ไม่ได้บอกว่าใครเก่งกว่า
          </p>

          <ol className="mt-4 divide-y divide-line-2 rounded-[16px] border border-line bg-white">
            {res.results.map((r, i) => (
              <ResultRow key={r.creator.id} r={r} rank={i + 1} budgetMax={k.req.budgetMax} saved={savedIds ? savedIds.has(r.creator.id) : !!r.creator.saved} onSaved={(v) => markSaved(r.creator.id, v)} />
            ))}
          </ol>
          <div className="mt-2">
            <FactsHelp />
          </div>
          <InviteBar key={res.results.map((r) => r.creator.id).join()} creators={res.results.map((r) => r.creator)} />
          <p className="mt-3 text-[13.5px] text-ink-2">ยังไม่ใช่คนที่มองหา แก้บรีฟด้านบนแล้วกดหาอีกครั้ง หรือเลือกดูเองจากรายชื่อด้านล่าง</p>
        </>
      )}
    </section>
  );
}

function ResultRow({ r, rank, budgetMax, saved, onSaved }: { r: MatchResult; rank: number; budgetMax?: number; saved: boolean; onSaved: (saved: boolean) => void }) {
  const c = r.creator;
  const top = topPlatform(c);
  const score = Math.max(0, Math.min(100, Math.round(r.score)));
  const [saveError, setSaveError] = useState<string | null>(null);
  const checks = [...(r.caution ? [r.caution] : []), ...checksOf(c, budgetMax)].slice(0, 3);

  return (
    <li className="grid grid-cols-[2rem_minmax(0,1fr)] gap-x-3 p-4 sm:p-5 md:grid-cols-[2.25rem_minmax(0,1fr)_10.5rem] md:gap-x-5">
      <p className="tnum pt-1.5 text-[1.5rem] font-bold leading-none">
        <span className="sr-only">อันดับ </span>
        {rank}
      </p>

      <div className="flex min-w-0 items-start gap-3">
        <Initial name={c.name} size={44} image={c.avatar} />
        <div className="min-w-0 pt-0.5">
          <p className="flex flex-wrap items-center gap-x-1.5 text-[16px] font-semibold leading-snug">
            <span className="min-w-0 break-words">{c.name}</span>
            {c.verified && <BadgeCheck size={16} className="shrink-0 text-sky-deep" aria-label="ยืนยันตัวตนแล้ว" />}
            {c.demo && <SampleTag className="shrink-0" />}
          </p>
          <p className="line-clamp-2 text-[14px] text-ink-2">{c.tagline || `@${c.handle}`}</p>
          <div className="mt-1.5">
            <CreatorFacts c={c} />
          </div>
        </div>
      </div>

      <div className="col-span-2 mt-3.5 md:col-span-1 md:col-start-3 md:row-span-2 md:row-start-1 md:mt-0.5">
        <p className="flex items-baseline gap-1.5">
          <span className="tnum text-[1.5rem] font-bold leading-none">{score}</span>
          <span className="tnum text-[13px] text-ink-2">/ 100 เข้ากับบรีฟ</span>
        </p>
        <div aria-hidden className="mt-2 h-1 overflow-hidden rounded-full bg-n-100">
          <div className="h-full rounded-full bg-ink" style={{ width: `${score}%` }} />
        </div>
      </div>

      <div className="col-span-2 mt-3.5 min-w-0 md:col-span-1 md:col-start-2">
        {r.reasons.length > 0 && (
          <ul className="grid gap-1.5 text-[15px] leading-snug">
            {r.reasons.map((t) => (
              <li key={t} className="flex gap-2.5">
                <Dash />
                <span className="min-w-0">{t}</span>
              </li>
            ))}
          </ul>
        )}
        {checks.length > 0 && (
          <div className="mt-3 border-t border-dashed border-line pt-3 text-[14.5px] leading-snug">
            <p className="font-semibold">ควรเช็กก่อนจ้าง</p>
            <ul className="mt-1 grid gap-1 text-ink-2">
              {checks.map((t) => (
                <li key={t} className="flex gap-2.5">
                  <Dash />
                  <span className="min-w-0">{t}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <p className="mt-3.5 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[13.5px] text-ink-2">
          {top && (
            <span className="inline-flex items-center gap-1.5">
              <PlatformIcon p={top.platform} size={15} />
              <span>
                ผู้ติดตาม <span className="tnum font-semibold text-ink">{count(top.followers)}</span>
              </span>
            </span>
          )}
          {top && top.avgViews > 0 && (
            <span>
              ยอดดูเฉลี่ย <span className="tnum">{count(top.avgViews)}</span>
            </span>
          )}
          <span>
            {c.rateFrom > 0 ? (
              <>
                เริ่มต้น <span className="tnum font-semibold text-ink">{baht(c.rateFrom)}</span>
              </>
            ) : (
              "ยังไม่ระบุราคา"
            )}
          </span>
          <CreatorAvailability c={c} />
          <CreatorRating c={c} />
        </p>

        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          <ButtonLink href={`/hire/creators/${c.handle}`} variant="line" size="sm" className="h-10 px-4">
            ดูโปรไฟล์
          </ButtonLink>
          <SaveToggle creatorId={c.id} name={c.name} saved={saved} withText onChange={onSaved} onError={setSaveError} />
        </div>
        {saveError && (
          <p role="alert" className="mt-2 text-[13px] text-bad">
            {saveError}
          </p>
        )}
      </div>
    </li>
  );
}
