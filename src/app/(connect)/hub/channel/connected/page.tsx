import type { Metadata } from "next";
import { Suspense } from "react";
import { Connected } from "@/components/hub/channel/Connected";
import { SiteFrame } from "@/components/shell/SiteFrame";

/**
 * Where TikTok sends people back after "allow" or "cancel". It stands outside the Creator Hub's layout:
 * somebody who came from the phone app is not signed in to this browser and must still be passed on.
 */
export const metadata: Metadata = { title: "เชื่อม TikTok", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function ConnectedPage() {
  return (
    <SiteFrame>
      <div className="wrap grid min-h-[60vh] place-items-center py-10">
        <Suspense>
          <Connected />
        </Suspense>
      </div>
    </SiteFrame>
  );
}
