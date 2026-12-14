"use client";

import Link from "next/link";
import { useRef } from "react";
import type { Template } from "@/lib/api/types";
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
      {/* one frame for every ratio, so a row of tiles keeps one edge; a 3:4 cover is cropped to it */}
      <div className="relative aspect-[9/16] overflow-hidden rounded-xl bg-n-900 ring-1 ring-ink/10 transition-[translate,box-shadow] duration-200 group-hover:-translate-y-0.5 group-hover:shadow-lift">
        {/* eslint-disable-next-line @next/next/no-img-element -- a cover can be a data: URL drawn in the editor */}
        <img src={t.cover} alt="" loading={priority ? "eager" : "lazy"} className="absolute inset-0 h-full w-full object-cover" />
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
      </div>
      {/* the covers carry words of their own, so nothing is printed over them */}
      <p className="mt-2.5 line-clamp-1 text-sm font-semibold leading-snug">{t.title}</p>
      <p className="tnum mt-0.5 flex items-baseline justify-between gap-2 text-xs text-ink-2">
        <span className="truncate">
          {t.slotCount} ช่อง {Math.round(t.duration)} วินาที
        </span>
        <span className={cn("shrink-0", t.price > 0 && "font-semibold text-ink")}>{t.price > 0 ? (t.owned ? "ปลดล็อกแล้ว" : `${t.creditPrice ?? 12} เครดิต`) : "ฟรี"}</span>
      </p>
      {t.source === "community" && (
        <p className="mt-1 flex items-center gap-1.5 text-xs text-ink-2">
          <span className="truncate">@{t.author.handle}</span>
          <SampleTag className="shrink-0" />
        </p>
      )}
    </Link>
  );
}
