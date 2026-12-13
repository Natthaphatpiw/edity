"use client";

import Link from "next/link";
import { useRef } from "react";
import type { Template } from "@/lib/api/types";
import { TEMPLATE_CATEGORIES } from "@/lib/ai/template-spec";
import { cn } from "@/lib/util/format";
import { SampleTag } from "@/components/ui/Marks";

type Tile = Pick<Template, "id" | "title" | "cover" | "previewVideo" | "price" | "duration" | "slotCount" | "uses" | "category" | "author" | "aspectRatio" | "source" | "creditPrice"> & { owned?: boolean };

export function TemplateTile({ t, className, priority }: { t: Tile; className?: string; priority?: boolean }) {
  const vid = useRef<HTMLVideoElement>(null);
  const play = () => {
    const v = vid.current;
    if (!v) return;
    v.currentTime = 0;
    void v.play().catch(() => undefined);
  };
  const stop = () => vid.current?.pause();
  return (
    <Link
      href={`/templates/${t.id}`}
      onMouseEnter={play}
      onMouseLeave={stop}
      onFocus={play}
      onBlur={stop}
      className={cn("group relative block focus-visible:outline-offset-4", className)}
    >
      <div
        className="relative overflow-hidden rounded-[16px] bg-n-900 shadow-object ring-1 ring-ink/10 transition-transform duration-200 group-hover:-translate-y-1"
        style={{ aspectRatio: t.aspectRatio === "3:4" ? "3/4" : t.aspectRatio === "1:1" ? "1/1" : "9/16" }}
      >
        {t.cover.startsWith("data:") ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={t.cover} alt="" className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={t.cover} alt="" loading={priority ? "eager" : "lazy"} className="absolute inset-0 h-full w-full object-cover" />
        )}
        {t.previewVideo && (
          <video
            ref={vid}
            src={t.previewVideo}
            muted
            loop
            playsInline
            preload="none"
            aria-hidden
            className="absolute inset-0 h-full w-full object-cover opacity-0 transition-opacity duration-300 group-hover:opacity-100"
          />
        )}
        <span
          className={cn(
            "absolute right-2 top-2 rounded-full px-2 py-0.5 text-[12px] font-semibold",
            "bg-white text-ink",
          )}
        >
          {t.price > 0 ? (t.owned ? "ปลดล็อกแล้ว" : `${t.creditPrice ?? 12} เครดิต`) : "ฟรี"}
        </span>
        <span className="tnum absolute bottom-2 left-2 rounded-full bg-ink/70 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm">
          {t.slotCount} ช่อง · {Math.round(t.duration)} วิ
        </span>
      </div>
      <p className="mt-2 line-clamp-1 text-[14px] font-semibold leading-snug">{t.title}</p>
      <p className="flex items-center gap-1.5 text-[12px] text-muted">
        <span className="truncate">{t.author.handle === "edity" ? "ทีม Edity" : `@${t.author.handle}`}</span>
        <span aria-hidden>·</span>
        <span className="shrink-0">{TEMPLATE_CATEGORIES[t.category] ?? t.category}</span>
        {t.source === "community" && <SampleTag className="ml-auto shrink-0" />}
      </p>
    </Link>
  );
}
