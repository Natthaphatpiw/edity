// Copies the files the browser loads at run time for background removal out of node_modules into /public.
// Run before `next dev` and `next build` (see package.json), so the 14 MB engine is not kept in git.
import { copyFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const from = join(root, "node_modules", "@mediapipe", "tasks-vision", "wasm");
const to = join(root, "public", "vendor", "mediapipe", "wasm");
mkdirSync(to, { recursive: true });
for (const name of ["vision_wasm_internal.js", "vision_wasm_internal.wasm", "vision_wasm_module_internal.js", "vision_wasm_module_internal.wasm"]) {
  const src = join(from, name), dst = join(to, name);
  if (!existsSync(src)) throw new Error(`missing ${src}: run npm install`);
  if (!existsSync(dst) || statSync(dst).size !== statSync(src).size) copyFileSync(src, dst);
}
