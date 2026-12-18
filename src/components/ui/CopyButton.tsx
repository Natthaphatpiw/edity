"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Check, Copy, Share2 } from "lucide-react";
import { cn } from "@/lib/util/format";
import { Button } from "./Button";

const SAID_MS = 1500;

/** copies, and remembers for 1.5 s how it went */
function useCopy(text: string | (() => string), field?: string) {
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  useEffect(() => {
    if (state === "idle") return;
    const t = setTimeout(() => setState("idle"), state === "done" ? SAID_MS : 4000);
    return () => clearTimeout(t);
  }, [state]);
  const copy = () => {
    const words = typeof text === "function" ? text() : text;
    // writeText is missing on a page that is not served over https
    Promise.resolve(navigator.clipboard?.writeText(words) ?? Promise.reject()).then(
      () => setState("done"),
      () => {
        setState("failed");
        if (field) document.querySelector<HTMLInputElement | HTMLTextAreaElement>(`#${field}`)?.select();
      },
    );
  };
  return { state, copy };
}

/**
 * Copies a link, a code or a message: the icon turns into a tick beside "คัดลอกแล้ว". `text` can be a
 * function for an address known only in the browser. `field` is the id of the field that shows the same
 * words: it is selected when the browser refuses to copy. Give `icon` when the button is not called copy.
 */
export function CopyButton({
  text,
  label = "คัดลอก",
  icon,
  field,
  variant = "line",
  size = "sm",
  className,
}: {
  text: string | (() => string);
  label?: string;
  icon?: ReactNode;
  field?: string;
  variant?: "line" | "ink" | "quiet";
  size?: "sm" | "md";
  className?: string;
}) {
  const { state, copy } = useCopy(text, field);
  return (
    <Button variant={variant} size={size} className={className} onClick={copy}>
      {state === "done" ? <Check size={16} aria-hidden /> : (icon ?? <Copy size={16} aria-hidden />)}
      {/* both words take the room, so the button does not change its width */}
      <span role="status" className="grid justify-items-center">
        <span className={cn("[grid-area:1/1]", state !== "idle" && "invisible")}>{label}</span>
        {state !== "failed" && <span className={cn("[grid-area:1/1]", state !== "done" && "invisible")}>คัดลอกแล้ว</span>}
        {state === "failed" && <span className="[grid-area:1/1]">คัดลอกไม่ได้ เลือกข้อความแทน</span>}
      </span>
    </Button>
  );
}

/**
 * Sends a page on: the phone's own share sheet where there is one, else the link is copied and says so.
 * `path` starts with "/". The words are for the app it is shared to. `icon`: a round button without a
 * word, for beside the "⋯" of a heading.
 */
export function ShareButton({ path, title, label = "แชร์", icon, className }: { path: string; title: string; label?: string; icon?: boolean; className?: string }) {
  const { state, copy } = useCopy(() => `${location.origin}${path}`);
  const share = () => {
    // a desktop's share sheet is a detour: there a link is what people want
    if (!navigator.share || !window.matchMedia("(pointer: coarse)").matches) return copy();
    navigator.share({ title, url: `${location.origin}${path}` }).catch((e: Error) => e.name !== "AbortError" && copy());
  };
  return (
    <span className={cn("relative inline-flex", className)}>
      {icon ? (
        <button type="button" onClick={share} aria-label={`${label} ${title}`} title={label} className="grid size-11 place-items-center rounded-full text-n-700 transition-colors hover:bg-n-100 hover:text-ink">
          {state === "done" ? <Check size={20} aria-hidden /> : <Share2 size={20} aria-hidden />}
        </button>
      ) : (
        <Button variant="quiet" size="sm" onClick={share} aria-label={`${label} ${title}`}>
          {state === "done" ? <Check size={17} aria-hidden /> : <Share2 size={17} aria-hidden />}
          {label}
        </Button>
      )}
      {/* on top of the page, so nothing beside the button moves */}
      <span role="status" className="pointer-events-none absolute right-0 top-full z-10 mt-1">
        {state !== "idle" && <span className="block whitespace-nowrap rounded-full bg-ink px-3 py-1 text-sm text-white">{state === "done" ? "คัดลอกลิงก์แล้ว" : "คัดลอกไม่ได้"}</span>}
      </span>
    </span>
  );
}

/** a short value in a table that is copied by pressing it: a phone number, a tracking number, a code */
export function CopyText({ text, what }: { text: string; what: string }) {
  const { state, copy } = useCopy(text);
  return (
    <button type="button" onClick={copy} aria-label={`คัดลอก${what} ${text}`} className="-my-2 inline-flex min-h-11 max-w-full items-center gap-1.5 text-left font-medium transition-colors hover:text-sky-deep active:text-sky-deep @5xl:my-0 @5xl:min-h-7">
      <span className="tnum min-w-0 break-all">{state === "failed" ? "คัดลอกไม่ได้ เลือกข้อความแทน" : text}</span>
      <span role="status" className="inline-flex shrink-0 items-center gap-1 text-sm text-ink-2">
        {state === "done" ? (
          <>
            <Check size={14} aria-hidden /> คัดลอกแล้ว
          </>
        ) : (
          <Copy size={14} aria-hidden />
        )}
      </span>
    </button>
  );
}
