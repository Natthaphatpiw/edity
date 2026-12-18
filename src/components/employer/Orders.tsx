"use client";

/** /employer/orders: work the employer is paying for, sorted by whose move it is. */
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { usePages } from "@/lib/api/pages";
import { useSession } from "@/lib/api/session";
import type { Order, OrderCounts, OrderStatus } from "@/lib/api/types";
import { orderTotal } from "@/lib/api/types";
import { ORDER_STATUS } from "@/lib/market/labels";
import { baht, cn, thDate } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card, CardHead, Tag } from "@/components/ui/Card";
import { Facts } from "@/components/ui/Facts";
import { LoadMore } from "@/components/ui/LoadMore";
import { Mark } from "@/components/ui/Marks";
import { isStuck, stuckText } from "@/components/deals/shared";
import { RowsSkeleton } from "@/components/market/ServiceCard";
import { Empty } from "@/components/workspace/form";
import { Page, PageHead } from "@/components/workspace/WorkspaceShell";

/** what the employer does next at each step; `mine` = the order is waiting for the employer */
const NEXT: Record<OrderStatus, { mine?: boolean; done?: boolean; text: string }> = {
  awaiting_payment: { mine: true, text: "คุณต้องชำระเข้า Safe Pay ครีเอเตอร์จึงเริ่มงาน" },
  in_progress: { text: "รอครีเอเตอร์ส่งร่าง คุณยังไม่ต้องทำอะไร" },
  draft_submitted: { mine: true, text: "คุณต้องตรวจร่าง แล้วอนุมัติหรือขอแก้" },
  revision_requested: { text: "รอครีเอเตอร์แก้ร่างตามที่คุณขอ" },
  draft_approved: { text: "รอครีเอเตอร์ลงโพสต์จริงและแนบลิงก์" },
  posted: { mine: true, text: "คุณต้องเปิดดูโพสต์แล้วยืนยัน Safe Pay จึงปล่อยเงินให้ครีเอเตอร์" },
  completed: { done: true, text: "งานจบแล้ว เอาคลิปไปใช้ต่อและรีวิวครีเอเตอร์ได้ในออเดอร์" },
  cancelled: { done: true, text: "ออเดอร์นี้ถูกยกเลิก" },
  disputed: { text: "แจ้งปัญหาไว้แล้ว รอทีม Edity ตรวจสอบ" },
  refunded: { done: true, text: "คืนเงินให้คุณแล้ว" },
};

/** the step for this order: a parcel, an ad-only clip or a finished review changes who moves next */
export function nextOf(o: Order): { mine?: boolean; done?: boolean; text: string } {
  if (isStuck(o)) return { text: stuckText(o) };
  if (["in_progress", "revision_requested"].includes(o.status) && o.sendsProduct && !o.productReceivedAt)
    return o.trackingNo ? { text: "สินค้ากำลังเดินทาง รอครีเอเตอร์กดว่าได้รับของ" } : { mine: true, text: "คุณต้องส่งสินค้าแล้วใส่เลขพัสดุ กำหนดส่งงานเริ่มนับตอนของถึง" };
  if (o.status === "draft_submitted" && o.needsPost === false) return { mine: true, text: "คุณต้องตรวจร่าง อนุมัติแล้วงานจบและ Safe Pay ปล่อยเงิน" };
  if (o.status === "in_progress" && o.dueAt) return { text: `รอครีเอเตอร์ส่งร่าง กำหนดวันที่ ${thDate(o.dueAt)}` };
  if (o.status === "completed" && o.review) return { done: true, text: "งานจบแล้ว และคุณรีวิวแล้ว" };
  return NEXT[o.status];
}

/** the colour of the state pill: what waits for the employer, what went well, what went wrong */
export const orderTone = (o: Order) => (o.status === "completed" ? "good" : o.status === "disputed" ? "bad" : nextOf(o).mine ? "sky" : "plain");

export function EmployerOrders() {
  const userId = useSession((s) => s.user?.id);
  // the same account can also be the creator of other orders; those live in Creator Hub.
  // sorted by whose move it is, so the three groups stay whole while the list grows
  const { data, error, reload, more } = usePages<Order, { counts: OrderCounts }>("/v1/market/orders?side=buyer&sort=turn", [userId]);
  const orders = data?.items ?? null;
  const n = data?.counts;
  const mine = orders?.filter((o) => nextOf(o).mine) ?? [];
  const moving = orders?.filter((o) => !nextOf(o).mine && !nextOf(o).done) ?? [];
  const done = orders?.filter((o) => nextOf(o).done) ?? [];

  return (
    <Page>
      <PageHead title="ออเดอร์" sub="งานที่คุณจ้างครีเอเตอร์ เงินพักไว้ที่ Safe Pay จนงานเสร็จตามที่ตกลง" />
      <div className="mt-5 md:mt-6">
        {error && !data ? (
          <Empty
            icon="receipt"
            title="โหลดออเดอร์ไม่ได้"
            action={
              <Button variant="line" onClick={reload}>
                ลองโหลดอีกครั้ง
              </Button>
            }
          >
            {error}
          </Empty>
        ) : !orders || !n ? (
          <RowsSkeleton rows={4} />
        ) : orders.length === 0 ? (
          <Empty icon="receipt" title="ยังไม่มีออเดอร์" action={<ButtonLink href="/employer/find">หาครีเอเตอร์</ButtonLink>}>
            ออเดอร์เกิดขึ้นเมื่อคุณรับข้อเสนอจากประกาศงาน หรือจ้างแพ็กเกจจากหน้าโปรไฟล์ครีเอเตอร์
          </Empty>
        ) : (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:gap-5">
            <Group id="o-mine" title="รอคุณอยู่" orders={mine} total={n.waiting} act empty="ไม่มีออเดอร์ที่รอคุณ" />
            {moving.length > 0 && <Group id="o-moving" title="กำลังเดินงาน" orders={moving} total={n.moving} />}
            {done.length > 0 && <Group id="o-done" title="จบแล้ว" orders={done} total={n.done} />}
            <LoadMore more={more} unit="ออเดอร์" className="mt-1" />
          </div>
        )}
      </div>
    </Page>
  );
}

/** one card per "whose move is it"; `act` marks the group that waits for the reader, `total` counts the rows not loaded yet too */
function Group({ id, title, orders, total, act, empty }: { id: string; title: string; orders: Order[]; total: number; act?: boolean; empty?: string }) {
  return (
    <Card aria-labelledby={id}>
      <CardHead
        id={id}
        title={
          <>
            {title}{" "}
            {act && total > 0 ? (
              <Tag tone="alert" className="tnum ml-1 min-w-7 justify-center align-[0.15em] !text-sm">
                {total}
              </Tag>
            ) : (
              <span className="tnum font-normal text-ink-2">{total}</span>
            )}
          </>
        }
      />
      {orders.length === 0 ? (
        <p className="mt-1.5 flex items-center gap-2 text-ink-2">
          <Mark kind="tick" className="text-good" />
          {empty}
        </p>
      ) : (
        <ul className="-mb-2 mt-1.5 divide-y divide-line-2">
          {orders.map((o) => (
            <li key={o.id} className="py-1">
              <OrderLine o={o} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** one order: what it is, where it stands and whose move it is, what it costs. The whole line opens it */
function OrderLine({ o }: { o: Order }) {
  const next = nextOf(o);
  return (
    <Link
      href={`/orders/${o.id}`}
      className="-mx-2 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-2 rounded-2xl px-2 py-3 transition-colors hover:bg-n-100 @3xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)_7rem_18px] @3xl:gap-x-6"
    >
      <span className="min-w-0">
        <span className="block font-medium">{o.title}</span>
        <Facts as="span" className="tnum mt-0.5 text-sm text-ink-2">
          {`จ้าง ${o.creatorName}`}
          {`สั่งเมื่อ ${thDate(o.createdAt)}`}
        </Facts>
      </span>
      <span className="min-w-0 @max-3xl:order-last @max-3xl:col-span-2">
        <Tag tone={orderTone(o)}>{ORDER_STATUS[o.status].label}</Tag>
        <span className={cn("mt-1 block text-sm", next.mine ? "text-ink" : "text-ink-2")}>{next.text}</span>
      </span>
      <span className="text-right">
        <span className="tnum block font-semibold">{baht(orderTotal(o))}</span>
        <span className="block text-xs text-ink-2">รวมค่าบริการ</span>
      </span>
      <ChevronRight size={18} className="mt-1 text-n-400 @max-3xl:hidden" aria-hidden />
    </Link>
  );
}
