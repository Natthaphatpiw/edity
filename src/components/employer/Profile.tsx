"use client";

/**
 * /employer/profile: who is hiring. The public part shows on job posts; the contact person is
 * never public and reaches a creator only inside an order. Saved with one explicit button.
 */
import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api/client";
import { useApi } from "@/lib/api/hooks";
import { useSession } from "@/lib/api/session";
import type { EmployerKind, EmployerProfile, MarketCategory } from "@/lib/api/types";
import { EMPLOYER_KINDS } from "@/lib/api/types";
import { cn } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { SaveBar } from "@/components/ui/SaveBar";
import { ListSkeleton } from "@/components/home/Sections";
import { Initial } from "@/components/shell/AccountButton";
import { Chips, Empty, Field, Group, PicturePicker, SaveNote, areaClass, inputClass } from "@/components/workspace/form";
import { Page, PageHead } from "@/components/workspace/WorkspaceShell";
import { PRODUCT_OPTIONS, KIND_OPTIONS } from "./controls";

const ABOUT_MAX = 600;
type Mine = { employer?: EmployerProfile };

export function EmployerProfileForm() {
  const { data, error, reload } = useApi<Mine>("/v1/employer/profile");
  const userId = useSession((s) => s.user?.id);

  return (
    <Page>
      <PageHead title="ข้อมูลนายจ้าง" sub="ครีเอเตอร์เห็นข้อมูลร้านบนประกาศงานของคุณ ยิ่งรู้ว่าใครจ้าง ก็ยิ่งกล้ายื่นข้อเสนอ" />
      <div className="mt-5 md:mt-6">
        {error && !data ? (
          <Empty
            icon="store"
            title="โหลดข้อมูลนายจ้างไม่ได้"
            action={
              <Button variant="line" onClick={reload}>
                ลองโหลดอีกครั้ง
              </Button>
            }
          >
            {error}
          </Empty>
        ) : !data || !userId ? (
          <ListSkeleton rows={4} />
        ) : (
          <Form key={data.employer?.id ?? "new"} initial={data.employer} userId={userId} />
        )}
      </div>
    </Page>
  );
}

function Form({ initial, userId }: { initial?: EmployerProfile; userId: string }) {
  const [saved, setSaved] = useState(initial);
  const [f, setF] = useState({
    name: initial?.name ?? "",
    kind: (initial?.kind ?? "shop") as EmployerKind,
    logo: initial?.logo ?? "",
    about: initial?.about ?? "",
    categories: (initial?.categories ?? []) as MarketCategory[],
    city: initial?.city ?? "",
    shopUrl: initial?.shopUrl ?? "",
    website: initial?.website ?? "",
    contactName: initial?.contactName ?? "",
    contactLine: initial?.contactLine ?? "",
    contactPhone: initial?.contactPhone ?? "",
  });
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<Partial<Record<"name" | "shopUrl" | "website", string>>>({});
  // the save row floats only while there is something to save
  const [dirty, setDirty] = useState(!initial);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => {
    setF((s) => ({ ...s, [k]: v }));
    setDirty(true);
    if (state !== "idle" && state !== "saving") setState("idle");
    if (k in fieldError) setFieldError((e) => ({ ...e, [k]: undefined }));
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (state === "saving") return;
    if (f.name.trim().length < 2) {
      setFieldError({ name: "ใส่ชื่อร้านหรือแบรนด์ อย่างน้อย 2 ตัวอักษร" });
      setState("error");
      setError("ยังบันทึกไม่ได้ ใส่ชื่อร้านหรือแบรนด์ก่อน");
      return;
    }
    setState("saving");
    setError(null);
    setFieldError({});
    try {
      const sent = { ...f, name: f.name.trim(), shopUrl: f.shopUrl.trim(), website: f.website.trim() };
      const { employer: out } = await api<{ employer: EmployerProfile }>("/v1/employer/profile", { method: "PUT", body: sent });
      // the server keeps a link only when it is a real address; say so instead of dropping it quietly
      const lost: typeof fieldError = {};
      if (sent.shopUrl && !out.shopUrl) lost.shopUrl = "ลิงก์นี้ใช้ไม่ได้ จึงยังไม่ได้บันทึก ตรวจว่าพิมพ์ครบ เช่น shopee.co.th/ชื่อร้าน";
      if (sent.website && !out.website) lost.website = "ลิงก์นี้ใช้ไม่ได้ จึงยังไม่ได้บันทึก ตรวจว่าพิมพ์ครบ เช่น www.ชื่อร้าน.com";
      setSaved(out);
      setF((s) => ({ ...s, name: out.name, shopUrl: lost.shopUrl ? s.shopUrl : out.shopUrl, website: lost.website ? s.website : out.website, logo: out.logo ?? "" }));
      setFieldError(lost);
      if (lost.shopUrl || lost.website) {
        setState("error");
        setError("บันทึกส่วนอื่นแล้ว แต่มีลิงก์ที่ใช้ไม่ได้ ดูที่ช่องด้านบน");
      } else {
        setState("saved");
        setDirty(false);
      }
    } catch (er) {
      setState("error");
      setError((er as Error).message);
    }
  };

  const seen = [EMPLOYER_KINDS[f.kind], f.city.trim()].filter(Boolean).join(", ");

  const actions = (
    <>
      <Button type="submit" disabled={state === "saving"}>
        {saved ? "บันทึกข้อมูล" : "บันทึกและเริ่มใช้งาน"}
      </Button>
      <SaveNote state={state} error={error} />
      {state === "saved" && (
        <Link href="/employer/jobs/new" className="inline-flex min-h-11 items-center text-sm text-sky-deep hover:text-ink hover:underline">
          ลงประกาศงาน
        </Link>
      )}
    </>
  );

  return (
    <form onSubmit={save} noValidate className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 md:gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0">
        <Group title="ร้านหรือแบรนด์" sub="ส่วนนี้ครีเอเตอร์เห็นบนประกาศงานของคุณ">
          <div>
            <p className="text-sm font-medium">
              โลโก้หรือรูปร้าน <span className="ml-1 text-xs font-normal text-muted">ไม่บังคับ</span>
            </p>
            <PicturePicker value={f.logo} onChange={(url) => set("logo", url)} userId={userId} shape="round" label="เลือกรูป" className="mt-2" />
          </div>
          <Field label="ชื่อร้านหรือแบรนด์" error={fieldError.name}>
            <input value={f.name} onChange={(e) => set("name", e.target.value)} maxLength={60} autoComplete="organization" aria-invalid={!!fieldError.name} className={inputClass} />
          </Field>
          <div>
            <p className="text-sm font-medium">ประเภท</p>
            <div className="mt-1.5">
              <Chips options={KIND_OPTIONS} value={[f.kind]} onChange={(v) => set("kind", v[0] ?? f.kind)} single label="ประเภทนายจ้าง" />
            </div>
          </div>
          <Field label="เกี่ยวกับร้าน" optional count={`${f.about.length}/${ABOUT_MAX}`} hint="ขายอะไร ขายมานานแค่ไหน ลูกค้าเป็นใคร เขียนสั้น ๆ พอ">
            <textarea value={f.about} onChange={(e) => set("about", e.target.value.slice(0, ABOUT_MAX))} rows={4} className={areaClass} />
          </Field>
          <div>
            <p className="flex items-baseline gap-2">
              <span className="text-sm font-medium">หมวดสินค้า</span>
              <span className="text-xs text-muted">ไม่บังคับ เลือกได้ไม่เกิน 4</span>
            </p>
            <div className="mt-1.5">
              <Chips options={PRODUCT_OPTIONS} value={f.categories} onChange={(v) => set("categories", v)} max={4} label="หมวดสินค้า" />
            </div>
          </div>
          <Field label="จังหวัด" optional className="max-w-[320px]">
            <input value={f.city} onChange={(e) => set("city", e.target.value)} maxLength={60} autoComplete="address-level1" placeholder="เช่น เชียงใหม่" className={inputClass} />
          </Field>
        </Group>

        <Group title="ช่องทางขาย" sub="ให้ครีเอเตอร์เปิดดูสินค้าจริงก่อนตัดสินใจรับงาน">
          <Field label="ลิงก์ร้าน" optional hint="ร้านใน TikTok Shop, Shopee, Lazada หรือ LINE OA" error={fieldError.shopUrl}>
            <input value={f.shopUrl} onChange={(e) => set("shopUrl", e.target.value)} maxLength={200} inputMode="url" autoComplete="url" placeholder="shopee.co.th/ชื่อร้าน" aria-invalid={!!fieldError.shopUrl} className={inputClass} />
          </Field>
          <Field label="เว็บไซต์" optional error={fieldError.website}>
            <input value={f.website} onChange={(e) => set("website", e.target.value)} maxLength={200} inputMode="url" autoComplete="url" placeholder="www.ชื่อร้าน.com" aria-invalid={!!fieldError.website} className={inputClass} />
          </Field>
        </Group>

        <Group title="ผู้ติดต่อ" sub="ไม่แสดงต่อสาธารณะ ครีเอเตอร์จะได้ข้อมูลนี้เฉพาะในออเดอร์ที่ตกลงจ้างกันแล้วเท่านั้น">
          <Field label="ชื่อผู้ติดต่อ" optional className="max-w-[420px]">
            <input value={f.contactName} onChange={(e) => set("contactName", e.target.value)} maxLength={60} autoComplete="name" className={inputClass} />
          </Field>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <Field label="LINE ID" optional>
              <input value={f.contactLine} onChange={(e) => set("contactLine", e.target.value)} maxLength={60} autoCapitalize="none" className={inputClass} />
            </Field>
            <Field label="เบอร์โทร" optional>
              <input value={f.contactPhone} onChange={(e) => set("contactPhone", e.target.value.replace(/[^\d+\- ]/g, ""))} maxLength={20} inputMode="tel" autoComplete="tel" className={cn(inputClass, "tnum")} />
            </Field>
          </div>
        </Group>
        {/* a phone keeps the button in reach; beside the form it sits in the card at the right */}
        <SaveBar stick={dirty} className="mt-5 lg:hidden">{actions}</SaveBar>
      </div>

      <Card as="aside" aria-labelledby="seen-h" className="lg:sticky lg:top-28 low:static">
        <h2 id="seen-h" className="text-sm text-ink-2">
          ครีเอเตอร์จะเห็นบนประกาศงาน
        </h2>
        <div className="mt-3 flex items-center gap-3.5">
          <Initial name={f.name.trim() || "?"} size={56} image={f.logo || undefined} />
          <div className="min-w-0">
            <p className={cn("text-lg font-semibold", !f.name.trim() && "text-ink-2")}>{f.name.trim() || "ยังไม่ได้ใส่ชื่อ"}</p>
            <p className="text-sm text-ink-2">{seen}</p>
          </div>
        </div>
        {f.about.trim() && <p className="mt-3 line-clamp-4 whitespace-pre-line text-sm">{f.about.trim()}</p>}
        {saved && (
          <p className="mt-3 border-t border-line-2 pt-3 text-sm text-ink-2">
            ลงประกาศแล้ว <span className="tnum text-ink">{saved.jobsPosted}</span> งาน{" "}
            {saved.hires > 0 ? (
              <>
                จ้างผ่าน Edity แล้ว <span className="tnum text-ink">{saved.hires}</span> งาน
              </>
            ) : (
              "ยังไม่เคยจ้างผ่าน Edity"
            )}
          </p>
        )}
        <div className="mt-5 grid justify-items-start gap-2 max-lg:hidden [&>button]:w-full">{actions}</div>
      </Card>
    </form>
  );
}
