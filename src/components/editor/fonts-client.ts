"use client";

import { VIDEO_FONTS } from "@/app/fonts";
import type { Project } from "@/lib/editor/types";

/** font key -> CSS family, for the compositor */
export const FONT_FAMILIES: Record<string, string> = Object.fromEntries(
  Object.entries(VIDEO_FONTS).map(([k, v]) => [k, v.family]),
);

let loaded: Promise<void> | null = null;
/** Canvas text needs the webfonts loaded explicitly (they are not in the DOM yet). */
export function ensureVideoFonts() {
  loaded ??= Promise.all(
    Object.values(FONT_FAMILIES).flatMap((family) =>
      ["400", "500", "600", "700", "800"].map((w) => document.fonts.load(`${w} 40px ${family}`, "กขคabcé").catch(() => [])),
    ),
  ).then(() => undefined);
  return loaded;
}

const textLoads = new Set<string>();
/**
 * Loads the font files the given texts need beyond Thai and basic Latin: accented and other Latin
 * letters (é, ç, ő, ł) live in separate files the browser only fetches when asked. Canvas text
 * never asks, so without this a French or Italian name would draw in the fallback face.
 */
export function ensureTextFonts(texts: { font: string; weight: number; italic?: boolean; text: string }[]) {
  const jobs: Promise<unknown>[] = [];
  for (const t of texts) {
    const family = FONT_FAMILIES[t.font];
    if (!family || !t.text) continue;
    const chars = [...new Set(t.text.normalize("NFC"))].filter((c) => c.codePointAt(0)! > 0xff && !/[\u0E00-\u0E7F]/.test(c)).join("");
    if (!chars) continue;
    const font = `${t.italic ? "italic " : ""}${t.weight} 40px ${family}`;
    const key = `${font}|${chars}`;
    if (textLoads.has(key)) continue;
    textLoads.add(key);
    jobs.push(document.fonts.load(font, chars).catch(() => []));
  }
  return Promise.all(jobs).then(() => undefined);
}

/** the text clips of a project, in the shape ensureTextFonts takes */
export const projectTexts = (p: Pick<Project, "clips">) =>
  p.clips.flatMap((c) => (c.type === "text" ? [{ font: c.style.font, weight: c.style.weight, italic: c.style.italic, text: c.text }] : []));
