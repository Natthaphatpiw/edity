// Turns design/icons.mjs into code for each platform, so one drawing looks the same everywhere.
//   web      src/components/ui/duo-data.ts
//   iPhone   ../edity_ios/Edity/Design/DuoIconData.swift      (when the repo is next to this one)
//   Android  ../edity_android/app/src/main/java/com/edity/app/design/DuoIconData.kt
// Every shape becomes absolute M/L/C/Z commands, so the apps need no arc or relative-path support.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ICONS } from "../design/icons.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const K = 0.5522847498;
const n = (v) => String(Math.round(v * 100) / 100);

const ellipse = (cx, cy, rx, ry) => [
  ["M", cx + rx, cy],
  ["C", cx + rx, cy + ry * K, cx + rx * K, cy + ry, cx, cy + ry],
  ["C", cx - rx * K, cy + ry, cx - rx, cy + ry * K, cx - rx, cy],
  ["C", cx - rx, cy - ry * K, cx - rx * K, cy - ry, cx, cy - ry],
  ["C", cx + rx * K, cy - ry, cx + rx, cy - ry * K, cx + rx, cy],
  ["Z"],
];

function rect({ x, y, w, h, rx }) {
  const a = Math.min(rx, w / 2, h / 2);
  if (!a) return [["M", x, y], ["L", x + w, y], ["L", x + w, y + h], ["L", x, y + h], ["Z"]];
  const k = a * (1 - K);
  return [
    ["M", x + a, y],
    ["L", x + w - a, y],
    ["C", x + w - k, y, x + w, y + k, x + w, y + a],
    ["L", x + w, y + h - a],
    ["C", x + w, y + h - k, x + w - k, y + h, x + w - a, y + h],
    ["L", x + a, y + h],
    ["C", x + k, y + h, x, y + h - k, x, y + h - a],
    ["L", x, y + a],
    ["C", x, y + k, x + k, y, x + a, y],
    ["Z"],
  ];
}

/** SVG arc to cubic curves (spec appendix B.2.4 and B.2.5) */
function arc(x1, y1, rx, ry, large, sweep, x2, y2) {
  if (x1 === x2 && y1 === y2) return [];
  const dx = (x1 - x2) / 2;
  const dy = (y1 - y2) / 2;
  const lam = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
  if (lam > 1) {
    rx *= Math.sqrt(lam);
    ry *= Math.sqrt(lam);
  }
  const num = rx * rx * ry * ry - rx * rx * dy * dy - ry * ry * dx * dx;
  const co = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, num / (rx * rx * dy * dy + ry * ry * dx * dx)));
  const cxp = (co * rx * dy) / ry;
  const cyp = (-co * ry * dx) / rx;
  const cx = cxp + (x1 + x2) / 2;
  const cy = cyp + (y1 + y2) / 2;
  const a1 = Math.atan2((dy - cyp) / ry, (dx - cxp) / rx);
  let da = Math.atan2((-dy - cyp) / ry, (-dx - cxp) / rx) - a1;
  if (!sweep && da > 0) da -= 2 * Math.PI;
  if (sweep && da < 0) da += 2 * Math.PI;
  const parts = Math.ceil(Math.abs(da) / (Math.PI / 2) - 1e-9);
  const out = [];
  for (let i = 0; i < parts; i++) {
    const s = a1 + (da * i) / parts;
    const e = a1 + (da * (i + 1)) / parts;
    const t = (4 / 3) * Math.tan((e - s) / 4);
    out.push([
      "C",
      cx + rx * (Math.cos(s) - t * Math.sin(s)),
      cy + ry * (Math.sin(s) + t * Math.cos(s)),
      cx + rx * (Math.cos(e) + t * Math.sin(e)),
      cy + ry * (Math.sin(e) - t * Math.cos(e)),
      cx + rx * Math.cos(e),
      cy + ry * Math.sin(e),
    ]);
  }
  return out;
}

const COUNT = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, A: 7, Z: 0 };
function parse(d) {
  const tokens = d.match(/[a-zA-Z]|-?(?:\d*\.\d+|\d+\.?)/g);
  const out = [];
  let i = 0;
  let cmd = "";
  let x = 0;
  let y = 0;
  let sx = 0;
  let sy = 0;
  while (i < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[i])) cmd = tokens[i++];
    const C = cmd.toUpperCase();
    const rel = cmd !== C;
    if (!(C in COUNT)) throw new Error(`unsupported path command ${cmd} in ${d}`);
    if (C === "Z") {
      out.push(["Z"]);
      x = sx;
      y = sy;
      continue;
    }
    const a = tokens.slice(i, i + COUNT[C]).map(Number);
    if (a.length < COUNT[C] || a.some(Number.isNaN)) throw new Error(`bad numbers in ${d}`);
    i += COUNT[C];
    const ox = rel ? x : 0;
    const oy = rel ? y : 0;
    if (C === "M" || C === "L") {
      x = a[0] + ox;
      y = a[1] + oy;
      out.push([C, x, y]);
      if (C === "M") {
        sx = x;
        sy = y;
        cmd = rel ? "l" : "L";
      }
    } else if (C === "H") out.push(["L", (x = a[0] + ox), y]);
    else if (C === "V") out.push(["L", x, (y = a[0] + oy)]);
    else if (C === "C") {
      out.push(["C", a[0] + ox, a[1] + oy, a[2] + ox, a[3] + oy, a[4] + ox, a[5] + oy]);
      x = a[4] + ox;
      y = a[5] + oy;
    } else if (C === "S") {
      const last = out.at(-1);
      const [rx, ry] = last?.[0] === "C" ? [2 * x - last[3], 2 * y - last[4]] : [x, y];
      out.push(["C", rx, ry, a[0] + ox, a[1] + oy, a[2] + ox, a[3] + oy]);
      x = a[2] + ox;
      y = a[3] + oy;
    } else {
      const nx = a[5] + ox;
      const ny = a[6] + oy;
      out.push(...arc(x, y, a[0], a[1], a[3], a[4], nx, ny));
      x = nx;
      y = ny;
    }
  }
  return out;
}

/** flags in compact arcs ("0 0 1-2") already come apart because every number here is written with a separator */
const layers = Object.entries(ICONS).map(([name, shapes]) => [
  name,
  shapes.map((s) => {
    const seg = s.t === "rect" ? rect(s) : s.t === "circle" ? ellipse(s.cx, s.cy, s.r, s.r) : parse(s.d);
    return {
      d: seg.map(([c, ...v]) => c + v.map(n).join(" ")).join(""),
      fill: s.fill ?? null,
      stroke: s.stroke ?? null,
      width: s.sw ?? 0,
      dash: s.dash ?? null,
    };
  }),
]);

const write = (file, text) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  console.log(path.relative(ROOT, file), `${(text.length / 1024).toFixed(1)} KB`);
};
const NOTE = "Generated from design/icons.mjs in the web repo by scripts/build-icons.mjs. Do not edit by hand.";

write(
  path.join(ROOT, "src/components/ui/duo-data.ts"),
  `// ${NOTE}\n\nexport type DuoRole = "main" | "soft" | "cut";\n/** [path, fill, stroke, stroke width, dash] */\nexport type DuoLayer = readonly [d: string, fill: DuoRole | 0, stroke?: DuoRole | 0, width?: number, dash?: string];\n\nexport const DUO = {\n${layers
    .map(
      ([name, ls]) =>
        `  ${name}: [${ls
          .map((v) => {
            const a = [JSON.stringify(v.d), v.fill ? `"${v.fill}"` : "0"];
            if (v.stroke) a.push(`"${v.stroke}"`, n(v.width));
            if (v.dash) a.push(`"${v.dash.join(" ")}"`);
            return `[${a.join(", ")}]`;
          })
          .join(", ")}],`,
    )
    .join("\n")}\n} as const satisfies Record<string, readonly DuoLayer[]>;\n\nexport type DuoName = keyof typeof DUO;\n`,
);

const ios = path.join(ROOT, "../edity_ios");
if (fs.existsSync(ios))
  write(
    path.join(ios, "Edity/Design/DuoIconData.swift"),
    `// ${NOTE}\n\nimport CoreGraphics\n\nenum DuoRole { case main, soft, cut }\n\nstruct DuoLayer {\n    let d: String\n    var fill: DuoRole?\n    var stroke: DuoRole?\n    var width: CGFloat = 0\n    var dash: [CGFloat] = []\n}\n\nenum DuoIcon: String, CaseIterable {\n    case ${layers.map(([name]) => name).join(", ")}\n\n    var layers: [DuoLayer] {\n        switch self {\n${layers
      .map(
        ([name, ls]) =>
          `        case .${name}: return [\n${ls
            .map((v) => {
              const a = [`d: "${v.d}"`];
              if (v.fill) a.push(`fill: .${v.fill}`);
              if (v.stroke) a.push(`stroke: .${v.stroke}`, `width: ${n(v.width)}`);
              if (v.dash) a.push(`dash: [${v.dash.join(", ")}]`);
              return `            DuoLayer(${a.join(", ")}),`;
            })
            .join("\n")}\n        ]`,
      )
      .join("\n")}\n        }\n    }\n}\n`,
  );

const android = path.join(ROOT, "../edity_android");
if (fs.existsSync(android))
  write(
    path.join(android, "app/src/main/java/com/edity/app/design/DuoIconData.kt"),
    `// ${NOTE}\npackage com.edity.app.design\n\nenum class DuoRole { Main, Soft, Cut }\n\nclass DuoLayer(\n    val d: String,\n    val fill: DuoRole? = null,\n    val stroke: DuoRole? = null,\n    val width: Float = 0f,\n    val dash: FloatArray? = null,\n)\n\nenum class DuoIcon(val layers: List<DuoLayer>) {\n${layers
      .map(
        ([name, ls]) =>
          `    ${name[0].toUpperCase()}${name.slice(1)}(\n        listOf(\n${ls
            .map((v) => {
              const role = (x) => `DuoRole.${x[0].toUpperCase()}${x.slice(1)}`;
              const a = [`"${v.d}"`];
              if (v.fill) a.push(`fill = ${role(v.fill)}`);
              if (v.stroke) a.push(`stroke = ${role(v.stroke)}`, `width = ${n(v.width)}f`);
              if (v.dash) a.push(`dash = floatArrayOf(${v.dash.map((x) => `${x}f`).join(", ")})`);
              return `            DuoLayer(${a.join(", ")}),`;
            })
            .join("\n")}\n        ),\n    ),`,
      )
      .join("\n")}\n}\n`,
  );
