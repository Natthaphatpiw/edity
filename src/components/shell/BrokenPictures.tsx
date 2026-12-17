"use client";

import { useEffect } from "react";

const bare = (e: EventTarget | null): e is HTMLImageElement => e instanceof HTMLImageElement && e.getAttribute("alt") === "";

/**
 * A cover that cannot be fetched (a link from TikTok runs out after a while) leaves the plain tile it lay on,
 * not the browser's torn picture. Pictures that say something in their alt text are left alone: the words show instead.
 */
export function BrokenPictures() {
  useEffect(() => {
    const lost = (e: Event) => { if (bare(e.target)) e.target.style.visibility = "hidden"; };
    const back = (e: Event) => { if (bare(e.target)) e.target.style.visibility = ""; };
    document.addEventListener("error", lost, true);
    document.addEventListener("load", back, true);
    // what failed before this script ran
    document.querySelectorAll<HTMLImageElement>('img[alt=""]').forEach((i) => { if (i.currentSrc && i.complete && i.naturalWidth === 0) i.style.visibility = "hidden"; });
    return () => { document.removeEventListener("error", lost, true); document.removeEventListener("load", back, true); };
  }, []);
  return null;
}
