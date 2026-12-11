"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { signInHref } from "@/lib/api/client";
import { useSession } from "@/lib/api/session";
import { cn } from "@/lib/util/format";
import { buttonClass } from "@/components/ui/Button";
import { WaitingCount } from "./WaitingCount";

export function Initial({ name, size = 32, image }: { name: string; size?: number; image?: string | null }) {
  const ch = Array.from(name.trim())[0] ?? "?";
  // the picture that came with a Google sign-in, or one uploaded through Edity (served by the API, or by a local API in development)
  if (image && /^(https:\/\/|http:\/\/localhost[:/]|\/(?!\/))/.test(image))
    return (
      // eslint-disable-next-line @next/next/no-img-element -- a small remote profile picture; the image optimizer would need every provider's host allowed
      <img src={image} alt="" referrerPolicy="no-referrer" width={size} height={size} className="shrink-0 rounded-full object-cover ring-1 ring-line" style={{ width: size, height: size }} />
    );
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
  // SessionBridge (root layout) fills the store; until it has, a placeholder holds the space
  const ready = useSession((s) => s.ready);
  const user = useSession((s) => s.user);
  const router = useRouter();

  if (!ready) return <span className="h-9 w-24 rounded-full bg-n-100" aria-hidden />;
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
        className={buttonClass("ink", "sm")}
      >
        เข้าสู่ระบบ
      </Link>
    );
  const out = user.status === "standard" && user.credits <= 0;
  return (
    <div className="flex items-center gap-1">
      <Link
        href="/account#credits"
        title={user.status === "trial" ? "บัญชีทดลองใช้: ใช้ AI ได้โดยไม่หักเครดิต" : "เครดิตสำหรับงานที่ให้ AI ทำ"}
        className={cn(
          "tnum inline-flex h-9 items-center whitespace-nowrap rounded-full px-3 text-[13px] font-semibold",
          out ? "bg-bad-tint text-bad hover:bg-bad-tint/70" : "bg-lime-tint text-lime-ink hover:bg-lime/50",
        )}
      >
        {user.status === "trial" ? "ทดลองใช้ฟรี" : user.status === "suspended" ? "พักการใช้ AI" : `${user.credits.toLocaleString("th-TH")} เครดิต`}
      </Link>
      <Link href="/account" className="relative flex min-h-10 items-center gap-2 rounded-full py-1 pl-1 pr-1 text-sm font-medium hover:bg-n-100 xl:pr-3">
        <Initial name={user.name} image={user.image} />
        <span className="sr-only xl:not-sr-only xl:max-w-[9rem] xl:truncate">
          <span className="xl:hidden">บัญชีของ </span>
          {user.name}
        </span>
        {/* below 640px the header has no employer link: its count rides on the account picture */}
        <WaitingCount side="employer" className="absolute -right-0.5 -top-0.5 ring-2 ring-white sm:hidden" />
      </Link>
    </div>
  );
}
