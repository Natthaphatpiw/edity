"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { api, outOfCredits } from "@/lib/api/client";
import { useSession } from "@/lib/api/session";
import type { SmartBriefDraft } from "@/lib/api/types";
import { useCheckout } from "@/lib/billing/checkout-store";
import { baht } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { Dash } from "@/components/ui/Marks";
import { Modal, Problem } from "@/components/workspace/Modal";
import { areaClass, Field, inputClass } from "@/components/workspace/form";
import { lines, type CampaignDraft } from "./model";

const EXTRA_MAX = 2000;

/** the AI writes a first version of the brief; nothing in the form changes until the employer takes it */
export function SmartBrief({ draft, fixedPrice, onUse, onClose }: { draft: CampaignDraft; fixedPrice?: boolean; onUse: (patch: Partial<CampaignDraft>, warnings: string[]) => void; onClose: () => void }) {
  const refreshCredits = useSession((s) => s.refreshCredits);
  const openCheckout = useCheckout((s) => s.openCheckout);
  const [product, setProduct] = useState(draft.product);
  const [points, setPoints] = useState(draft.points);
  const [audience, setAudience] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [noCredits, setNoCredits] = useState(false);
  const [out, setOut] = useState<SmartBriefDraft | null>(null);

  const write = async () => {
    if (busy) return;
    if (product.trim().length < 2) {
      setError("ใส่ชื่อสินค้าก่อน AI จะได้รู้ว่าเขียนถึงอะไร");
      return;
    }
    setBusy(true);
    setError(null);
    setNoCredits(false);
    try {
      const r = await api<{ draft: SmartBriefDraft }>("/v1/ai-tools/smart-brief", {
        body: {
          productName: product.trim(),
          goal: draft.goal,
          category: draft.category,
          targetAudience: audience.trim(),
          keyPoints: lines(points).join(", "),
          evergreen: draft.evergreen,
          threeHooks: draft.threeHooks,
          sparkAdsDays: draft.sparkAdsDays,
          editableHandoff: draft.editableHandoff,
        },
      });
      setOut(r.draft);
      void refreshCredits();
    } catch (e) {
      setNoCredits(outOfCredits(e));
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const use = () => {
    if (!out) return;
    const hooks = out.hookSuggestions.length ? `\n\nแนวเปิดคลิปที่ลองได้:\n${out.hookSuggestions.map((h) => `- ${h}`).join("\n")}` : "";
    onUse(
      {
        product: product.trim(),
        points,
        title: draft.title.trim() || out.title,
        extra: `${out.body.trim()}${hooks}`.slice(0, EXTRA_MAX),
        agreementText: draft.agreementText.trim() || out.agreementText,
        ...(!fixedPrice && !draft.budget && out.recommendedBudgetMin >= 300 ? { budget: String(out.recommendedBudgetMin) } : {}),
      },
      out.complianceWarnings,
    );
  };

  return (
    <Modal
      title="ให้ AI ร่างบรีฟ"
      sub={out ? "อ่านก่อนใช้ แก้ทุกอย่างได้ในแบบฟอร์ม" : "ใช้เฉพาะข้อมูลที่คุณใส่ ยิ่งบอกละเอียดยิ่งตรง ใช้เครดิตเมื่อเขียนสำเร็จเท่านั้น"}
      onClose={onClose}
      busy={busy}
      footer={
        out ? (
          <>
            <Button variant="quiet" onClick={() => setOut(null)}>
              แก้ข้อมูลแล้วเขียนใหม่
            </Button>
            <Button onClick={use}>ใช้ร่างนี้</Button>
          </>
        ) : (
          <Button onClick={() => void write()} disabled={busy}>
            {busy && <Loader2 size={16} className="animate-spin" aria-hidden />}
            {busy ? "กำลังเขียน" : "เขียนบรีฟ"}
          </Button>
        )
      }
    >
      {out ? (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
          <div>
            <p className="text-lg font-semibold">{out.title}</p>
            <p className="mt-1.5 whitespace-pre-line">{out.body}</p>
          </div>
          <Part title="แนวเปิดคลิป" items={out.hookSuggestions} />
          <Part title="ข้อควรระวังของสินค้าหมวดนี้" items={out.complianceWarnings} />
          {!fixedPrice && out.recommendedBudgetMin > 0 && (
            <p className="rounded-2xl bg-n-100 px-4 py-3">
              <span className="font-medium">งบตั้งต้นที่ AI เสนอ</span>{" "}
              <span className="tnum">
                {baht(out.recommendedBudgetMin)} ถึง {baht(out.recommendedBudgetMax)}
              </span>{" "}
              ต่อคน
              <span className="block text-sm text-ink-2">เป็นตัวเลขไว้เริ่มคุย ไม่ใช่ราคากลางของตลาด</span>
            </p>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          <Field label="สินค้า">
            <input value={product} onChange={(e) => setProduct(e.target.value)} maxLength={120} readOnly={busy} placeholder="เช่น สบู่สมุนไพรทำมือ ก้อนละ 89 บาท" className={inputClass} />
          </Field>
          <Field label="จุดขาย" hint="บรรทัดละข้อ" optional>
            <textarea value={points} onChange={(e) => setPoints(e.target.value)} rows={4} maxLength={600} readOnly={busy} placeholder={"ไม่มีน้ำหอม\nกลิ่นใบเตยจากใบจริง"} className={areaClass} />
          </Field>
          <Field label="ลูกค้าเป็นใคร" optional>
            <input value={audience} onChange={(e) => setAudience(e.target.value)} maxLength={200} readOnly={busy} placeholder="เช่น คนผิวแพ้ง่าย อายุ 25 ถึง 40" className={inputClass} />
          </Field>
          {error && (
            <div className="grid grid-cols-1 justify-items-start gap-2">
              <Problem className="w-full">{error}</Problem>
              {noCredits && (
                <Button
                  variant="line"
                  size="sm"
                  // the payment window opens over this one, so what was typed stays
                  onClick={() => openCheckout({ kind: "credits", onSuccess: () => (setError(null), setNoCredits(false)) })}
                >
                  เติมเครดิต
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

function Part({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div>
      <p className="font-medium">{title}</p>
      <ul className="mt-1 grid gap-1">
        {items.map((t) => (
          <li key={t} className="flex gap-2.5">
            <Dash />
            <span className="min-w-0">{t}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
