"use client";

import { useRouter } from "next/navigation";
import { openEditorWith, useIntake } from "@/lib/studio/intake";
import { StyleDesk } from "@/components/studio/StyleDesk";

export function HomeDesk() {
  const router = useRouter();
  const park = useIntake((s) => s.park);
  return (
    <StyleDesk
      onSubmit={(i) => {
        park(i);
        router.push("/studio");
      }}
      onManual={(i) => openEditorWith(i, router)}
    />
  );
}
