"use client";

/**
 * /employer/campaigns: the list, one campaign (?id=), its editor (?id=&edit=1) and the form for a
 * new one (?new=1, or ?pack=<pack order> to run it on a clip pack already paid for).
 */
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { useApi } from "@/lib/api/hooks";
import { useSession } from "@/lib/api/session";
import { CAMPAIGN_GOALS, type Campaign, type EmployerProfile, type UgcPackDef, type UgcPackOrder } from "@/lib/api/types";
import { baht } from "@/lib/util/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Mark } from "@/components/ui/Marks";
import { ListSkeleton } from "@/components/home/Sections";
import { Empty } from "@/components/workspace/form";
import { Page, PageHead } from "@/components/workspace/WorkspaceShell";
import { CampaignForm } from "./campaigns/CampaignForm";
import { CampaignView } from "./campaigns/CampaignView";
import type { CampaignDetail } from "./campaigns/model";
import { useEmployerPlan } from "./plan-state";
import { Facts } from "@/components/ui/Facts";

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
    <Page narrow>
      <PageHead title={title} />
      <div className="mt-8">
        {error ? (
          <Empty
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
          <ListSkeleton rows={4} />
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
      <Page narrow>
        <PageHead title="สร้างแคมเปญจากแพ็ก" />
        <div className="mt-8">
          <Empty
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
        pack={def ? { order: packs.data?.orders.find((o) => o.id === one.data?.pack?.id), def } : undefined}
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
  const { data, error, reload } = useApi<{ items: Campaign[] }>("/v1/employer/campaigns", [userId]);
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
      {data.items.length === 0 ? (
        <div className="mt-8">
          <Empty title="ยังไม่มีแคมเปญ" action={<ButtonLink href={`${HOME}?new=1`}>สร้างแคมเปญแรก</ButtonLink>}>
            เหมาะกับงานที่ใช้ครีเอเตอร์ตั้งแต่ 2 คนขึ้นไป ถ้าจ้างคนเดียว ลงประกาศงานหรือจ้างจากหน้าโปรไฟล์จะเร็วกว่า
          </Empty>
        </div>
      ) : (
        <>
          {running.length > 0 && <Rows title="กำลังเดินอยู่" items={running} />}
          {ended.length > 0 && <Rows title="จบแล้ว" items={ended} />}
        </>
      )}
    </Page>
  );
}

function Rows({ title, items }: { title: ReactNode; items: Campaign[] }) {
  return (
    <section className="mt-8">
      <h2 className="text-lg font-bold">{title}</h2>
      <ul className="mt-3 divide-y divide-line-2 rounded-2xl border border-line bg-white">
        {items.map((c) => (
          <li key={c.id}>
            <Link href={`${HOME}?id=${c.id}`} className="grid min-h-16 grid-cols-[20px_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3.5 transition-colors hover:bg-n-50 sm:px-5">
              <Mark kind={c.status === "completed" ? "tick" : c.status === "active" ? "now" : "wait"} className={c.status === "active" ? undefined : "text-n-500"} />
              <span className="min-w-0">
                <span className="block text-base font-semibold leading-snug">{c.title}</span>
                <Facts as="span" className="tnum mt-0.5 text-sm text-ink-2">
                  {CAMPAIGN_GOALS[c.goal]}
                  {c.budgetPerCreator > 0 ? `${baht(c.budgetPerCreator)} ต่อคน` : "แลกสินค้า"}
                </Facts>
              </span>
              <span className="inline-flex items-center gap-1 text-right text-sm text-ink-2">
                <span>
                  <span className="block whitespace-nowrap">
                    จ้างแล้ว{" "}
                    <b className="tnum font-semibold text-ink">
                      {c.hiredCount ?? 0}/{c.creatorsWanted}
                    </b>
                  </span>
                  <span className="block whitespace-nowrap">
                    ในรายชื่อ <span className="tnum">{c.memberCount ?? 0}</span>
                  </span>
                </span>
                <ChevronRight size={16} aria-hidden />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
