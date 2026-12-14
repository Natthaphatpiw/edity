"use client";

import Link from "next/link";
import { useApi } from "@/lib/api/hooks";
import { useSession } from "@/lib/api/session";
import type { HubOverview, PlanState, PlannerData, PlannerItem } from "@/lib/api/types";
import { PLANNER_STATUS } from "@/lib/api/types";
import { fileSize, PROFILE_FIELD } from "@/lib/market/labels";
import { baht, cn, thDate } from "@/lib/util/format";
import { ButtonLink } from "@/components/ui/Button";
import { Mark } from "@/components/ui/Marks";
import { Page } from "@/components/workspace/WorkspaceShell";
import { summarise, ymd } from "./planner/shared";

/** what the hub is for, in the order a clip goes through it */
const PATH = [
  { href: "/studio", title: "ตัดคลิป", text: "ให้ AI ตัด แล้วเก็บเข้าคลัง" },
  { href: "/hub/videos", title: "ส่งให้ตรวจ", text: "ลูกค้าปักคอมเมนต์ในคลิป" },
  { href: "/hub/finance", title: "เก็บเงิน", text: "ใบแจ้งหนี้และยอดค้างจ่าย" },
  { href: "/hub/mediakit", title: "ได้งานต่อ", text: "ส่งมีเดียคิทให้แบรนด์" },
];

/** the one thing to do next, decided from where the creator stands */
function nextStep(o: HubOverview): { title: string; body: string; href: string; cta: string } | null {
  if (o.profile.status !== "published")
    return {
      title: o.profile.status === "none" || o.profile.missing.length === 4 ? "ลงทะเบียนครีเอเตอร์" : "กรอกโปรไฟล์ให้ครบ แล้วเปิดให้นายจ้างเห็น",
      body: "โปรไฟล์คือสิ่งที่นายจ้างใช้ตัดสินใจ กรอกครั้งเดียว ใช้ได้ทั้งตอนขายบริการและตอนยื่นข้อเสนองาน",
      href: "/hub/profile",
      cta: o.profile.missing.length === 4 ? "เริ่มลงทะเบียน" : "กรอกต่อ",
    };
  if (o.services.published === 0)
    return {
      title: o.services.draft ? "บริการของคุณยังเป็นฉบับร่าง" : "ลงบริการแรกของคุณ",
      body: "ตั้งแพ็กเกจและราคา นายจ้างที่เจอโปรไฟล์จะสั่งงานได้เลย ไม่ต้องคุยราคากันใหม่ทุกครั้ง",
      href: o.services.draft ? "/hub/services" : "/hub/services/new",
      cta: o.services.draft ? "ไปเปิดขาย" : "ลงบริการ",
    };
  return null;
}

export function HubHome() {
  const user = useSession((s) => s.user);
  const { data: o, error } = useApi<HubOverview>("/v1/hub/overview");
  const { data: planner } = useApi<PlannerData>("/v1/hub/planner");
  const { data: plan } = useApi<PlanState>("/v1/hub/plan");

  const step = o ? nextStep(o) : null;
  const t = ymd(new Date());
  const dated = (planner?.items ?? []).filter((i): i is PlannerItem & { date: string } => !!i.date);
  const upcoming = dated.filter((i) => i.date >= t && i.status !== "posted").slice(0, 5);
  // the same sums and the same "late" rule as the planner, so the two pages never disagree
  const sum = planner ? summarise(planner.items, planner.orders, t.slice(0, 7), t) : null;
  const late = sum?.lists.late ?? [];
  const received = sum?.paid ?? 0;
  const waiting = sum?.waiting ?? 0;

  // what is waiting on the creator, most pressing first; lines with nothing in them are left out
  const todo = o
    ? ([
        o.invitesNew > 0 && { n: o.invitesNew, text: "คำชวนร่วมแคมเปญรอคุณตอบ", href: "/hub/deals" },
        o.inquiriesNew > 0 && { n: o.inquiriesNew, text: "แบรนด์ทักมาจากมีเดียคิท", href: "/hub/deals" },
        o.ordersToDo > 0 && { n: o.ordersToDo, text: "ออเดอร์รอคุณส่งงานหรือโพสต์", href: "/hub/deals" },
        late.length > 0 && { n: late.length, text: "รายการในแพลนเนอร์เลยกำหนด", href: "/hub/planner" },
        o.overduePayments > 0 && { n: o.overduePayments, text: "งานที่โพสต์แล้วเกิน 15 วัน ยังไม่ได้รับเงิน", href: "/hub/finance" },
        o.jobsForMe > 0 && { n: o.jobsForMe, text: "ประกาศงานเปิดรับในหมวดของคุณ", href: "/jobs" },
        o.proposalsWaiting > 0 && { n: o.proposalsWaiting, text: "ข้อเสนอที่ยื่นไป รอนายจ้างตอบ", href: "/jobs" },
      ].filter(Boolean) as { n: number; text: string; href: string }[])
    : [];

  return (
    <Page>
      <h1 className="text-2xl font-bold leading-tight">{user ? `สวัสดี ${user.name}` : "Creator Hub"}</h1>
      {error && <p className="mt-3 text-sm text-bad">{error}</p>}

      <nav aria-label="หนึ่งคลิปตั้งแต่ตัดจนได้งานต่อ" className="mt-4 border-y border-line-2">
        <ol className="grid grid-cols-2 gap-x-6 @3xl:grid-cols-4">
          {PATH.map(({ href, title, text }) => (
            <li key={href}>
              <Link href={href} className="group block h-full py-3">
                <span className="block text-base font-semibold leading-snug underline decoration-transparent underline-offset-4 transition-colors group-hover:decoration-ink">{title}</span>
                <span className="mt-0.5 block text-sm leading-snug text-ink-2">{text}</span>
              </Link>
            </li>
          ))}
        </ol>
      </nav>

      <div className="mt-7 grid gap-x-12 gap-y-10 @2xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          {step && (
            <section aria-labelledby="next-h" className="rounded-2xl bg-desk-2 p-5 sm:p-6">
              <h2 id="next-h" className="text-lg font-bold leading-snug">
                {step.title}
              </h2>
              <p className="mt-1.5 max-w-[54ch] text-base text-ink-2">{step.body}</p>
              {o && o.profile.status !== "published" && o.profile.missing.length < 4 && (
                <ul className="mt-4 grid gap-1.5 text-sm">
                  {Object.entries(PROFILE_FIELD).map(([k, label]) => {
                    const done = !o.profile.missing.includes(k);
                    return (
                      <li key={k} className={cn("flex items-center gap-2", done && "text-ink-2")}>
                        <Mark kind={done ? "tick" : "wait"} className={cn("h-[18px] w-[18px]", done ? "text-good" : "text-n-500")} />
                        {label}
                      </li>
                    );
                  })}
                </ul>
              )}
              <ButtonLink href={step.href} className="mt-5">
                {step.cta}
              </ButtonLink>
            </section>
          )}

          <section aria-labelledby="todo-h" className={cn(step && "mt-10")}>
            <h2 id="todo-h" className="text-lg font-bold">
              รอคุณอยู่
            </h2>
            {!o ? (
              <div className="mt-3 h-24 animate-pulse rounded-xl bg-n-50" />
            ) : todo.length ? (
              <ul className="mt-2 divide-y divide-line-2 border-y border-line-2">
                {todo.map((x) => (
                  <li key={x.text}>
                    <Link href={x.href} className="group flex items-center gap-3 py-3 text-base hover:text-sky-deep">
                      <span className="min-w-0 flex-1">{x.text}</span>
                      <span className="tnum shrink-0 text-lg font-bold">{x.n}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-base text-ink-2">ไม่มีอะไรค้าง {o.profile.status === "published" ? "ลองดูงานจากแบรนด์ หรือวางแผนคลิปถัดไปในแพลนเนอร์" : ""}</p>
            )}
          </section>

          <section aria-labelledby="up-h" className="mt-10">
            <div className="flex items-baseline justify-between gap-3">
              <h2 id="up-h" className="text-lg font-bold">
                ที่จะถึงในแพลนเนอร์
              </h2>
              <Link href="/hub/planner" className="inline-flex min-h-10 items-center text-sm font-medium text-sky-deep hover:underline">
                เปิดแพลนเนอร์
              </Link>
            </div>
            {!planner ? (
              <div className="mt-3 h-24 animate-pulse rounded-xl bg-n-50" />
            ) : upcoming.length ? (
              <ul className="mt-2 divide-y divide-line-2 border-y border-line-2">
                {upcoming.map((i) => (
                  <li key={i.id} className="grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-baseline gap-3 py-2.5 text-base">
                    <span className="tnum text-sm text-ink-2">{i.date === t ? "วันนี้" : thDate(i.date)}</span>
                    <span className="min-w-0 truncate">
                      {i.title}
                      {i.brand && <span className="ml-2 text-ink-2">{i.brand}</span>}
                    </span>
                    <span className="shrink-0 text-sm text-ink-2">{PLANNER_STATUS[i.status]}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-base text-ink-2">
                ยังไม่มีรายการที่ลงวันไว้{" "}
                <Link href="/hub/planner" className="font-medium text-ink underline underline-offset-4 hover:text-sky-deep">
                  จดไอเดียหรืองานแรก
                </Link>
              </p>
            )}
          </section>
        </div>

        <aside className="min-w-0 space-y-9">
          <section aria-labelledby="money-h">
            <h2 id="money-h" className="text-base font-semibold">
              รายรับเดือนนี้
            </h2>
            <p className="tnum mt-1 text-3xl font-bold leading-none">{baht(received)}</p>
            <p className="mt-2 text-sm text-ink-2">
              {waiting > 0 ? (
                <>
                  รอรับอีก <span className="tnum font-medium text-ink">{baht(waiting)}</span>
                </>
              ) : (
                "ไม่มียอดที่รอรับ"
              )}
            </p>
            <p className="mt-0.5 text-sm text-ink-2">นับจากแพลนเนอร์และออเดอร์บน Edity</p>
          </section>

          {o && o.profile.status !== "none" && (
            <section aria-labelledby="pf-h">
              <h2 id="pf-h" className="text-base font-semibold">
                โปรไฟล์
              </h2>
              <p className="mt-1.5 flex items-center gap-2 text-base">
                <Mark kind={o.profile.status === "published" ? "tick" : "wait"} className={cn("h-[18px] w-[18px]", o.profile.status === "published" ? "text-good" : "text-n-500")} />
                {o.profile.status === "published" ? "นายจ้างค้นเจอได้" : "ฉบับร่าง ยังไม่มีใครเห็น"}
              </p>
              <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                {o.profile.status === "published" && o.profile.handle && (
                  <Link href={`/hire/creators/${o.profile.handle}`} className="inline-flex min-h-10 items-center gap-1 font-medium text-sky-deep hover:underline">
                    ดูแบบที่นายจ้างเห็น
                  </Link>
                )}
                <Link href="/hub/profile" className="inline-flex min-h-10 items-center font-medium text-ink-2 hover:text-ink hover:underline">
                  แก้ไข
                </Link>
              </p>
              <p className="tnum mt-2 text-sm text-ink-2">
                บริการที่เปิดขาย {o.services.published} รายการ{o.services.draft ? ` ฉบับร่าง ${o.services.draft}` : ""}
              </p>
            </section>
          )}

          {plan && (
            <section aria-labelledby="plan-h">
              <h2 id="plan-h" className="text-base font-semibold">
                แพ็กเกจ
              </h2>
              <p className="mt-1.5 text-base">
                {plan.plan === "pro" ? "Pro" : "ฟรี"}
                {plan.until && <span className="ml-2 text-ink-2">ถึง {thDate(plan.until)}</span>}
              </p>
              <p className="tnum mt-1 text-sm text-ink-2">
                {plan.plan === "pro"
                  ? `คลังวิดีโอใช้ไป ${fileSize(plan.storage.usedBytes)} จาก ${fileSize(plan.storage.limitBytes)}`
                  : `คลังวิดีโอ ${fileSize(plan.plans.pro.storageBytes)} และเครดิต ${plan.plans.pro.monthlyCredits} ทุกเดือน อยู่ใน Pro`}
              </p>
              <Link href="/hub/plan" className="mt-0.5 inline-flex min-h-10 items-center text-sm font-medium text-sky-deep hover:underline">
                {plan.plan === "pro" ? "จัดการแพ็กเกจ" : "ดูแพ็กเกจ Pro"}
              </Link>
            </section>
          )}
        </aside>
      </div>
    </Page>
  );
}
