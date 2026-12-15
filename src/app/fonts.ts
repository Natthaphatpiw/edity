import {
  IBM_Plex_Sans_Thai,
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

// UI font (Edity CI: IBM Plex Sans Thai), the hand face for sticky notes (Itim),
// and the Thai-capable fonts offered for on-video text. All SIL Open Font License.
export const plexThai = IBM_Plex_Sans_Thai({
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plex-thai",
  display: "swap",
});
export const notoSansThai = Noto_Sans_Thai({
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-noto-thai",
  display: "swap",
});
const kanit = Kanit({ subsets: ["thai", "latin"], weight: ["400", "500", "600", "700", "800"], display: "swap" });
const prompt = Prompt({ subsets: ["thai", "latin"], weight: ["400", "500", "600", "700", "800"], display: "swap" });
const mitr = Mitr({ subsets: ["thai", "latin"], weight: ["400", "600"], display: "swap" });
export const itim = Itim({ subsets: ["thai", "latin"], weight: ["400"], variable: "--font-itim", display: "swap" });
const sriracha = Sriracha({ subsets: ["thai", "latin"], weight: ["400"], display: "swap" });
const chakraPetch = Chakra_Petch({ subsets: ["thai", "latin"], weight: ["400", "600", "700"], display: "swap" });
const pridi = Pridi({ subsets: ["thai", "latin"], weight: ["400", "500", "600", "700"], display: "swap" });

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
