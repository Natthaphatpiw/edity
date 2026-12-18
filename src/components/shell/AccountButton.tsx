"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { signInHref } from "@/lib/api/client";
import { useSession } from "@/lib/api/session";
import { cn, initialOf } from "@/lib/util/format";
import { press } from "@/components/ui/Button";
import { Duo } from "@/components/ui/Duo";
import { Dropdown, menuRow } from "./Dropdown";
import { MORE } from "./nav";
import { WaitingCount } from "./WaitingCount";

export function Initial({ name, size = 32, image }: { name: string; size?: number; image?: string | null }) {
  const ch = initialOf(name);
  // the picture that came with a Google sign-in, or one uploaded through Edity (served by the API, or by a local API in development)
  if (image && /^(https:\/\/|http:\/\/localhost[:/]|\/(?!\/))/.test(image))
    return (
      // eslint-disable-next-line @next/next/no-img-element -- a small remote profile picture; the image optimizer would need every provider's host allowed
      <img src={image} alt="" referrerPolicy="no-referrer" width={size} height={size} className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />
    );
  return (
    <span
      aria-hidden
      className="grid shrink-0 place-items-center rounded-full bg-[#cfe3f8] font-medium text-ink"
      style={{ width: size, height: size, fontSize: size * 0.4 }}
    >
      {ch}
    </span>
  );
}

/** what is left to spend, in words the account's state allows */
export function creditLabel(user: { status: string; credits: number }) {
  return user.status === "trial" ? "ทดลองใช้ฟรี" : user.status === "suspended" ? "พักการใช้ AI" : `${user.credits.toLocaleString("th-TH")} เครดิต`;
}

export function AccountButton() {
  // SessionBridge (root layout) fills the store; until it has, a placeholder holds the space
  const ready = useSession((s) => s.ready);
  const user = useSession((s) => s.user);
  const signOut = useSession((s) => s.signOut);
  const router = useRouter();

  if (!ready) return <span className="h-12 w-28 rounded-full bg-white/70" aria-hidden />;
  if (!user)
    return (
      <Link
        href="/auth/sign-in"
        // come back to this page afterwards (read on click: the path is not known while prerendering)
        onClick={(e) => {
          const here = window.location.pathname + window.location.search;
          if (here === "/" || here.startsWith("/auth")) return;
          e.preventDefault();
          router.push(signInHref(here));
        }}
        className={cn("inline-flex h-12 items-center whitespace-nowrap rounded-full bg-ink px-5.5 text-[0.9375rem] font-medium text-white hover:bg-n-800", press)}
      >
        เข้าสู่ระบบ
      </Link>
    );
  const out = user.status === "standard" && user.credits <= 0;
  return (
    <>
      <Link
        href="/account#credits"
        title={user.status === "trial" ? "บัญชีทดลองใช้: ใช้ AI ได้โดยไม่หักเครดิต" : "เครดิตสำหรับงานที่ให้ AI ทำ"}
        className={cn("tnum hidden h-12 shrink-0 items-center whitespace-nowrap rounded-full bg-white px-4.5 text-sm font-medium shadow-note hover:bg-n-50 sm:inline-flex", press, out && "text-bad")}
      >
        {creditLabel(user)}
      </Link>
      <Dropdown label={`บัญชีของ ${user.name}`} buttonClassName={cn("grid size-12 shrink-0 place-items-center rounded-full", press)} button={<Initial name={user.name} image={user.image} size={48} />}>
        {() => (
          <>
            <Link href="/account" className={cn(menuRow, "py-2")}>
              <Initial name={user.name} image={user.image} size={44} />
              <span className="min-w-0">
                <span className="block truncate font-medium">{user.name}</span>
                <span className={cn("tnum block text-sm", out ? "text-bad" : "text-ink-2")}>
                  {creditLabel(user)}
                  {user.plan === "pro" && " แพ็กเกจ Pro"}
                </span>
              </span>
            </Link>
            <div className="my-2 h-px bg-line-2" />
            <Link href="/account#credits" className={menuRow}>
              <Duo name="coin" /> เครดิตและการเติม
            </Link>
            {MORE.map((n) => (
              <Link key={n.href} href={n.href} className={menuRow}>
                <Duo name={n.icon} /> {n.label}
                {n.side && <WaitingCount side={n.side} className="ml-auto" />}
              </Link>
            ))}
            <Link href="/account" className={menuRow}>
              <Duo name="gear" /> ตั้งค่าบัญชี
            </Link>
            <div className="my-2 h-px bg-line-2" />
            <button type="button" onClick={() => void signOut()} className={cn(menuRow, "text-ink-2")}>
              ออกจากระบบ
            </button>
          </>
        )}
      </Dropdown>
    </>
  );
}
