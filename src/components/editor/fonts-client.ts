"use client";

import { VIDEO_FONTS } from "@/app/fonts";

/** font key -> CSS family, for the compositor */
export const FONT_FAMILIES: Record<string, string> = Object.fromEntries(
  Object.entries(VIDEO_FONTS).map(([k, v]) => [k, v.family]),
);

let loaded: Promise<void> | null = null;
/** Canvas text needs the webfonts loaded explicitly (they are not in the DOM yet). */
export function ensureVideoFonts() {
  loaded ??= Promise.all(
    Object.values(FONT_FAMILIES).flatMap((family) =>
      ["400", "600", "800"].map((w) => document.fonts.load(`${w} 40px ${family}`, "กขคabc").catch(() => [])),
    ),
  ).then(() => undefined);
  return loaded;
}
