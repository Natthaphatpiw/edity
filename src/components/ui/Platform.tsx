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

export function PlatformIcon({ p, size = 16, className }: { p: Platform; size?: number; className?: string }) {
  return (
    <Image
      src={`/brand/platform/${ICON[p]}.png`}
      alt={PLATFORMS[p]}
      title={PLATFORMS[p]}
      width={size}
      height={size}
      className={cn("shrink-0 rounded-[4px]", className)}
    />
  );
}
