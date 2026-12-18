"use client";

/** What the Edity team did to something this person posted, on top of their workspace until they have read it. */
import Link from "next/link";
import { useEffect } from "react";
import { api } from "@/lib/api/client";
import { usePages } from "@/lib/api/pages";
import { useSession } from "@/lib/api/session";
import { REPORT_REASONS, REPORT_TARGETS, type Notice } from "@/lib/api/types";
import { useWaitingStore } from "@/lib/site/waiting";
import { thDate } from "@/lib/util/format";
import { useSubmit } from "@/lib/util/use-submit";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Duo } from "@/components/ui/Duo";
import { Facts } from "@/components/ui/Facts";
import { LoadMore } from "@/components/ui/LoadMore";
import { Problem } from "@/components/workspace/Modal";

export function Notices({ className }: { className?: string }) {
  const userId = useSession((s) => s.user?.id);
  const { data, setItems, more } = usePages<Notice>(userId ? "/v1/me/notices" : null, [userId], 5);
  const items = data?.items ?? [];
  const left = data?.total;
  // the bell counts them too
  useEffect(() => {
    if (left !== undefined) useWaitingStore.setState({ notices: left });
  }, [left]);
  if (!items.length) return null;
  return (
    <Card aria-label="ข่าวจากทีม Edity" className={className}>
      <ul className="divide-y divide-line-2">
        {items.map((n) => (
          <One key={n.id} n={n} onRead={() => setItems((all) => all.filter((x) => x.id !== n.id))} />
        ))}
      </ul>
      <LoadMore more={more} unit="เรื่อง" small />
    </Card>
  );
}

function One({ n, onRead }: { n: Notice; onRead: () => void }) {
  const read = useSubmit();
  const name = REPORT_TARGETS[n.target];
  // a name in Latin letters stands apart from the Thai around it
  const what = /^[a-z]/i.test(name) ? ` ${name} ` : name;
  const down = n.kind === "takedown";
  return (
    <li className="flex flex-wrap items-center gap-x-5 gap-y-2 py-4 first:pt-0 last:pb-0">
      <div className="flex min-w-0 flex-1 basis-64 gap-3.5">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-n-100">
          <Duo name="shield" size={22} />
        </span>
        <div className="min-w-0">
          <p className="break-words font-medium">{down ? `ทีม Edity นำ${what}ออก` : `ทีม Edity เอา${what}กลับมาแสดงแล้ว`}</p>
          {n.title && <p className="break-words text-n-700">{n.title}</p>}
          <Facts className="mt-0.5 text-sm text-ink-2">
            {down && n.reason ? REPORT_REASONS[n.reason] : null}
            {thDate(n.at)}
          </Facts>
        </div>
      </div>
      <div className="flex items-center gap-4 max-sm:pl-[3.625rem]">
        {n.path && (
          <Link href={n.path} className="inline-flex min-h-11 items-center text-sm text-sky-deep hover:text-ink hover:underline">
            เปิดดู
          </Link>
        )}
        <Button
          variant="line"
          size="sm"
          {...read.button}
          onClick={() =>
            void read.run(async () => {
              await api(`/v1/me/notices/${n.id}/read`, { method: "POST" });
              onRead();
            })
          }
        >
          รับทราบ
        </Button>
      </div>
      <Problem className="basis-full">{read.error}</Problem>
    </li>
  );
}
