"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { track } from "@/lib/site/track";

/** counts one page view per path the visitor opens (see lib/site/track.ts). Renders nothing */
export function PageViews() {
  const path = usePathname();
  useEffect(() => {
    if (path) track("view", path);
  }, [path]);
  return null;
}
