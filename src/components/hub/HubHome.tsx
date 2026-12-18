"use client";

import Link from "next/link";
import { useApi } from "@/lib/api/hooks";
import { useSession } from "@/lib/api/session";
import type { HubOverview, PlanState, PlannerData, PlannerItem } from "@/lib/api/types";
import { PLANNER_STATUS } from "@/lib/api/types";
import { fileSize, PROFILE_FIELD } from "@/lib/market/labels";
import { baht, cn, thDate } from "@/lib/util/format";
import { ButtonLink } from "@/components/ui/Button";
import { Card, CardHead, MoreLink, Row, Tag } from "@/components/ui/Card";
import type { DuoName } from "@/components/ui/Duo";
import { Mark } from "@/components/ui/Marks";
import { Page, PageHead } from "@/components/ui/PageHead";
import { Notices } from "@/components/safety/Notices";
import { Problem } from "@/components/workspace/Modal";
import { summarise, ymd } from "./planner/shared";
import { Skeleton } from "@/components/ui/Skeleton";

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

  // what is waiting on the creator, most pressing first; lines with nothing in them are left out.
  // `act`: the creator has to do something about it, so its count is red
  const todo = o
    ? ([
        o.invitesNew > 0 && { n: o.invitesNew, icon: "megaphone", act: true, text: "คำชวนร่วมแคมเปญรอคุณตอบ", href: "/hub/deals" },
        o.inquiriesNew > 0 && { n: o.inquiriesNew, icon: "chat", act: true, text: "แบรนด์ทักมาจากมีเดียคิท", href: "/hub/deals" },
        o.ordersToDo > 0 && { n: o.ordersToDo, icon: "briefcase", act: true, text: "ออเดอร์รอคุณส่งงานหรือโพสต์", href: "/hub/deals" },
        late.length > 0 && { n: late.length, icon: "calendar", act: true, text: "รายการในแพลนเนอร์เลยกำหนด", href: "/hub/planner" },
        o.overduePayments > 0 && { n: o.overduePayments, icon: "coin", act: true, text: "งานที่โพสต์แล้วเกิน 15 วัน ยังไม่ได้รับเงิน", href: "/hub/finance" },
        o.jobsForMe > 0 && { n: o.jobsForMe, icon: "search", text: "ประกาศงานเปิดรับในหมวดของคุณ", href: "/jobs" },
        o.proposalsWaiting > 0 && { n: o.proposalsWaiting, icon: "clock", text: "ข้อเสนอที่ยื่นไป รอนายจ้างตอบ", href: "/jobs" },
      ].filter(Boolean) as { n: number; icon: DuoName; act?: boolean; text: string; href: string }[])
    : [];
  const published = o?.profile.status === "published";

  return (
    <Page>
      <PageHead title={user ? `สวัสดี ${user.name}` : "Creator Hub"} />
      <Notices className="mt-5" />
      <Problem className="mt-4">{error}</Problem>

      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] items-start gap-4 md:gap-5 @4xl:grid-cols-[minmax(0,1fr)_356px]">
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 md:gap-5">
          {step && (
            <Card tone="sky" aria-labelledby="next-h" className="grid grid-cols-[minmax(0,1fr)] gap-x-8 gap-y-5 @2xl:grid-cols-[minmax(0,1fr)_auto]">
              <div>
                <h2 id="next-h" className="text-2xl font-semibold">
                  {step.title}
                </h2>
                <p className="mt-1.5 max-w-[54ch] text-n-700">{step.body}</p>
                <ButtonLink href={step.href} className="mt-5">
                  {step.cta}
                </ButtonLink>
              </div>
              {o && o.profile.status !== "published" && o.profile.missing.length < 4 && (
                <ul className="grid content-start gap-2 text-[0.9375rem] @2xl:min-w-52 @2xl:pt-1">
                  {Object.entries(PROFILE_FIELD).map(([k, label]) => {
                    const done = !o.profile.missing.includes(k);
                    return (
                      <li key={k} className={cn("flex items-center gap-2.5", done && "text-n-700")}>
                        <Mark kind={done ? "tick" : "wait"} className={done ? "text-good" : "text-n-500"} />
                        {label}
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          )}

          <Card aria-labelledby="todo-h">
            <CardHead id="todo-h" title="รอคุณอยู่" />
            {!o ? (
              !error && (
                <div className="mt-4 grid gap-2.5" aria-busy="true">
                  {[0, 1, 2].map((i) => (
                    <Skeleton key={i} className="h-13" />
                  ))}
                </div>
              )
            ) : todo.length ? (
              <div className="mt-1.5 divide-y divide-line-2">
                {todo.map((x) => (
                  <Row
                    key={x.text}
                    icon={x.icon}
                    title={x.text}
                    href={x.href}
                    right={
                      <Tag tone={x.act ? "alert" : "plain"} className="tnum min-w-7 justify-center !text-sm">
                        {x.n}
                      </Tag>
                    }
                  />
                ))}
              </div>
            ) : (
              <p className="mt-1.5 max-w-[60ch] text-ink-2">ไม่มีอะไรค้าง {published ? "ลองดูงานจากแบรนด์ หรือวางแผนคลิปถัดไปในแพลนเนอร์" : ""}</p>
            )}
          </Card>

          <Card aria-labelledby="up-h">
            <CardHead id="up-h" title="ที่จะถึงในแพลนเนอร์" action={<MoreLink href="/hub/planner">เปิดแพลนเนอร์</MoreLink>} />
            {!planner ? (
              <div className="mt-4 grid gap-2.5" aria-busy="true">
                {[0, 1].map((i) => (
                  <Skeleton key={i} className="h-13" />
                ))}
              </div>
            ) : upcoming.length ? (
              <ul className="mt-1.5">
                {upcoming.map((i) => {
                  const [day, month] = thDate(i.date).split(" ");
                  const now = i.date === t;
                  return (
                    <li key={i.id}>
                      <Link href="/hub/planner" className="-mx-2 flex items-center gap-4 rounded-2xl px-2 py-2 transition-colors hover:bg-n-100">
                        <span className="w-11 shrink-0 text-center">
                          <span className="tnum block text-xl font-semibold leading-7">{day}</span>
                          <span className="block text-xs text-ink-2">{now ? "วันนี้" : month}</span>
                        </span>
                        <span aria-hidden className={cn("h-9 w-1 shrink-0 rounded-full", now ? "bg-alert" : i.kind === "job" ? "bg-[#6aa9ee]" : "bg-[#a6afbb]")} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[0.9375rem] font-medium">{i.title}</span>
                          {(i.time || i.brand) && <span className="block truncate text-sm text-ink-2">{[i.time, i.brand].filter(Boolean).join(" ")}</span>}
                        </span>
                        <span className="shrink-0 text-sm text-ink-2">{PLANNER_STATUS[i.status]}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-1.5 text-ink-2">
                ยังไม่มีรายการที่ลงวันไว้{" "}
                <Link href="/hub/planner" className="font-medium text-sky-deep hover:text-ink hover:underline">
                  จดไอเดียหรืองานแรก
                </Link>
              </p>
            )}
          </Card>
        </div>

        <aside className="grid min-w-0 grid-cols-[minmax(0,1fr)] items-start gap-4 md:gap-5 @2xl:grid-cols-2 @4xl:grid-cols-[minmax(0,1fr)]">
          {/* one sky card a page: the next step when there is one, the month's money otherwise */}
          <Card tone={step ? undefined : "sky"} aria-labelledby="money-h">
            <CardHead id="money-h" title="รายรับเดือนนี้" action={<MoreLink href="/hub/finance">การเงิน</MoreLink>} />
            <p className="tnum mt-3 text-4xl font-semibold">{baht(received)}</p>
            <div className={cn("mt-4 border-t pt-3", step ? "border-line-2" : "border-[#c6dcf1]")}>
              {waiting > 0 ? (
                <p className="flex items-baseline justify-between gap-3">
                  <span className="text-n-700">รอรับอีก</span>
                  <span className="tnum text-lg font-semibold">{baht(waiting)}</span>
                </p>
              ) : (
                <p className="text-n-700">ไม่มียอดที่รอรับ</p>
              )}
              <p className="mt-1 text-sm text-n-700">นับจากแพลนเนอร์และออเดอร์บน Edity</p>
            </div>
          </Card>

          {((o && o.profile.status !== "none") || plan) && (
            <Card as="div" className="!py-2 sm:!py-3">
              <div className="divide-y divide-line-2">
                {o && o.profile.status !== "none" && (
                  <section aria-labelledby="pf-h" className="py-3">
                    <h2 id="pf-h" className="text-sm text-ink-2">
                      โปรไฟล์
                    </h2>
                    <p className="mt-0.5 flex items-center gap-2 font-medium">
                      <Mark kind={published ? "tick" : "wait"} className={cn("!size-4.5", published ? "text-good" : "text-n-500")} />
                      {published ? "นายจ้างค้นเจอได้" : "ฉบับร่าง ยังไม่มีใครเห็น"}
                    </p>
                    <p className="-mb-2 flex flex-wrap gap-x-4 text-sm">
                      {published && o.profile.handle && (
                        <Link href={`/hire/creators/${o.profile.handle}`} className="inline-flex min-h-11 items-center text-sky-deep hover:text-ink hover:underline">
                          ดูแบบที่นายจ้างเห็น
                        </Link>
                      )}
                      <Link href="/hub/profile" className="inline-flex min-h-11 min-w-11 items-center text-sky-deep hover:text-ink hover:underline">
                        แก้ไข
                      </Link>
                    </p>
                  </section>
                )}
                {o && o.profile.status !== "none" && (
                  <section aria-labelledby="sv-h" className="flex items-center justify-between gap-3 py-3">
                    <div>
                      <h2 id="sv-h" className="text-sm text-ink-2">
                        บริการที่เปิดขาย
                      </h2>
                      <p className="tnum mt-0.5 font-medium">
                        {o.services.published} รายการ{o.services.draft ? <span className="font-normal text-ink-2"> ฉบับร่าง {o.services.draft}</span> : null}
                      </p>
                    </div>
                    <Link href="/hub/services" className="inline-flex min-h-11 items-center text-sm text-sky-deep hover:text-ink hover:underline">
                      ดูบริการ
                    </Link>
                  </section>
                )}
                {plan && (
                  <section aria-labelledby="plan-h" className="py-3">
                    <h2 id="plan-h" className="text-sm text-ink-2">
                      แพ็กเกจ
                    </h2>
                    <p className="mt-0.5 font-medium">
                      {plan.plan === "pro" ? "Pro" : "ฟรี"}
                      {plan.until && <span className="font-normal text-ink-2"> ถึง {thDate(plan.until)}</span>}
                    </p>
                    <p className="tnum mt-0.5 text-sm text-ink-2">
                      {plan.plan === "pro"
                        ? `คลังวิดีโอใช้ไป ${fileSize(plan.storage.usedBytes)} จาก ${fileSize(plan.storage.limitBytes)}`
                        : `คลังวิดีโอ ${fileSize(plan.plans.pro.storageBytes)} และเครดิต ${plan.plans.pro.monthlyCredits} ทุกเดือน อยู่ใน Pro`}
                    </p>
                    <Link href="/hub/plan" className="-mb-2 inline-flex min-h-11 items-center text-sm text-sky-deep hover:text-ink hover:underline">
                      {plan.plan === "pro" ? "จัดการแพ็กเกจ" : "ดูแพ็กเกจ Pro"}
                    </Link>
                  </section>
                )}
              </div>
            </Card>
          )}
        </aside>
      </div>

      {/* the route one clip takes: stops on a line, because each leads to the next */}
      <nav aria-labelledby="path-h" className="card mt-4 md:mt-5">
        <h2 id="path-h" className="font-medium">
          หนึ่งคลิปตั้งแต่ตัดจนได้งานต่อ
        </h2>
        <ol className="mt-3 grid @3xl:grid-cols-4">
          {PATH.map(({ href, title, text }, i) => (
            <li key={href} className="relative pl-7 @3xl:pl-0 @3xl:pt-5">
              {i < PATH.length - 1 && <span aria-hidden className="absolute bottom-0 left-[5px] top-6 w-0.5 translate-y-3.5 bg-n-200 @3xl:bottom-auto @3xl:left-3 @3xl:right-0 @3xl:top-[5px] @3xl:h-0.5 @3xl:w-auto @3xl:translate-y-0" />}
              <span aria-hidden className="absolute left-0 top-4 size-3 rounded-full border-[3px] border-ink bg-white @3xl:top-0" />
              <Link href={href} className="group block py-2.5 @3xl:py-1 @3xl:pr-6">
                <span className="block font-medium group-hover:text-sky-deep">{title}</span>
                <span className="block text-sm text-ink-2">{text}</span>
              </Link>
            </li>
          ))}
        </ol>
      </nav>
    </Page>
  );
}
