"use client";

/** /employer/orders: work the employer is paying for, sorted by whose move it is. */
import Link from "next/link";
import { useApi } from "@/lib/api/hooks";
import { useSession } from "@/lib/api/session";
import type { Order, OrderStatus } from "@/lib/api/types";
import { orderTotal } from "@/lib/api/types";
import { ORDER_STATUS } from "@/lib/market/labels";
import { baht, cn, thDate } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Mark } from "@/components/ui/Marks";
import { ListSkeleton } from "@/components/home/Sections";
import { Empty } from "@/components/workspace/form";
import { Page, PageHead } from "@/components/workspace/WorkspaceShell";
import { Facts } from "@/components/ui/Facts";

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
function nextOf(o: Order): { mine?: boolean; done?: boolean; text: string } {
  if (["in_progress", "revision_requested"].includes(o.status) && o.sendsProduct && !o.productReceivedAt)
    return o.trackingNo ? { text: "สินค้ากำลังเดินทาง รอครีเอเตอร์กดว่าได้รับของ" } : { mine: true, text: "คุณต้องส่งสินค้าแล้วใส่เลขพัสดุ กำหนดส่งงานเริ่มนับตอนของถึง" };
  if (o.status === "draft_submitted" && o.needsPost === false) return { mine: true, text: "คุณต้องตรวจร่าง อนุมัติแล้วงานจบและ Safe Pay ปล่อยเงิน" };
  if (o.status === "in_progress" && o.dueAt) return { text: `รอครีเอเตอร์ส่งร่าง กำหนดวันที่ ${thDate(o.dueAt)}` };
  if (o.status === "completed" && o.review) return { done: true, text: "งานจบแล้ว และคุณรีวิวแล้ว" };
  return NEXT[o.status];
}

export function EmployerOrders() {
  const userId = useSession((s) => s.user?.id);
  const { data, error, reload } = useApi<Order[] | { items: Order[] }>("/v1/market/orders");
  const all = Array.isArray(data) ? data : (data?.items ?? null);
  // the same account can also be the creator of other orders; those live in Creator Hub
  const orders = all?.filter((o) => o.buyerId === userId) ?? null;
  const mine = orders?.filter((o) => nextOf(o).mine) ?? [];
  const moving = orders?.filter((o) => !nextOf(o).mine && !nextOf(o).done) ?? [];
  const done = orders?.filter((o) => nextOf(o).done) ?? [];

  return (
    <Page>
      <PageHead title="ออเดอร์" sub="งานที่คุณจ้างครีเอเตอร์ เงินพักไว้ที่ Safe Pay จนงานเสร็จตามที่ตกลง" />
      <div className="mt-8">
        {error && !data ? (
          <Empty
            title="โหลดออเดอร์ไม่ได้"
            action={
              <Button variant="line" onClick={reload}>
                ลองโหลดอีกครั้ง
              </Button>
            }
          >
            {error}
          </Empty>
        ) : !orders ? (
          <ListSkeleton rows={3} />
        ) : orders.length === 0 ? (
          <Empty title="ยังไม่มีออเดอร์" action={<ButtonLink href="/employer/find">หาครีเอเตอร์</ButtonLink>}>
            ออเดอร์เกิดขึ้นเมื่อคุณรับข้อเสนอจากประกาศงาน หรือจ้างแพ็กเกจจากหน้าโปรไฟล์ครีเอเตอร์
          </Empty>
        ) : (
          <div className="grid grid-cols-1 gap-9">
            <Group id="o-mine" title="รอคุณอยู่" orders={mine} empty="ไม่มีออเดอร์ที่รอคุณ" />
            {moving.length > 0 && <Group id="o-moving" title="กำลังเดินงาน" orders={moving} />}
            {done.length > 0 && <Group id="o-done" title="จบแล้ว" orders={done} />}
          </div>
        )}
      </div>
    </Page>
  );
}

function Group({ id, title, orders, empty }: { id: string; title: string; orders: Order[]; empty?: string }) {
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="text-lg font-bold leading-tight">
        {title} <span className="tnum font-normal text-ink-2">{orders.length}</span>
      </h2>
      {orders.length === 0 ? (
        <p className="mt-2 flex items-center gap-2 text-sm text-ink-2">
          <Mark kind="tick" className="h-4 w-4 text-good" />
          {empty}
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-line-2 rounded-2xl border border-line bg-white">
          {orders.map((o) => {
            const st = ORDER_STATUS[o.status];
            const next = nextOf(o);
            return (
              <li key={o.id}>
                <Link href={`/orders/${o.id}`} className="grid grid-cols-[20px_minmax(0,1fr)] gap-x-3 gap-y-1 px-4 py-4 transition-colors hover:bg-n-50 sm:grid-cols-[20px_minmax(0,1fr)_auto] sm:px-5">
                  <Mark kind={st.mark} className={cn("mt-0.5", st.mark === "tick" && "text-good", st.mark === "strike" && "text-n-500")} />
                  <span className="min-w-0">
                    <span className="block text-base font-semibold leading-snug">{o.title}</span>
                    <Facts as="span" className="tnum mt-0.5 text-sm text-ink-2">
                      {st.label}
                      {`จ้าง ${o.creatorName}`}
                      {`สั่งเมื่อ ${thDate(o.createdAt)}`}
                    </Facts>
                    <span className={cn("mt-1.5 block text-sm", next.mine ? "font-medium text-ink" : "text-ink-2")}>
                      {next.text}
                    </span>
                  </span>
                  <span className="col-start-2 text-sm text-ink-2 sm:col-start-3 sm:text-right">
                    <span className="tnum text-base font-semibold text-ink">{baht(orderTotal(o))}</span>
                    <span className="sm:block"> รวมค่าบริการ</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
