"use client";

import { useState } from "react";
import { api } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import { useSession } from "@/lib/api/session";
import type { BlockedPerson, Paged } from "@/lib/api/types";
import { thDate } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { Card, CardHead, Row } from "@/components/ui/Card";
import { Problem } from "@/components/workspace/Modal";
import { Face } from "@/components/market/Cover";
import { BLOCK_MEANS } from "./BlockDialog";
import { Skeleton } from "@/components/ui/Skeleton";

/** the settings tab that lists who I blocked */
export function BlockedPeople() {
  const userId = useSession((s) => s.user?.id);
  const { data, error, reload, setData } = useApi<Paged<BlockedPerson>>(userId ? "/v1/safety/blocks" : null, [userId]);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [told, setTold] = useState("");

  const unblock = async (p: BlockedPerson) => {
    setBusy(p.id);
    setErr(null);
    try {
      await api(`/v1/safety/blocks/${p.id}`, { method: "DELETE" });
      setData((d) => {
        const items = (d?.items ?? []).filter((x) => x.id !== p.id);
        return { items, nextCursor: null, total: items.length };
      });
      setTold(`เลิกบล็อก ${p.name} แล้ว`);
    } catch (e) {
      setErr(`เลิกบล็อกไม่สำเร็จ ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card aria-labelledby="blocked-h">
      <CardHead id="blocked-h" title="คนที่บล็อกไว้" sub={BLOCK_MEANS} />
      <p role="status" className="sr-only">
        {told}
      </p>
      <Problem className="mt-3">{err}</Problem>
      {error && !data ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p role="alert" className="text-sm text-bad">
            โหลดรายชื่อไม่สำเร็จ {error}
          </p>
          <Button variant="line" size="sm" onClick={reload}>
            ลองอีกครั้ง
          </Button>
        </div>
      ) : !data ? (
        <Skeleton aria-busy="true" aria-label="กำลังโหลด" className="mt-3 h-14" />
      ) : data.items.length === 0 ? (
        <p className="mt-3 text-base text-ink-2">ยังไม่ได้บล็อกใคร บล็อกได้จากเมนูจุดสามจุดบนโปรไฟล์ แชต ประกาศงาน และบริการ</p>
      ) : (
        <div className="mt-2 divide-y divide-line-2">
          {data.items.map((p) => (
            <Row
              key={p.id}
              media={<Face name={p.name} image={p.avatar} size={44} />}
              title={p.name}
              sub={`${p.handle ? `@${p.handle} ` : ""}บล็อกเมื่อ ${thDate(p.at)}`}
              right={
                <Button variant="line" size="sm" onClick={() => void unblock(p)} busy={busy === p.id} disabled={!!busy} aria-label={`เลิกบล็อก ${p.name}`}>
                  เลิกบล็อก
                </Button>
              }
            />
          ))}
        </div>
      )}
    </Card>
  );
}
