"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { api, ApiError } from "@/lib/api/client";
import { useSession } from "@/lib/api/session";
import { authClient } from "@/lib/auth-client";

/**
 * Keeps the app's session store in step with Better Auth: signing in or out anywhere (this tab,
 * another tab, the sign-in pages) reaches every component that reads `useSession`.
 * Mounted once in the root layout; renders nothing.
 */
export function SessionBridge() {
  const { data, isPending, error } = authClient.useSession();
  const token = data?.session?.token ?? null;

  useEffect(() => {
    if (isPending) return;
    const s = useSession.getState();
    // the session could not be read (offline, or sign-in not set up): fall back to the stored token
    if (error && !token) void s.hydrate();
    else void s.adopt(token);
  }, [token, isPending, error]);

  // name, email or picture changed in the account settings: read the account again
  const stamp = data?.user ? `${data.user.name}|${data.user.email}|${data.user.image ?? ""}|${data.user.emailVerified}` : null;
  const seen = useRef<string | null>(null);
  useEffect(() => {
    if (!stamp) return;
    if (seen.current && seen.current !== stamp) void useSession.getState().hydrate();
    seen.current = stamp;
  }, [stamp]);

  // ?ref=EDxxxxxx on an invite link: kept until the visitor has an account, then claimed once
  useEffect(() => {
    if (typeof window === "undefined") return;
    const ref = new URLSearchParams(window.location.search).get("ref")?.trim();
    if (ref && /^ED[0-9A-F]{6}$/i.test(ref)) {
      try {
        localStorage.setItem("edity:ref", ref.toUpperCase());
      } catch {
        /* ignore */
      }
    }
  }, []);

  useEffect(() => {
    if (!token) return;
    let code: string | null = null;
    try {
      code = localStorage.getItem("edity:ref");
    } catch {
      return;
    }
    if (!code) return;
    const done = () => {
      try {
        localStorage.removeItem("edity:ref");
      } catch {
        /* claimed all the same; a second claim changes nothing */
      }
    };
    api("/v1/referrals/claim", { method: "POST", body: { code } }).then(
      () => {
        done();
        void useSession.getState().refreshCredits();
      },
      // refused for good (used, too old, wrong code); anything else is tried again next visit
      (e: unknown) => {
        if (e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 401 && e.status !== 429) done();
      },
    );
  }, [token]);

  return <WelcomeCredits />;
}

/** said once, right after a new account got its free credits */
function WelcomeCredits() {
  const n = useSession((s) => s.welcomeCredits);
  const dismiss = useSession((s) => s.dismissWelcome);
  useEffect(() => {
    if (!n) return;
    const t = setTimeout(dismiss, 12_000);
    return () => clearTimeout(t);
  }, [n, dismiss]);
  if (!n) return null;
  return (
    <div
      role="status"
      className="rise fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-[420px] items-start gap-3 rounded-2xl bg-ink px-4 py-3.5 text-white shadow-lift lg:bottom-6"
    >
      <p className="min-w-0 flex-1 text-sm leading-relaxed">
        <span className="font-semibold text-lime">ได้รับ {n} เครดิตฟรีแล้ว</span> ใช้ให้ AI ตัดคลิป วางเทมเพลต หรือทำรูปประกอบได้เลย
      </p>
      <button type="button" onClick={dismiss} aria-label="ปิด" className="-mr-1 grid size-11 -my-2 shrink-0 place-items-center rounded-full text-white/70 hover:bg-white/10 hover:text-white">
        <X size={16} />
      </button>
    </div>
  );
}
