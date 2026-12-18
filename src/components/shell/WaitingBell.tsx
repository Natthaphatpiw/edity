"use client";

import Link from "next/link";
import { press } from "@/components/ui/Button";
import { Count, useRise } from "@/components/ui/Count";
import { Duo, type DuoName } from "@/components/ui/Duo";
import { cn } from "@/lib/util/format";
import { useSession } from "@/lib/api/session";
import { useWaitingStore } from "@/lib/site/waiting";
import { Dropdown, menuRow } from "./Dropdown";

/** everything that waits for this person, from both sides of Edity, behind one bell */
export function WaitingBell() {
  const user = useSession((s) => s.user);
  const hub = useWaitingStore((s) => s.hubOrders);
  const invites = useWaitingStore((s) => s.invites);
  const inquiries = useWaitingStore((s) => s.inquiries);
  const orders = useWaitingStore((s) => s.employerOrders);
  const offers = useWaitingStore((s) => s.employerOffers);
  const notices = useWaitingStore((s) => s.notices);
  const employer = useWaitingStore((s) => s.employer);
  const known = useWaitingStore((s) => s.known);
  const total = hub + invites + inquiries + orders + offers + notices;
  const rises = useRise(known ? total : null);
  if (!user) return null;
  const rows: { n: number; href: string; icon: DuoName; title: string; text: string }[] = [
    // the notice itself stands on top of both workspaces: go to the one this person works in
    { n: notices, href: employer > 0 && !hub ? "/employer" : "/hub", icon: "shield", title: `ข่าวจากทีม Edity ${notices} เรื่อง`, text: "ทีมงานจัดการเนื้อหาที่คุณลงไว้" },
    { n: hub, href: "/hub", icon: "briefcase", title: `งานที่รอคุณทำต่อ ${hub} งาน`, text: "ส่งร่าง แก้ตามที่ขอ หรือลงโพสต์" },
    { n: invites, href: "/hub/deals", icon: "deal", title: `แบรนด์ชวนร่วมงาน ${invites} คำเชิญ`, text: "ตอบรับหรือปฏิเสธคำชวน" },
    { n: inquiries, href: "/hub/deals", icon: "chat", title: `มีคนติดต่อผ่านมีเดียคิท ${inquiries} ราย`, text: "อ่านข้อความแล้วติดต่อกลับ" },
    { n: orders, href: "/employer/orders", icon: "receipt", title: `ออเดอร์ที่รอคุณ ${orders} รายการ`, text: "จ่ายเงิน ตรวจร่าง หรือยืนยันโพสต์" },
    { n: offers, href: "/employer/jobs", icon: "megaphone", title: `มีคนเสนองานใหม่ ${offers} คน`, text: "ดูข้อเสนอในประกาศของคุณ" },
  ].filter((r) => r.n > 0) as { n: number; href: string; icon: DuoName; title: string; text: string }[];
  return (
    <Dropdown
      label={total ? `การแจ้งเตือน มี ${total} เรื่องรอคุณ` : "การแจ้งเตือน"}
      buttonClassName={cn("relative grid size-12 place-items-center rounded-full bg-white shadow-note hover:bg-n-50", press)}
      button={
        <>
          <span key={rises} className={cn("grid", rises > 0 && "tilt")}>
            <Duo name="bell" size={22} />
          </span>
          <Count n={known ? total : null} className="absolute -right-0.5 -top-0.5 !px-1 ring-2 ring-white" />
        </>
      }
    >
      {() => (
        <>
          <p className="px-3 pb-1.5 pt-2 text-lg font-semibold">รอคุณอยู่</p>
          {rows.length ? (
            rows.map((r) => (
              <Link key={r.title} href={r.href} className={`${menuRow} py-2.5`}>
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-n-100">
                  <Duo name={r.icon} size={22} />
                </span>
                <span className="min-w-0">
                  <span className="block font-medium">{r.title}</span>
                  <span className="block text-sm text-ink-2">{r.text}</span>
                </span>
              </Link>
            ))
          ) : (
            <p className="px-3 pb-3 text-sm text-ink-2">ตอนนี้ไม่มีอะไรรอ เมื่อมีงานส่งมา มีคนเสนองาน หรือถึงตาคุณในออเดอร์ จะขึ้นที่นี่</p>
          )}
        </>
      )}
    </Dropdown>
  );
}
