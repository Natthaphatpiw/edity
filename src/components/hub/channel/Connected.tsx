"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/api/client";
import { useSession } from "@/lib/api/session";
import type { ChannelStats } from "@/lib/api/types";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";

/** hands TikTok's answer to whoever asked: the phone app, or this browser's own account */
export function Connected() {
  const q = useSearchParams();
  const router = useRouter();
  const ready = useSession((s) => s.ready);
  const user = useSession((s) => s.user);
  const [error, setError] = useState<string | null>(null);
  const [code, state] = [q.get("code") ?? "", q.get("state") ?? ""];
  const app = state.startsWith("app.");
  const back = `edity://hub/channel/connected?${new URLSearchParams(code ? { code, state } : { error: q.get("error") ?? "cancelled", state })}`;

  // the code works once; React runs an effect twice while developing
  const sent = useRef(false);
  useEffect(() => {
    if (app) {
      location.replace(back);
      return;
    }
    if (!code || !ready || !user || sent.current) return;
    sent.current = true;
    api<ChannelStats>("/v1/hub/channel/connected", { method: "POST", body: { code, state } }).then(
      () => router.replace("/hub/channel"),
      (e: Error) => setError(e.message),
    );
  }, [app, back, code, state, ready, user, router]);

  const say = (title: string, text: string, action: React.ReactNode) => (
    <div className="card w-full max-w-md text-center">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="mt-1.5 text-ink-2">{text}</p>
      <div className="mt-6">{action}</div>
    </div>
  );
  if (app)
    return say(
      code ? "กลับไปที่แอป Edity" : "ยังไม่ได้เชื่อม TikTok",
      code ? "ถ้าแอปไม่เปิดเอง กดปุ่มด้านล่าง" : "กลับไปที่แอป แล้วลองใหม่เมื่อพร้อม",
      <Button onClick={() => location.assign(back)}>เปิดแอป Edity</Button>,
    );
  if (!code || error || (ready && !user))
    return say(
      "ยังไม่ได้เชื่อม TikTok",
      error ?? (code ? "เข้าสู่ระบบบัญชีที่กดเชื่อม แล้วลองใหม่อีกครั้ง" : "คุณกดยกเลิกในหน้า TikTok ใส่ตัวเลขเองต่อได้ หรือเชื่อมใหม่เมื่อพร้อม"),
      <ButtonLink href="/hub/channel">กลับไปหน้าสถิติช่อง</ButtonLink>,
    );
  return (
    <p role="status" className="flex items-center gap-3 text-lg">
      <Spinner size={22} /> กำลังอ่านตัวเลขจาก TikTok
    </p>
  );
}
