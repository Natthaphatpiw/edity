"use client";

/**
 * /employer/campaigns: the list, one campaign (?id=), its editor (?id=&edit=1) and the form for a
 * new one (?new=1, or ?pack=<pack order> to run it on a clip pack already paid for).
 */
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useApi } from "@/lib/api/hooks";
import { usePages } from "@/lib/api/pages";
import { useSession } from "@/lib/api/session";
import type { Campaign, EmployerProfile, UgcPackDef, UgcPackOrder } from "@/lib/api/types";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card, CardHead } from "@/components/ui/Card";
import { LoadMore } from "@/components/ui/LoadMore";
import { RowsSkeleton } from "@/components/market/ServiceCard";
import { Empty } from "@/components/workspace/form";
import { Page, PageHead } from "@/components/workspace/WorkspaceShell";
import { CampaignForm } from "./campaigns/CampaignForm";
import { CampaignView } from "./campaigns/CampaignView";
import type { CampaignDetail } from "./campaigns/model";
import { CampaignLine } from "./CampaignLine";
import { useEmployerPlan } from "./plan-state";

type Packs = { packs: UgcPackDef[]; orders: UgcPackOrder[] };
const HOME = "/employer/campaigns";

export function CampaignsPage() {
  const sp = useSearchParams();
  const id = sp.get("id");
  const pack = sp.get("pack");
  if (id) return <One key={id} id={id} edit={sp.get("edit") === "1"} />;
  if (pack || sp.get("new") === "1") return <New key={pack ?? "new"} packId={pack} />;
  return <List />;
}

/** loading and failure look the same wherever a campaign page waits for the server */
function Wait({ title, error, retry }: { title: string; error?: string | null; retry: () => void }) {
  return (
    <Page>
      <PageHead title={title} />
      <div className="mt-5 md:mt-6">
        {error ? (
          <Empty
            icon="megaphone"
            title="โหลดข้อมูลไม่ได้"
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button variant="line" onClick={retry}>
                  ลองอีกครั้ง
                </Button>
                <ButtonLink href={HOME} variant="quiet">
                  แคมเปญทั้งหมด
                </ButtonLink>
              </div>
            }
          >
            {error}
          </Empty>
        ) : (
          <RowsSkeleton rows={4} />
        )}
      </div>
    </Page>
  );
}

function New({ packId }: { packId: string | null }) {
  const router = useRouter();
  const plan = useEmployerPlan();
  const mine = useApi<{ employer?: EmployerProfile }>("/v1/employer/profile");
  const packs = useApi<Packs>(packId ? "/v1/employer/packs" : null);
  const order = packs.data?.orders.find((o) => o.id === packId);
  const def = packs.data?.packs.find((p) => p.id === order?.packId);
  const error = plan.error ?? mine.error ?? packs.error;
  if (!plan.data || !mine.data || (packId && !packs.data))
    return (
      <Wait
        title="สร้างแคมเปญ"
        error={error}
        retry={() => {
          plan.reload();
          mine.reload();
          packs.reload();
        }}
      />
    );
  if (packId && (!order || !def || order.campaignId))
    return (
      <Page>
        <PageHead title="สร้างแคมเปญจากแพ็ก" />
        <div className="mt-5 md:mt-6">
          <Empty
            icon="layers"
            title={order?.campaignId ? "แพ็กนี้เปิดแคมเปญไปแล้ว" : "ไม่พบแพ็กคลิปนี้ในบัญชีของคุณ"}
            action={<ButtonLink href={order?.campaignId ? `${HOME}?id=${order.campaignId}` : "/employer/packs"}>{order?.campaignId ? "ไปที่แคมเปญ" : "ดูแพ็กคลิป"}</ButtonLink>}
          />
        </div>
      </Page>
    );
  return (
    <CampaignForm
      plan={plan.data}
      category={mine.data.employer?.categories[0]}
      pack={def ? { order, def } : undefined}
      onDone={(c) => router.replace(`${HOME}?id=${c.id}`)}
      onCancel={() => router.push(packId ? "/employer/packs" : HOME)}
    />
  );
}

function One({ id, edit }: { id: string; edit: boolean }) {
  const router = useRouter();
  const userId = useSession((s) => s.user?.id);
  const plan = useEmployerPlan();
  const one = useApi<CampaignDetail>(`/v1/employer/campaigns/${encodeURIComponent(id)}`, [userId]);
  const usesPack = !!one.data?.pack && edit;
  const packs = useApi<Packs>(usesPack ? "/v1/employer/packs" : null);
  const here = `${HOME}?id=${encodeURIComponent(id)}`;
  const [notice, setNotice] = useState<string | null>(null);
  const def = packs.data?.packs.find((p) => p.id === one.data?.pack?.packId);
  if (!one.data || !plan.data || (usesPack && !def))
    return (
      <Wait
        title="แคมเปญ"
        error={one.error ?? plan.error ?? packs.error}
        retry={() => {
          one.reload();
          plan.reload();
          packs.reload();
        }}
      />
    );
  if (edit)
    return (
      <CampaignForm
        campaign={one.data.campaign}
        plan={plan.data}
        pack={def ? { order: one.data.pack, def } : undefined}
        onDone={(_, askedAgain) => {
          setNotice(askedAgain > 0 ? `บันทึกแล้ว เงื่อนไขเปลี่ยนไป เราถามครีเอเตอร์ ${askedAgain} คนที่ตอบรับไว้อีกครั้ง จ้างได้เมื่อเขาตอบ` : "บันทึกแล้ว");
          one.reload();
          router.replace(here);
        }}
        onCancel={() => router.replace(here)}
      />
    );
  return <CampaignView detail={one.data} plan={plan.data} reload={one.reload} onEdit={() => router.push(`${here}&edit=1`)} notice={notice} />;
}

function List() {
  const userId = useSession((s) => s.user?.id);
  // those that are over come last, so both groups stay whole while the list grows
  const { data, error, reload, more } = usePages<Campaign, { running: number }>("/v1/employer/campaigns", [userId]);
  if (!data) return <Wait title="แคมเปญ" error={error} retry={reload} />;
  const running = data.items.filter((c) => c.status !== "completed");
  const ended = data.items.filter((c) => c.status === "completed");
  return (
    <Page>
      <PageHead
        title="แคมเปญ"
        sub="เขียนบรีฟครั้งเดียว จ้างครีเอเตอร์หลายคน แล้วตามสถานะทุกคนในหน้าเดียว"
        action={data.items.length > 0 ? <ButtonLink href={`${HOME}?new=1`}>สร้างแคมเปญ</ButtonLink> : undefined}
      />
      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-4 md:mt-6 md:gap-5">
        {data.items.length === 0 ? (
          <Empty icon="megaphone" title="ยังไม่มีแคมเปญ" action={<ButtonLink href={`${HOME}?new=1`}>สร้างแคมเปญแรก</ButtonLink>}>
            เหมาะกับงานที่ใช้ครีเอเตอร์ตั้งแต่ 2 คนขึ้นไป ถ้าจ้างคนเดียว ลงประกาศงานหรือจ้างจากหน้าโปรไฟล์จะเร็วกว่า
          </Empty>
        ) : (
          <>
            {running.length > 0 && <Rows id="running-h" title="กำลังเดินอยู่" items={running} total={data.running} />}
            {ended.length > 0 && <Rows id="ended-h" title="จบแล้ว" items={ended} total={data.total - data.running} />}
            <LoadMore more={more} unit="แคมเปญ" className="mt-1" />
          </>
        )}
      </div>
    </Page>
  );
}

function Rows({ id, title, items, total }: { id: string; title: string; items: Campaign[]; total: number }) {
  return (
    <Card aria-labelledby={id}>
      <CardHead
        id={id}
        title={
          <>
            {title} <span className="tnum font-normal text-ink-2">{total}</span>
          </>
        }
      />
      <ul className="-mb-2 mt-1.5 divide-y divide-line-2">
        {items.map((c) => (
          <li key={c.id} className="py-0.5">
            <CampaignLine c={c} />
          </li>
        ))}
      </ul>
    </Card>
  );
}
