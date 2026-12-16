import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/util/format";

export function Logo({ className, href = "/" }: { className?: string; href?: string }) {
  return (
    <Link href={href} aria-label="Edity หน้าแรก" className={cn("inline-flex min-h-11 shrink-0 items-center", className)}>
      <Image src="/brand/edity-logo.png" alt="Edity" width={420} height={162} priority className="h-[30px] w-auto" />
    </Link>
  );
}
