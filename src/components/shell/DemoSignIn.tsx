"use client";

import { useId, useState } from "react";
import { useSession } from "@/lib/api/session";
import type { Role, User } from "@/lib/api/types";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/util/format";

const ROLES: { v: Role; label: string; hint: string }[] = [
  { v: "creator", label: "ครีเอเตอร์", hint: "ตัดคลิป ขายเทมเพลต รับงาน" },
  { v: "brand", label: "แบรนด์ / ร้านค้า", hint: "จ้างครีเอเตอร์ ลงประกาศงาน" },
];

/** Demo sign-in: no password, the email only keeps accounts apart. */
export function DemoSignIn({
  onDone,
  defaultRole = "creator",
  submitLabel = "เข้าสู่ระบบ",
  compact,
}: {
  onDone?: (u: User) => void;
  defaultRole?: Role;
  submitLabel?: string;
  compact?: boolean;
}) {
  const signIn = useSession((s) => s.signIn);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>(defaultRole);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = useId();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) return setError("ใส่ชื่อที่อยากให้แสดงก่อน");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError("อีเมลดูไม่ถูกต้อง");
    setBusy(true);
    try {
      const u = await signIn({ name: name.trim(), email: email.trim().toLowerCase(), role });
      onDone?.(u);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className={cn("grid gap-3", !compact && "sm:grid-cols-2")}>
        <div>
          <label htmlFor={`${id}-n`} className="mb-1.5 block text-sm font-medium">
            ชื่อที่แสดง
          </label>
          <input
            id={`${id}-n`}
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="nickname"
            placeholder="เช่น มายด์ รีวิวทุกอย่าง"
            className="h-11 w-full rounded-[12px] border border-line bg-white px-3.5 outline-none transition-colors placeholder:text-muted focus:border-sky-deep"
          />
        </div>
        <div>
          <label htmlFor={`${id}-e`} className="mb-1.5 block text-sm font-medium">
            อีเมล
          </label>
          <input
            id={`${id}-e`}
            type="email"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            placeholder="you@example.com"
            className="h-11 w-full rounded-[12px] border border-line bg-white px-3.5 outline-none transition-colors placeholder:text-muted focus:border-sky-deep"
          />
        </div>
      </div>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">ใช้ Edity ในฐานะ</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {ROLES.map((r) => (
            <label
              key={r.v}
              className={cn(
                "flex cursor-pointer items-start gap-2.5 rounded-[12px] border px-3.5 py-2.5 transition-colors",
                role === r.v ? "border-ink bg-white" : "border-line bg-white/60 hover:border-n-400",
              )}
            >
              <input type="radio" name={`${id}-role`} checked={role === r.v} onChange={() => setRole(r.v)} className="mt-1 accent-[var(--ink)]" />
              <span>
                <span className="block text-[15px] font-medium">{r.label}</span>
                <span className="block text-[13px] text-ink-2">{r.hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
      <Button type="submit" disabled={busy} className="w-full sm:w-auto">
        {busy ? "กำลังเข้าสู่ระบบ…" : submitLabel}
      </Button>
      <p className="text-[13px] leading-relaxed text-ink-2">
        ตอนนี้เป็นการเข้าสู่ระบบแบบเดโม ไม่มีรหัสผ่าน อีเมลใช้แยกบัญชีเท่านั้น ใช้อีเมลเดิมกลับมาเมื่อไหร่ Edity ก็จำสไตล์ของคุณได้
      </p>
    </form>
  );
}
