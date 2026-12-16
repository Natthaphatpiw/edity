"use client";

/**
 * "เก็บเข้าคลังวิดีโอ" on the finish screens of the studio and the editor: one button, nothing
 * else. What can be done with a clip afterwards (other shapes, openings for ads, a link for the
 * client) lives in the library itself.
 */
import { useRef, useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { needsPlan, signInHref } from "@/lib/api/client";
import { useSession } from "@/lib/api/session";
import type { CreatorVideo } from "@/lib/api/types";
import { useCheckout } from "@/lib/billing/checkout-store";
import { saveClip } from "@/lib/clips/library";
import type { Project } from "@/lib/editor/types";
import { cn } from "@/lib/util/format";
import { Button } from "@/components/ui/Button";
import { Duo } from "@/components/ui/Duo";

/** where a saved clip opens in the library; for a job, with the next step ready */
export const clipHref = (v: Pick<CreatorVideo, "id">, orderId?: string) => `/hub/videos?clip=${encodeURIComponent(v.id)}${orderId ? `&order=${encodeURIComponent(orderId)}` : ""}`;

export function SaveClip({
  blob,
  name,
  title,
  project,
  orderId,
  disabled,
  size = "md",
  className,
}: {
  blob: Blob;
  name: string;
  title: string;
  /** read when the button is pressed, so it is the project this file was made from */
  project: () => Project;
  orderId?: string;
  disabled?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const user = useSession((s) => s.user);
  const openCheckout = useCheckout((s) => s.openCheckout);
  const [pct, setPct] = useState<number | null>(null);
  const [saved, setSaved] = useState<CreatorVideo | null>(null);
  const [err, setErr] = useState<{ text: string; plan: boolean } | null>(null);
  const running = useRef(false);

  const save = async () => {
    // the account may have changed (a new plan) since this was drawn
    const me = useSession.getState().user;
    if (!me || running.current) return;
    running.current = true;
    setErr(null);
    setPct(0);
    try {
      setSaved(await saveClip({ blob, name, title, userId: me.id, project: project(), onProgress: setPct }));
    } catch (e) {
      setErr({ text: (e as Error).message || "เก็บไม่สำเร็จ ลองอีกครั้ง", plan: needsPlan(e) });
    } finally {
      running.current = false;
      setPct(null);
    }
  };

  if (!user)
    return (
      <p className={cn("text-sm text-ink-2", className)}>
        <a href={signInHref("/hub/videos")} target="_blank" rel="noreferrer" className="font-medium text-sky-deep hover:text-ink hover:underline">
          เข้าสู่ระบบในแท็บใหม่
        </a>{" "}
        แล้วกลับมาหน้านี้ จะเก็บคลิปเข้าคลังได้
      </p>
    );
  if (saved)
    return (
      <p className={cn("flex min-h-12 items-center gap-2 text-sm", className)} role="status">
        <Check size={17} className="shrink-0 text-good" /> เก็บแล้ว
        <Link href={clipHref(saved, orderId)} className="inline-flex min-h-11 items-center font-medium text-sky-deep hover:text-ink hover:underline">
          {orderId ? "ส่งให้แบรนด์ตรวจ" : "เปิดในคลังวิดีโอ"}
        </Link>
      </p>
    );
  return (
    <div className={className}>
      <Button variant="line" size={size} disabled={disabled || pct !== null} onClick={() => void save()}>
        <Duo name="folder" size={size === "sm" ? 18 : 20} /> {pct !== null ? `กำลังเก็บ ${Math.round(pct)}%` : "เก็บเข้าคลังวิดีโอ"}
      </Button>
      {err && (
        <p role="alert" className="mt-2 max-w-[46ch] text-sm text-bad">
          {err.text}{" "}
          {err.plan && user.plan !== "pro" && (
            <button type="button" onClick={() => openCheckout({ kind: "pro_plan", heading: "Edity Pro", sub: "คลังวิดีโอใหญ่ขึ้น แล้วเก็บคลิปนี้ต่อให้เลย", onSuccess: () => void save() })} className="font-medium text-ink underline">
              ดูแพ็กเกจ Pro
            </button>
          )}
        </p>
      )}
    </div>
  );
}
