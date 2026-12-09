import {
  Noto_Sans_Thai,
  Kanit,
  Prompt,
  Mitr,
  Itim,
  Sriracha,
  Chakra_Petch,
  Pridi,
} from "next/font/google";
import { FONT_META, type VideoFontKey } from "@/lib/editor/font-meta";

// UI font + the Thai-capable fonts offered for on-video text.
// All are SIL Open Font License (free for commercial use).
export const notoSansThai = Noto_Sans_Thai({
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-noto-thai",
  display: "swap",
});
const kanit = Kanit({ subsets: ["thai", "latin"], weight: ["400", "600", "800"], display: "swap" });
const prompt = Prompt({ subsets: ["thai", "latin"], weight: ["400", "600", "800"], display: "swap" });
const mitr = Mitr({ subsets: ["thai", "latin"], weight: ["400", "600"], display: "swap" });
const itim = Itim({ subsets: ["thai", "latin"], weight: ["400"], display: "swap" });
const sriracha = Sriracha({ subsets: ["thai", "latin"], weight: ["400"], display: "swap" });
const chakraPetch = Chakra_Petch({ subsets: ["thai", "latin"], weight: ["400", "600", "700"], display: "swap" });
const pridi = Pridi({ subsets: ["thai", "latin"], weight: ["400", "600"], display: "swap" });

const FAMILY: Record<VideoFontKey, string> = {
  "noto-sans-thai": notoSansThai.style.fontFamily,
  kanit: kanit.style.fontFamily,
  prompt: prompt.style.fontFamily,
  mitr: mitr.style.fontFamily,
  itim: itim.style.fontFamily,
  sriracha: sriracha.style.fontFamily,
  "chakra-petch": chakraPetch.style.fontFamily,
  pridi: pridi.style.fontFamily,
};

/** Font keys the editor and the AI plan use, with their CSS families. */
export const VIDEO_FONTS = Object.fromEntries(
  (Object.keys(FONT_META) as VideoFontKey[]).map((k) => [k, { ...FONT_META[k], family: FAMILY[k] }]),
) as Record<VideoFontKey, { label: string; mood: string; family: string }>;

export type { VideoFontKey };
