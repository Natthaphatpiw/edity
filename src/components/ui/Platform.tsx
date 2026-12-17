import Image from "next/image";
import { PLATFORMS, type Platform } from "@/lib/api/types";
import { cn } from "@/lib/util/format";

const ICON: Record<Platform, string> = {
  tiktok: "tiktok",
  instagram: "instagram",
  youtube: "yt",
  facebook: "facebook",
  lemon8: "lemon8",
  shopee: "shopee",
  x: "x",
};

/** `decor`: the name is written right beside it, so a screen reader hears it once */
export function PlatformIcon({ p, size = 16, className, decor }: { p: Platform; size?: number; className?: string; decor?: boolean }) {
  return (
    <Image
      src={`/brand/platform/${ICON[p]}.png`}
      alt={decor ? "" : PLATFORMS[p]}
      title={decor ? undefined : PLATFORMS[p]}
      width={size}
      height={size}
      className={cn("shrink-0 rounded-sm", className)}
    />
  );
}
