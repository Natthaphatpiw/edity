"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useSession } from "@/lib/api/session";
import { buttonClass } from "@/components/ui/Button";

export function Initial({ name, size = 32 }: { name: string; size?: number }) {
  const ch = Array.from(name.trim())[0] ?? "?";
  return (
    <span
      aria-hidden
      className="grid shrink-0 place-items-center rounded-full bg-note-sky font-semibold text-sky-ink ring-1 ring-sky/40"
      style={{ width: size, height: size, fontSize: size * 0.44 }}
    >
      {ch}
    </span>
  );
}

export function AccountButton() {
  const ready = useSession((s) => s.ready);
  const user = useSession((s) => s.user);
  const hydrate = useSession((s) => s.hydrate);
  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  if (!ready) return <span className="h-9 w-24 rounded-full bg-n-100" aria-hidden />;
  if (!user)
    return (
      <Link href="/login" className={buttonClass("ink", "sm")}>
        เข้าสู่ระบบ
      </Link>
    );
  return (
    <Link href="/account" className="flex items-center gap-2 rounded-full py-1 pl-1 pr-3 text-sm font-medium hover:bg-n-100">
      <Initial name={user.name} />
      <span className="hidden max-w-[9rem] truncate lg:inline">{user.name}</span>
    </Link>
  );
}
