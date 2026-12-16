// Fonts for the iPhone and Android apps, made from what `next build` fetched for the web. Run `npm run build` first.
// macOS only: the work is done in scripts/app-fonts/main.swift.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const FAMILIES = ["Noto Sans Thai", "Kanit", "Prompt", "Mitr", "Itim", "Sriracha", "Chakra Petch", "Pridi"];
const STYLE = { 400: "Regular", 500: "Medium", 600: "SemiBold", 700: "Bold", 800: "ExtraBold" };
const IOS = path.join(root, "../edity_ios/Edity/Resources/Fonts");
const ANDROID = path.join(root, "../edity_android/app/src/main/res/font");

const chunks = path.join(root, ".next/static/chunks");
const faces = {};
for (const f of fs.readdirSync(chunks).filter((f) => f.endsWith(".css"))) {
  const css = fs.readFileSync(path.join(chunks, f), "utf8");
  for (const [, face] of css.matchAll(/@font-face\s*\{([^}]*)\}/g)) {
    const get = (re) => face.match(re)?.[1];
    const family = get(/font-family:\s*"?([^;"]+)"?/);
    const src = get(/url\(([^)]+)\)/);
    const range = get(/unicode-range:([^;}]+)/i) ?? "";
    if (!FAMILIES.includes(family) || !src) continue;
    const part = /U\+E01/i.test(range) ? "thai" : /U\+(\?\?|0+-0*FF)/i.test(range) ? "latin" : null;
    if (part) (faces[`${family}|${get(/font-weight:\s*(\d+)/)}`] ??= {})[part] = path.join(chunks, src.replace(/"/g, ""));
  }
}

const jobs = Object.entries(faces)
  .map(([k, f]) => {
    const [family, w] = k.split("|");
    const style = STYLE[w];
    const file = `${family.replaceAll(" ", "")}-${style}`;
    return { family, style, weight: +w, ...f, out: [path.join(IOS, `${file}.ttf`), path.join(ANDROID, `${file.toLowerCase().replace("-", "_")}.ttf`)] };
  })
  .filter((j) => j.thai && j.latin);
if (!jobs.length) throw new Error("no fonts found: run `npm run build` first");

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "app-fonts-"));
fs.writeFileSync(path.join(tmp, "jobs.json"), JSON.stringify(jobs));
execFileSync("swiftc", ["-O", path.join(root, "scripts/app-fonts/main.swift"), "-o", path.join(tmp, "app-fonts")], { stdio: "inherit" });
execFileSync(path.join(tmp, "app-fonts"), [path.join(tmp, "jobs.json")], { stdio: "inherit" });
