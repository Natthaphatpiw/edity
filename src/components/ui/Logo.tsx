import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/util/format";

export function Logo({ className, href = "/" }: { className?: string; href?: string }) {
  return (
    <Link href={href} aria-label="Edity หน้าแรก" className={cn("inline-flex min-h-11 shrink-0 items-center", className)}>
      <Image src="/brand/edity-wordmark@2x.png" alt="Edity" width={364} height={96} priority className="h-7 w-auto" />
    </Link>
  );
}
