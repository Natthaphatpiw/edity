"use client";

import Link from "next/link";
import { Duo, type DuoName } from "@/components/ui/Duo";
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
  if (!user) return null;
  const total = hub + invites + inquiries + orders + offers;
  const rows: { n: number; href: string; icon: DuoName; title: string; text: string }[] = [
    { n: hub, href: "/hub", icon: "briefcase", title: `งานที่รอคุณทำต่อ ${hub} งาน`, text: "ส่งร่าง แก้ตามที่ขอ หรือลงโพสต์" },
    { n: invites, href: "/hub/deals", icon: "deal", title: `แบรนด์ชวนร่วมงาน ${invites} คำเชิญ`, text: "ตอบรับหรือปฏิเสธคำชวน" },
    { n: inquiries, href: "/hub/deals", icon: "chat", title: `มีคนติดต่อผ่านมีเดียคิท ${inquiries} ราย`, text: "อ่านข้อความแล้วติดต่อกลับ" },
    { n: orders, href: "/employer/orders", icon: "receipt", title: `ออเดอร์ที่รอคุณ ${orders} รายการ`, text: "จ่ายเงิน ตรวจร่าง หรือยืนยันโพสต์" },
    { n: offers, href: "/employer/jobs", icon: "megaphone", title: `มีคนเสนองานใหม่ ${offers} คน`, text: "ดูข้อเสนอในประกาศของคุณ" },
  ].filter((r) => r.n > 0) as { n: number; href: string; icon: DuoName; title: string; text: string }[];
  return (
    <Dropdown
      label={total ? `การแจ้งเตือน มี ${total} เรื่องรอคุณ` : "การแจ้งเตือน"}
      buttonClassName="relative grid size-12 place-items-center rounded-full bg-white shadow-note transition-colors hover:bg-n-50"
      button={
        <>
          <Duo name="bell" size={22} />
          {total > 0 && <span className="tnum absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-alert px-1 text-xs font-medium leading-none text-white ring-2 ring-white">{total > 9 ? "9+" : total}</span>}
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
