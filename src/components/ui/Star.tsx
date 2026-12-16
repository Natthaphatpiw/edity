import Image from "next/image";
import { cn } from "@/lib/util/format";

/**
 * น้อง Edity standing still (the 3D picture). One per page, and only where Edity itself does or
 * says something. For the figure that acts things out while the AI works, see components/mascot.
 */
export function Star({ size = 220, bob, className, priority }: { size?: number; bob?: boolean; className?: string; priority?: boolean }) {
  const small = size <= 120;
  return (
    <Image
      src={small ? "/brand/edity-star-sm.webp" : "/brand/edity-star.webp"}
      alt=""
      width={small ? 260 : 1000}
      height={small ? 256 : 981}
      sizes={`${size}px`}
      priority={priority}
      draggable={false}
      className={cn("pointer-events-none h-auto shrink-0 select-none", bob && "bob", className)}
      style={{ width: size }}
    />
  );
}
