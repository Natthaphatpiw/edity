"use client";

/** A QR of a link, to show at a meeting or put in a slide. */
import { useMemo } from "react";
import { Download } from "lucide-react";
import { encodeQrMatrix } from "@/lib/util/qr";
import { cn } from "@/lib/util/format";

const QUIET = 4;
function pathOf(text: string) {
  const m = encodeQrMatrix(text);
  return { size: m.length + QUIET * 2, d: m.flatMap((row, y) => row.map((on, x) => (on ? `M${x + QUIET},${y + QUIET}h1v1h-1z` : ""))).join("") };
}

export function LinkQr({ url, name, className }: { url: string; name: string; className?: string }) {
  const q = useMemo(() => pathOf(url), [url]);
  const save = () => {
    const cell = Math.ceil(1000 / q.size);
    const c = Object.assign(document.createElement("canvas"), { width: cell * q.size, height: cell * q.size });
    const g = c.getContext("2d")!;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = "#000";
    g.scale(cell, cell);
    g.fill(new Path2D(q.d));
    Object.assign(document.createElement("a"), { href: c.toDataURL("image/png"), download: `${name}-qr.png` }).click();
  };
  return (
    <div className={cn("text-center", className)}>
      <svg viewBox={`0 0 ${q.size} ${q.size}`} shapeRendering="crispEdges" role="img" aria-label={`QR ไปที่ ${url}`} className="block w-full rounded-xl bg-white">
        <path d={q.d} fill="#000" />
      </svg>
      <button type="button" onClick={save} className="mx-auto mt-1 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-sky-deep hover:text-ink hover:underline">
        <Download size={15} aria-hidden /> บันทึกรูป QR
      </button>
    </div>
  );
}
