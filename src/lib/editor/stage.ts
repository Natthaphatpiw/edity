/**
 * The per-pixel stage: one WebGL pass that takes a clip's picture (a decoded frame or an image) and
 * hands back the same picture with the work a 2D canvas cannot do: sharpen, green screen, highlights
 * and shadows, per-colour shifts, a tone curve, grain and a mask.
 *
 * The compositor (render.ts) calls it for a clip only when that clip uses one of those; the result is
 * then drawn by the same 2D path as every other picture, so the preview and the exporter share it.
 * A clip that goes through the stage also gets its plain colour settings (brightness, contrast,
 * saturation, hue, warmth, tint, fade, vignette) here, with the same maths the 2D path uses, because
 * they have to happen before the mask and the green screen cut the picture out.
 *
 * Without WebGL, or after a lost context, `runStage` returns null and the clip is drawn as it was
 * before the stage existed.
 */
import type { ChromaKey, ClipMask, FilterSettings } from "./types";
import { HUE_RANGES } from "./types";
import { curveLut, isStraight } from "./curve";

type GL = WebGLRenderingContext | WebGL2RenderingContext;
type Canvasish = HTMLCanvasElement | OffscreenCanvas;

export interface StageJob {
  filter?: FilterSettings;
  chroma?: ChromaKey;
  mask?: ClipMask;
  /** timeline seconds: the grain changes with it */
  time: number;
}

export interface StageResult {
  /** the stage's own canvas; the picture sits in its top-left corner */
  canvas: Canvasish;
  w: number;
  h: number;
}

const MAX_SIDE = 2048;
const near0 = (v: number | undefined, eps = 0.005) => Math.abs(v ?? 0) < eps;

const hslActive = (f: FilterSettings | undefined) => !!f?.hsl && Object.values(f.hsl).some((b) => b && (!near0(b.hue) || !near0(b.sat) || !near0(b.lum)));

/** true when the colour settings ask for something only the stage can draw */
export function filterNeedsStage(f: FilterSettings | undefined): boolean {
  if (!f) return false;
  return !near0(f.highlights) || !near0(f.shadows) || !near0(f.sharpen) || !near0(f.grain) || !isStraight(f.curve) || hslActive(f);
}

export function needsStage(c: { filter?: FilterSettings; chroma?: ChromaKey; mask?: ClipMask }): boolean {
  return !!c.chroma || !!c.mask || filterNeedsStage(c.filter);
}

/** the colour settings with every stage-only one taken out (what a clip keeps when there is no WebGL) */
export function withoutStageFields(f: FilterSettings): FilterSettings {
  const next = { ...f };
  delete next.highlights;
  delete next.shadows;
  delete next.sharpen;
  delete next.grain;
  delete next.curve;
  delete next.hsl;
  return next;
}

/* ------------------------------ shaders ------------------------------ */

const VERT = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = vec2(a_pos.x * 0.5 + 0.5, 0.5 - a_pos.y * 0.5);
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 v_uv;
uniform sampler2D u_tex;
uniform sampler2D u_curve;
uniform vec4 u_crop;     // x, y, w, h of the picture inside the source, as shares of it
uniform vec2 u_px;       // one reference pixel, as a share of the source
uniform vec2 u_size;     // width and height of the result
uniform vec4 u_basic;    // brightness, contrast, saturation, hue turn (radians)
uniform vec4 u_tone;     // warmth, tint, fade grey, vignette
uniform vec4 u_detail;   // highlights, shadows, sharpen, grain
uniform float u_time;
uniform float u_useCurve;
uniform float u_useHsl;
uniform vec3 u_hsl[6];   // hue, saturation, lightness shift per colour family
uniform vec3 u_key;
uniform vec4 u_keyOpt;   // on, tolerance, softness, spill
uniform vec4 u_mask;     // centre x, y, width, height
uniform vec4 u_maskOpt;  // shape (0 none, 1 rectangle, 2 ellipse), feather, invert

const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
const vec3 CB = vec3(-0.168736, -0.331264, 0.5);
const vec3 CR = vec3(0.5, -0.418688, -0.081312);

// the canvas "soft-light" blend
vec3 softLight(vec3 b, vec3 s) {
  vec3 d = mix(sqrt(b), ((16.0 * b - 12.0) * b + 4.0) * b, step(b, vec3(0.25)));
  return mix(b + (2.0 * s - 1.0) * (d - b), b - (1.0 - 2.0 * s) * b * (1.0 - b), step(s, vec3(0.5)));
}

vec3 rgb2hsl(vec3 c) {
  float mx = max(c.r, max(c.g, c.b));
  float mn = min(c.r, min(c.g, c.b));
  float l = (mx + mn) * 0.5;
  float d = mx - mn;
  float h = 0.0;
  float s = 0.0;
  if (d > 0.00001) {
    s = d / (1.0 - abs(2.0 * l - 1.0) + 0.00001);
    if (mx == c.r) h = mod((c.g - c.b) / d, 6.0);
    else if (mx == c.g) h = (c.b - c.r) / d + 2.0;
    else h = (c.r - c.g) / d + 4.0;
    h /= 6.0;
  }
  return vec3(h, clamp(s, 0.0, 1.0), l);
}

vec3 hsl2rgb(vec3 hsl) {
  vec3 k = mod(vec3(0.0, 8.0, 4.0) + hsl.x * 12.0, 12.0);
  float a = hsl.y * min(hsl.z, 1.0 - hsl.z);
  return hsl.z - a * clamp(min(k - 3.0, 9.0 - k), -1.0, 1.0);
}

void main() {
  vec2 uv = u_crop.xy + v_uv * u_crop.zw;
  vec4 src = texture2D(u_tex, uv);
  vec3 c = src.rgb;
  float a = src.a;

  // sharpen: push each pixel away from the average of its four neighbours
  if (u_detail.z > 0.0) {
    vec3 n = texture2D(u_tex, uv + vec2(0.0, -u_px.y)).rgb + texture2D(u_tex, uv + vec2(0.0, u_px.y)).rgb
           + texture2D(u_tex, uv + vec2(-u_px.x, 0.0)).rgb + texture2D(u_tex, uv + vec2(u_px.x, 0.0)).rgb;
    c = clamp(c + (4.0 * c - n) * u_detail.z, 0.0, 1.0);
  }

  // green screen: distance from the key colour in chroma only, so shadows on the backdrop still go
  if (u_keyOpt.x > 0.5) {
    float d = distance(vec2(dot(c, CB), dot(c, CR)), vec2(dot(u_key, CB), dot(u_key, CR)));
    float keep = smoothstep(u_keyOpt.y, u_keyOpt.y + u_keyOpt.z, d);
    float nearKey = 1.0 - smoothstep(u_keyOpt.y, u_keyOpt.y + u_keyOpt.z + 0.2, d);
    c = mix(c, vec3(dot(c, LUMA)), nearKey * u_keyOpt.w);
    a *= keep;
  }

  // the plain colour settings, in the order and with the maths of the canvas filters
  c = clamp(c * u_basic.x, 0.0, 1.0);
  c = clamp((c - 0.5) * u_basic.y + 0.5, 0.0, 1.0);
  c = clamp(mix(vec3(dot(c, vec3(0.213, 0.715, 0.072))), c, u_basic.z), 0.0, 1.0);
  if (u_basic.w != 0.0) {
    float cs = cos(u_basic.w);
    float sn = sin(u_basic.w);
    c = clamp(vec3(
      dot(c, vec3(0.213 + cs * 0.787 - sn * 0.213, 0.715 - cs * 0.715 - sn * 0.715, 0.072 - cs * 0.072 + sn * 0.928)),
      dot(c, vec3(0.213 - cs * 0.213 + sn * 0.143, 0.715 + cs * 0.285 + sn * 0.140, 0.072 - cs * 0.072 - sn * 0.283)),
      dot(c, vec3(0.213 - cs * 0.213 - sn * 0.787, 0.715 - cs * 0.715 + sn * 0.715, 0.072 + cs * 0.928 + sn * 0.072))), 0.0, 1.0);
  }
  if (u_tone.x != 0.0) {
    vec3 col = u_tone.x > 0.0 ? vec3(1.0, 0.541, 0.165) : vec3(0.165, 0.482, 1.0);
    c = mix(c, softLight(c, col), min(0.9, abs(u_tone.x) * 0.9));
  }
  if (u_tone.y != 0.0) {
    vec3 col = u_tone.y > 0.0 ? vec3(1.0, 0.310, 0.847) : vec3(0.247, 0.839, 0.420);
    c = mix(c, softLight(c, col), min(0.8, abs(u_tone.y) * 0.8));
  }

  // highlights and shadows: each weighted by how bright the pixel already is
  if (u_detail.x != 0.0 || u_detail.y != 0.0) {
    float l = dot(c, LUMA);
    c = clamp(c + u_detail.y * 0.3 * (1.0 - l) * (1.0 - l) + u_detail.x * 0.3 * l * l, 0.0, 1.0);
  }

  // one colour family at a time; greys are left alone
  if (u_useHsl > 0.5) {
    vec3 hsl = rgb2hsl(c);
    vec3 adj = vec3(0.0);
    for (int i = 0; i < 6; i++) {
      float dh = abs(hsl.x - float(i) / 6.0);
      dh = min(dh, 1.0 - dh);
      adj += u_hsl[i] * max(0.0, 1.0 - dh * 6.0);
    }
    float amt = smoothstep(0.04, 0.2, hsl.y);
    hsl.x = fract(hsl.x + adj.x * amt / 12.0);
    hsl.y = clamp(hsl.y * (1.0 + adj.y * amt), 0.0, 1.0);
    hsl.z = clamp(hsl.z + adj.z * amt * 0.3 * (1.0 - abs(2.0 * hsl.z - 1.0) * 0.5), 0.0, 1.0);
    c = hsl2rgb(hsl);
  }

  if (u_useCurve > 0.5) {
    c = vec3(
      texture2D(u_curve, vec2((c.r * 255.0 + 0.5) / 256.0, 0.5)).r,
      texture2D(u_curve, vec2((c.g * 255.0 + 0.5) / 256.0, 0.5)).r,
      texture2D(u_curve, vec2((c.b * 255.0 + 0.5) / 256.0, 0.5)).r);
  }

  if (u_tone.z > 0.0) c = 1.0 - (1.0 - c) * (1.0 - u_tone.z);
  if (u_tone.w > 0.0) {
    float r0 = min(u_size.x, u_size.y) * 0.25;
    float r1 = max(u_size.x, u_size.y) * 0.75;
    c *= 1.0 - clamp((length((v_uv - 0.5) * u_size) - r0) / (r1 - r0), 0.0, 1.0) * min(0.9, u_tone.w);
  }

  // grain on a grid tied to the picture, not to the pixels, so a small preview and a large export match
  if (u_detail.w > 0.0) {
    vec2 cell = floor(v_uv * u_size / max(1.0, min(u_size.x, u_size.y) / 540.0));
    float n = fract(sin(dot(cell + u_time, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
    c = clamp(c + n * u_detail.w * 0.28, 0.0, 1.0);
  }

  if (u_maskOpt.x > 0.5) {
    vec2 q = (v_uv - u_mask.xy) / max(u_mask.zw * 0.5, vec2(0.0005));
    float d = u_maskOpt.x > 1.5 ? length(q) : max(abs(q.x), abs(q.y));
    float m = 1.0 - smoothstep(1.0 - max(0.002, u_maskOpt.y), 1.0, d);
    a *= u_maskOpt.z > 0.5 ? 1.0 - m : m;
  }

  gl_FragColor = vec4(c * a, a);
}`;

/* ------------------------------ the context ------------------------------ */

const UNIFORMS = ["u_tex", "u_curve", "u_crop", "u_px", "u_size", "u_basic", "u_tone", "u_detail", "u_time", "u_useCurve", "u_useHsl", "u_hsl[0]", "u_key", "u_keyOpt", "u_mask", "u_maskOpt"] as const;
type UniformName = (typeof UNIFORMS)[number];

interface State {
  canvas: Canvasish;
  gl: GL;
  loc: Record<UniformName, WebGLUniformLocation | null>;
  /** re-filled for every moving source (video frames, decoder canvases) */
  dynamic: WebGLTexture;
  /** pictures that never change keep their texture */
  still: Map<object, WebGLTexture>;
  curve: WebGLTexture;
  curveKey: string;
}

let state: State | null | undefined;
let lost = false;
let off = false;
const refused = new WeakSet<object>();
const watchers = new Set<() => void>();
const tell = () => watchers.forEach((fn) => fn());

function compile(gl: GL, type: number, source: string) {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, source);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    console.warn("[stage] shader did not compile:", gl.getShaderInfoLog(sh));
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

function texture(gl: GL) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return tex;
}

function build(canvas: Canvasish): State | null {
  const attrs: WebGLContextAttributes = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true };
  let gl: GL | null = null;
  for (const kind of ["webgl2", "webgl", "experimental-webgl"]) {
    try {
      gl = (canvas as HTMLCanvasElement).getContext(kind, attrs) as GL | null;
    } catch {
      gl = null;
    }
    if (gl) break;
  }
  if (!gl) return null;
  const vs = compile(gl, gl.VERTEX_SHADER, VERT);
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
  const program = gl.createProgram();
  if (!vs || !fs || !program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.bindAttribLocation(program, 0, "a_pos");
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn("[stage] program did not link:", gl.getProgramInfoLog(program));
    return null;
  }
  gl.useProgram(program);
  // one triangle that covers the whole view
  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.disable(gl.BLEND);
  gl.disable(gl.DEPTH_TEST);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
  const loc = Object.fromEntries(UNIFORMS.map((n) => [n, gl!.getUniformLocation(program, n)])) as State["loc"];
  const dynamic = texture(gl);
  const curve = texture(gl);
  if (!dynamic || !curve) return null;
  gl.uniform1i(loc.u_tex, 0);
  gl.uniform1i(loc.u_curve, 1);
  return { canvas, gl, loc, dynamic, still: new Map(), curve, curveKey: "" };
}

/** `localStorage["edity:stage"] = "off"` draws every clip the plain way (for support, and to check the fallback) */
const switchedOff = () => {
  try {
    return typeof localStorage !== "undefined" && localStorage.getItem("edity:stage") === "off";
  } catch {
    return false;
  }
};

function ready(): State | null {
  if (off || lost) return null;
  if (state === undefined && switchedOff()) off = true;
  if (off) return null;
  if (state !== undefined) return state;
  state = null;
  let canvas: Canvasish | null = null;
  if (typeof document !== "undefined") canvas = Object.assign(document.createElement("canvas"), { width: 256, height: 256 });
  else if (typeof OffscreenCanvas !== "undefined") canvas = new OffscreenCanvas(256, 256);
  if (!canvas) return null;
  state = build(canvas);
  if (state) {
    const target = canvas as unknown as EventTarget;
    target.addEventListener("webglcontextlost", (e) => {
      // keep the canvas: the browser may hand the context back
      e.preventDefault();
      lost = true;
      tell();
    });
    target.addEventListener("webglcontextrestored", () => {
      state = build(canvas!);
      lost = false;
      tell();
    });
  }
  return state;
}

/** whether this browser can run the stage right now */
export function stageSupported(): boolean {
  return !!ready();
}

/** runs `fn` when support changes (a lost or restored context, or the switch below) */
export function watchStage(fn: () => void): () => void {
  watchers.add(fn);
  return () => watchers.delete(fn);
}

/** turns the stage off or back on by hand (for checking the fallback) */
export function setStageOff(v: boolean) {
  off = v;
  tell();
}

/* ------------------------------ one pass ------------------------------ */

const isStill = (src: object) => (typeof HTMLImageElement !== "undefined" && src instanceof HTMLImageElement) || (typeof ImageBitmap !== "undefined" && src instanceof ImageBitmap);

function upload(st: State, src: CanvasImageSource): boolean {
  const { gl } = st;
  const key = src as unknown as object;
  if (refused.has(key)) return false;
  gl.activeTexture(gl.TEXTURE0);
  const fill = () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src as TexImageSource);
  try {
    if (isStill(key)) {
      const known = st.still.get(key);
      if (known) {
        gl.bindTexture(gl.TEXTURE_2D, known);
        return true;
      }
      const tex = texture(gl);
      if (!tex) return false;
      fill();
      st.still.set(key, tex);
      if (st.still.size > 16) {
        const [oldest, oldTex] = st.still.entries().next().value as [object, WebGLTexture];
        gl.deleteTexture(oldTex);
        st.still.delete(oldest);
      }
      return true;
    }
    gl.bindTexture(gl.TEXTURE_2D, st.dynamic);
    fill();
    return true;
  } catch {
    // a picture from another site that did not allow reading: the 2D path can still show it
    refused.add(key);
    return false;
  }
}

const hex = (color: string): [number, number, number] => {
  const m = /^#?([0-9a-f]{6})$/i.exec(color.trim());
  const n = m ? parseInt(m[1], 16) : 0x00ff00;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

/**
 * Draws the part `crop` (in source pixels) of `src` through the stage at `outW` x `outH`.
 * The result stays valid until the next call, so draw it (or copy it) straight away.
 */
export function runStage(
  src: CanvasImageSource,
  srcW: number,
  srcH: number,
  crop: { sx: number; sy: number; sw: number; sh: number },
  outW: number,
  outH: number,
  job: StageJob,
): StageResult | null {
  const st = ready();
  if (!st || srcW <= 0 || srcH <= 0) return null;
  const { gl, canvas, loc } = st;
  const W = Math.max(2, Math.min(MAX_SIDE, Math.round(outW)));
  const H = Math.max(2, Math.min(MAX_SIDE, Math.round(outH)));
  // the canvas only ever grows: a clip that changes size every frame must not reallocate it every frame
  if (canvas.width < W) canvas.width = W;
  if (canvas.height < H) canvas.height = H;
  if (!upload(st, src)) return null;

  const f = job.filter;
  gl.viewport(0, canvas.height - H, W, H);
  gl.enable(gl.SCISSOR_TEST);
  gl.scissor(0, canvas.height - H, W, H);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);

  gl.uniform4f(loc.u_crop, crop.sx / srcW, crop.sy / srcH, crop.sw / srcW, crop.sh / srcH);
  // one pixel of a 1080-wide picture, the same distance both ways
  gl.uniform2f(loc.u_px, crop.sw / srcW / 1080, ((crop.sh / srcH) * (W / H)) / 1080);
  gl.uniform2f(loc.u_size, W, H);
  gl.uniform4f(loc.u_basic, f?.brightness ?? 1, f?.contrast ?? 1, f?.saturation ?? 1, ((f?.hue ?? 0) * Math.PI) / 180);
  // the same thresholds and rounding as the 2D overlays these replace
  const temp = f && Math.abs(f.temperature) > 0.01 ? f.temperature : 0;
  const tint = f && Math.abs(f.tint ?? 0) > 0.01 ? (f.tint ?? 0) : 0;
  const fade = f && (f.fade ?? 0) > 0.01 ? Math.round(Math.min(1, f.fade ?? 0) * 0.34 * 255) / 255 : 0;
  const vignette = f && f.vignette > 0.01 ? f.vignette : 0;
  gl.uniform4f(loc.u_tone, temp, tint, fade, vignette);
  gl.uniform4f(loc.u_detail, f?.highlights ?? 0, f?.shadows ?? 0, (f?.sharpen ?? 0) * 1.5, f?.grain ?? 0);
  gl.uniform1f(loc.u_time, (Math.floor(job.time * 24) % 97) * 1.37);

  const curved = !!f && !isStraight(f.curve);
  gl.uniform1f(loc.u_useCurve, curved ? 1 : 0);
  if (curved) {
    const key = JSON.stringify(f!.curve);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, st.curve);
    if (key !== st.curveKey) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, 256, 1, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, curveLut(f!.curve));
      st.curveKey = key;
    }
    gl.activeTexture(gl.TEXTURE0);
  }

  const hsl = hslActive(f);
  gl.uniform1f(loc.u_useHsl, hsl ? 1 : 0);
  if (hsl) {
    const v = new Float32Array(18);
    HUE_RANGES.forEach((name, i) => {
      const b = f!.hsl?.[name];
      v[i * 3] = b?.hue ?? 0;
      v[i * 3 + 1] = b?.sat ?? 0;
      v[i * 3 + 2] = b?.lum ?? 0;
    });
    gl.uniform3fv(loc["u_hsl[0]"], v);
  }

  const k = job.chroma;
  if (k) {
    const [r, g, b] = hex(k.color);
    gl.uniform3f(loc.u_key, r, g, b);
    // chroma distances run from 0 to about 0.7
    gl.uniform4f(loc.u_keyOpt, 1, 0.02 + Math.max(0, Math.min(1, k.tolerance)) * 0.5, 0.005 + Math.max(0, Math.min(1, k.softness)) * 0.3, Math.max(0, Math.min(1, k.spill)));
  } else gl.uniform4f(loc.u_keyOpt, 0, 0, 0, 0);

  const m = job.mask;
  if (m) {
    gl.uniform4f(loc.u_mask, m.x, m.y, Math.max(0.001, m.w), Math.max(0.001, m.h));
    gl.uniform4f(loc.u_maskOpt, m.shape === "ellipse" ? 2 : 1, Math.max(0, Math.min(1, m.feather)), m.invert ? 1 : 0, 0);
  } else gl.uniform4f(loc.u_maskOpt, 0, 0, 0, 0);

  gl.drawArrays(gl.TRIANGLES, 0, 3);
  return { canvas, w: W, h: H };
}
