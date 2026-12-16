import { cn } from "@/lib/util/format";
import { DUO, type DuoLayer, type DuoName, type DuoRole } from "./duo-data";

export type { DuoName };

/**
 * Edity's own two-tone icons (drawn in design/icons.mjs, shared with the two phone apps).
 * `invert` for an icon on ink. Sizes in use: 20 in a row of text, 24 in buttons and menus,
 * 28 to 32 in tool tiles. Small line actions (close, chevron, trash, plus) stay with lucide.
 */
export function Duo({ name, size = 24, invert, className }: { name: DuoName; size?: number; invert?: boolean; className?: string }) {
  const tone: Record<DuoRole, string> = invert ? { main: "#fff", soft: "#8b94a1", cut: "var(--ink)" } : { main: "var(--ink)", soft: "#a6afbb", cut: "#fff" };
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden focusable="false" className={cn("shrink-0", className)}>
      {(DUO[name] as readonly DuoLayer[]).map(([d, fill, stroke, width, dash], i) => (
        <path
          key={i}
          d={d}
          fill={fill ? tone[fill] : "none"}
          {...(stroke ? { stroke: tone[stroke], strokeWidth: width, strokeLinecap: "round" as const, strokeLinejoin: "round" as const } : null)}
          strokeDasharray={dash}
        />
      ))}
    </svg>
  );
}
