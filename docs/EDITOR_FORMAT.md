# Edity editor format

The contract between the web editor, the AI that edits for the user, and the two native editors (iPhone: SwiftUI with AVFoundation and Core Image or Metal; Android: Kotlin Compose with Media3 and Canvas or OpenGL). A project written by any of them has to open, play and export the same in the others.

Read from the code on 2026-12-15, branch `feat/redesign-float`. When this file and the code disagree, the code wins; fix this file.

| What | Source of truth |
|---|---|
| Data model | `src/lib/editor/types.ts` |
| Defaults, presets, Thai labels | `src/lib/editor/presets.ts`, `src/lib/editor/font-meta.ts` |
| Timeline rules | `src/lib/editor/ops.ts`, `src/components/editor/actions.ts`, `src/components/editor/Timeline.tsx` |
| Picture | `src/lib/editor/render.ts` (compositor), `src/lib/editor/stage.ts` (per-pixel shader), `src/lib/editor/curve.ts`, `src/lib/editor/keyframes.ts` |
| Sound | `src/lib/editor/export.ts` (`mixAudio`), `src/lib/editor/playback.ts` (preview) |
| Export | `src/lib/editor/export.ts`, `src/components/editor/ExportDialog.tsx` |
| Storage and hand-off | `src/lib/editor/persist.ts`, `src/lib/editor/media.ts`, `src/lib/clips/library.ts`, `src/components/deals/project-handoff.ts` |
| What the AI writes | `src/lib/ai/compiler.ts` |

**How to read the marks**

- **[unverified]**: stated from general knowledge of a browser, a codec library or a phone platform, or worked out on paper. Not confirmed by running it. Check before relying on it.
- **[native]**: advice for the apps. It is not behaviour of the web code.
- Everything else was read from the code. The numbers in Appendix A came from running the web functions.

**Contents**: [1 Data model](#1-project-data-model) · [2 Picture](#2-rendering-the-picture) · [3 Text](#3-text) · [4 Sound](#4-sound) · [5 Tools](#5-every-tool-the-web-editor-has) · [6 Export](#6-export) · [7 Storage and hand-off](#7-storage-and-hand-off) · [8 Differences and bugs](#8-differences-between-preview-and-export-and-bugs) · [A Test values](#appendix-a-test-values) · [B What the AI writes](#appendix-b-what-the-ai-writes)

---

## 1. Project data model

### 1.1 Conventions

| Thing | Rule |
|---|---|
| Time | Seconds, floating point, everywhere. Nothing is stored in frames. A clip covers `start <= t < start + duration`. |
| Position | `x`, `y` are the **centre** of the element as a share of the output frame, 0..1, y down. Values outside 0..1 are allowed (off screen). |
| Pixel sizes | Text size, stroke, padding, blur, sticker size are px on a frame whose **shorter side** is 1080. Multiply by `k = min(W, H) / 1080`. (The comment in `types.ts` says "1080px-wide"; the code uses the shorter side, so on 16:9 it is the height.) |
| Angles | Degrees, clockwise on screen. |
| Colours | CSS strings: `#rrggbb`, `#rgb`, `#rrggbbaa`, `rgba(r,g,b,a)`. The native parser must accept all of them. The green-screen colour is read as `#rrggbb` only. |
| Ids | `<prefix>_<8 hex>`: `prj_`, `trk_`, `clp_`, `ast_`, `mrk_`. Library sounds are `lib_<library id>`. Ids are opaque strings; two fixed ones exist (`trk_main`, `trk_audio`, with project `prj_initial`) for a project never replaced since first load. |
| Optional fields | Absent means "not used". The web usually removes a field instead of writing a neutral value, but both forms occur; treat them the same. |
| Unknown fields | [native] Keep them when you write the project back. New fields are added without a version number: there is **no version field** in the project JSON. |

### 1.2 Project

```ts
interface Project {
  id: string;
  name: string;
  aspectRatio: "9:16" | "3:4" | "1:1" | "4:5" | "16:9";
  fps: number;
  background: string;      // "blur" or a CSS colour
  tracks: Track[];         // index 0 is the TOP row, drawn last
  clips: Clip[];           // one flat list; clips point at tracks by id
  assets: MediaAsset[];
  markers?: Marker[];
  templateId?: string;     // template this project was started from
}
```

| Field | Default (`createProject`) | Notes |
|---|---|---|
| `name` | `โปรเจกต์ใหม่` | Used in the export file name. Empty is shown as "ยังไม่ตั้งชื่อ". |
| `aspectRatio` | `9:16` | Changing it changes only this field. No clip is moved. |
| `fps` | `30` | Nothing in the interface changes it. Used for frame stepping, the freeze frame, and renders that do not pick their own rate. The export dialog uses its own choice. |
| `background` | `#000000` | Interface offers `blur` (เบลอจากคลิป), `#000000` (ดำ), `#ffffff` (ขาว), any colour (สีอื่น). |
| `tracks` | one `video` named `วิดีโอหลัก`, then one `audio` named `เสียง` | |

Frame sizes (`ASPECT_SIZES`):

| `aspectRatio` | W × H | Label |
|---|---|---|
| `9:16` | 1080 × 1920 | 9:16 TikTok / Reels / Shorts |
| `3:4` | 1080 × 1440 | 3:4 Lemon8 |
| `1:1` | 1080 × 1080 | 1:1 โพสต์สี่เหลี่ยม |
| `4:5` | 1080 × 1350 | 4:5 IG Feed |
| `16:9` | 1920 × 1080 | 16:9 YouTube |

Project length is the largest `start + duration` of any clip, sound included. There is no stored length.

### 1.3 Track

```ts
interface Track { id: string; kind: "video" | "overlay" | "text" | "audio" | "effect"; name: string; muted: boolean; hidden: boolean; locked: boolean }
```

| Flag | Effect |
|---|---|
| `muted` | Its clips make no sound (preview and export), and its video clips stop counting as speech for ducking. |
| `hidden` | Its clips are not drawn. **They are still heard.** |
| `locked` | The tools refuse to change its clips. It does not affect drawing or sound. |

The **main track** is the first track whose `kind` is `video`. There is exactly one; every function assumes it exists.

| Track kind | Clip types it may hold | Row height on the web |
|---|---|---|
| `video` | video, image | 57 px |
| `overlay` | video, image | 41 px |
| `text` | text, sticker | 41 px |
| `audio` | audio | 41 px |
| `effect` | effect | 41 px |

### 1.4 Asset

```ts
interface MediaAsset {
  id: string;
  kind: "video" | "audio" | "image";
  name: string;
  url: string;             // see section 7.3: for uploads this is only valid in the browser session that wrote it
  duration: number;        // seconds; 0 for images
  width?: number; height?: number;   // px as displayed (rotation applied)
  hasAudio?: boolean;      // undefined counts as "may have sound" in the export mix
  source: "upload" | "library" | "placeholder";
  slot?: { index: number; label: string; hint: string };   // placeholder only
  libraryId?: string;      // library only
  thumbnail?: string;      // JPEG data URL, long side 160 px, quality 0.7; placeholders: the whole picture
  gemini?: { uri: string; mimeType: string; name: string; uploadedAt: number };  // ms; an AI upload that expires, never rely on it
  credit?: ImageCredit;
  picture?: PictureInfo;   // what the AI read from a user picture
  overlay?: OverlayClipInfo; // what the AI read from a second video
  userPrompt?: string;     // "where should this go" note, up to 300 characters
  madeFrom?: { assetId: string; how: "reverse" | "voice"; from?: number; to?: number; voice?: "high" | "low" | "robot" | "phone" | "echo" };  // 1.15
}
interface ImageCredit { source: "openverse" | "wikimedia" | "gemini" | "openai"; title: string; creator: string; license: string; licenseUrl?: string; pageUrl?: string; query?: string; look?: string }
interface PictureInfo { description: string; shows: string; text: string; kind: string; orientation: "portrait" | "landscape" | "square"; readsSmall: boolean; focusX: number; focusY: number; /* 0..100 */ userPrompt?: string }
interface OverlayClipInfo { description: string; shows: string; bestStart: number; bestEnd: number; orientation: "portrait" | "landscape" | "square"; suggestedPlacement: "pip" | "cutaway" | "split"; suggestedMoment: string; userPrompt?: string }
```

`picture`, `overlay`, `gemini` and `userPrompt` matter only to the AI. Carry them, do not draw from them. `credit` is drawn nowhere in the video; the editor lists the credits for the user to paste under the post (section "เครดิตภาพจากคลัง" in the ภาพ AI tab).

### 1.5 Fields every clip has

```ts
interface ClipBase {
  id: string;
  trackId: string;
  type: "video" | "image" | "audio" | "text" | "sticker" | "effect";
  start: number;           // s on the timeline, >= 0
  duration: number;        // s on the timeline, after speed. Tools keep it >= 0.1 (a new video clip >= 0.05)
  name?: string;
  aiNote?: string;         // present = placed by the AI. The next AI run deletes every clip that has it
  keys?: ClipKeys;
}
```

`aiNote` is more than a comment: when the AI rebuilds a cut it removes the whole main track and every clip with an `aiNote`, and keeps the rest. [native] Never copy it onto clips the user makes.

### 1.6 Transform

| Field | Unit | Default | Slider range | Drag range in the player |
|---|---|---|---|---|
| `x` | share of W | 0.5 | -0.20..1.20, step 0.005 | free; sticks to 0.5 within 0.012 |
| `y` | share of H | 0.5 | -0.20..1.20, step 0.005 | free; sticks to 0.5 within 0.012 |
| `scale` | 1 = the fitted size (media), 1 = the style size (text, sticker) | 1 | 0.1..4, step 0.01 | 0.1..6 |
| `rotation` | degrees | 0 | -180..180, step 1 | no handle |
| `opacity` | 0..1 | 1 | 0..1, step 0.01 | |

### 1.7 Video, image and audio clips

| Field | On | Unit | Default | Range |
|---|---|---|---|---|
| `assetId` | video, image, audio | | required | |
| `trimStart` | video, audio | s in the **source** | 0 | 0..asset duration |
| `speed` | video, audio | × | 1 | 0.25..4 (slider step 0.05; chips 0.5, 0.75, 1, 1.25, 1.5, 2, 3) |
| `volume` | video, audio | linear gain | 1 (music 0.25, effects see 4.6) | 0..2 |
| `muted` | video, audio | | false | |
| `fadeIn`, `fadeOut` | video, audio | s, **sound only** | 0 (music 0.5 and 1) | 0..5, step 0.1 |
| `role` | audio | `music` \| `sfx` \| `voice` | by how it was added | Only labels and icons use it |
| `duck` | audio | | music true | Lower under speech |
| `loop` | audio | | music true | Repeat the file when the clip is longer |
| `speedCurve` | video, audio | `{ preset?, points: [x, speed][] }` | absent | 1.15. `speed` is then the clip's average |
| `motionBlur` | video, image | 0..1 | absent = 0 | 1.15 |
| `stabilize` | video | `{ level, rate, from, path, zoom }` | absent | 1.15. Measured on the device, never typed |
| `cutout` | video, image | | absent = false | 1.15. People only |
| `beats` | audio | s in the **source**, ascending | absent | 1.15 |
| `todo` | video, audio | `{ reverse?, stabilize?, voice?, beats? }` | absent | 1.15. Work the AI left for the device |
| `transform` | video, image | | 1.6 | |
| `fit` | video, image | `cover` \| `contain` | `cover`; a picture added as a layer gets `contain` | |
| `filter` | video, image | FilterSettings | neutral | 1.8 |
| `transition` | video, image | `{type, duration}` | absent | duration 0.1..2, step 0.05 |
| `animationIn`, `animationOut` | video, image, text, sticker | `{type, duration}` | absent | duration >= 0.05, step 0.05 |
| `motion` | video, image, text, sticker | `{type, amount, speed}` | absent | amount 0.05..1, speed 0.05..3 |
| `zoom` | video, image | ZoomKey[] | absent | scale 1..4, x and y 0..1, t 0..duration |
| `flipH`, `flipV` | video, image | | absent | |
| `crop` | video, image | share of the source cut from each side | absent | each side 0..0.9, the pair at most 0.9, step 0.005; removed when the four add to less than 0.002 |
| `blend` | video, image | | absent = `normal` | 2.9 |
| `frame` | video, image **not on the main track** | | absent = `none` | 2.8. On the main track it is ignored |
| `chroma` | video, image | ChromaKey | absent | 1.8 |
| `mask` | video, image | ClipMask | absent | 1.8 |

Source time at timeline time `t`: `trimStart + (t - start) * speed`.

### 1.8 Filter, curve, colour families, green screen, mask

| `filter` field | Meaning | Neutral | Slider | Needs the shader |
|---|---|---|---|---|
| `preset` | id from 2.7, `none`, or `custom` after any hand change | `none` | | no; it is only a label, the numbers do the work |
| `brightness` | multiplier | 1 | 0.5..1.6 | no |
| `contrast` | slope about mid grey | 1 | 0.5..1.6 | no |
| `saturation` | 0 = grey | 1 | 0..2 | no |
| `temperature` | cool to warm | 0 | -1..1 | no |
| `blur` | px at 1080 | 0 | 0..20, step 0.5 | no |
| `vignette` | | 0 | 0..1 | no |
| `hue` | degrees | absent | -180..180 | no |
| `tint` | green to magenta | absent | -1..1 | no |
| `fade` | lifts blacks | absent | 0..1 | no |
| `highlights` | | absent | -1..1 | yes |
| `shadows` | | absent | -1..1 | yes |
| `sharpen` | | absent | 0..1 | yes |
| `grain` | | absent | 0..1 | yes |
| `curve` | `{x, y}[]`, x ascending, 0..1 | absent = straight | 2 to 8 points | yes |
| `hsl` | per family `{hue, sat, lum}`, each -1..1 | absent | red, yellow, green, cyan, blue, magenta | yes |

`preset` to `blur` and `vignette` (the first seven) are always present; the others are optional.

```ts
interface ChromaKey { color: string /* #rrggbb */; tolerance: number; softness: number; spill: number }  // all 0..1
// switched on: { color: "#00b140", tolerance: 0.35, softness: 0.2, spill: 0.5 }
interface ClipMask { shape: "rect" | "ellipse"; x: number; y: number; w: number; h: number; feather: number; invert?: boolean }
// shares of the picture AFTER crop. Switched on: { shape, x: 0.5, y: 0.5, w: 0.7, h: 0.7, feather: 0.1 }; w and h 0.02..1.5
```

### 1.9 Text, sticker, effect

```ts
interface TextClip extends ClipBase {
  type: "text"; text: string;                       // "\n" splits paragraphs
  role: "title" | "caption" | "cta" | "price" | "label";
  style: TextStyle; transform: Transform;
  highlights?: string[];                             // substrings drawn in style.highlightColor
  animationIn?: ClipAnimation; animationOut?: ClipAnimation; motion?: LoopMotion;
}
interface TextStyle {
  font: string;            // key from 3.2
  size: number;            // px at 1080; slider 20..200
  weight: number;          // 400..800
  color: string; strokeColor: string;
  strokeWidth: number;     // px at 1080 OUTSIDE the letter; slider 0..20, step 0.5
  background: string | null;
  backgroundPadding: number; backgroundRadius: number;   // px at 1080
  shadow: boolean;
  align: "left" | "center" | "right";
  lineHeight: number;      // × font size
  maxWidth: number;        // share of W; slider 0.30..1
  highlightColor: string; italic: boolean;
  letterSpacing: number;   // px at 1080
  secondLineScale?: number; thirdLineScale?: number;     // used only when 0 < v < 1
  underline?: boolean; arc?: number;                     // arc in degrees; slider -60..60, under 3 = straight
}
interface StickerClip extends ClipBase { type: "sticker"; emoji: string; size: number /* px at 1080; slider 40..600 */; transform: Transform; animationIn?; animationOut?; motion? }
interface EffectClip  extends ClipBase { type: "effect"; effect: "flash" | "shake" | "zoom-pulse" | "vignette" | "blur" | "black-white" | "glow"; intensity: number /* 0..1 */ }
```

The text style is stored **whole** on each clip. The preset id is not stored, so a later change to a preset does not touch saved projects.

### 1.10 Keyframes, zoom keys, markers

```ts
type ClipKeys = Partial<Record<"x" | "y" | "scale" | "rotation" | "opacity" | "volume", PropKey[]>>;
interface PropKey { t: number; v: number; ease?: KeyEase; curve?: [number, number, number, number] }  // t = s from the clip's start; absent ease = linear; curve only with ease "custom" (2.4)
interface ZoomKey { t: number; scale: number; x: number; y: number }                    // always eased in-out, see 2.5
interface Marker  { id: string; t: number; label?: string }                             // label up to 40 characters
```

`volume` keys exist on video and audio clips; the other five on anything with a transform. Key lists are stored sorted by `t`; the reader relies on that. Keys may sit **before 0 or after `duration`** after a trim or a split and still shape the part that is left. Do not clean them away.

Stored value limits when a key is written: x and y -2..3, scale 0.01..10, rotation -3600..3600, opacity 0..1, volume 0..2.

### 1.11 A complete example

Eleven seconds, 9:16. It passes the TypeScript type check against `Project`, every clip points at a real track and asset, the main track is packed, and no row overlaps itself.

```json
{
  "id": "prj_3f9a1c2e",
  "name": "รีวิวคุชชั่น ตัวใหม่",
  "aspectRatio": "9:16",
  "fps": 30,
  "background": "blur",
  "tracks": [
    { "id": "trk_0e11a001", "kind": "effect", "name": "เอฟเฟกต์", "muted": false, "hidden": false, "locked": false },
    { "id": "trk_0e11a002", "kind": "text", "name": "ข้อความ 2", "muted": false, "hidden": false, "locked": false },
    { "id": "trk_0e11a003", "kind": "text", "name": "ข้อความ", "muted": false, "hidden": false, "locked": false },
    { "id": "trk_0e11a004", "kind": "overlay", "name": "ซ้อนภาพ 2", "muted": false, "hidden": false, "locked": false },
    { "id": "trk_0e11a005", "kind": "overlay", "name": "ซ้อนภาพ", "muted": false, "hidden": false, "locked": false },
    { "id": "trk_0e11a006", "kind": "video", "name": "วิดีโอหลัก", "muted": false, "hidden": false, "locked": false },
    { "id": "trk_0e11a007", "kind": "audio", "name": "เสียง", "muted": false, "hidden": false, "locked": false },
    { "id": "trk_0e11a008", "kind": "audio", "name": "เสียง 2", "muted": false, "hidden": false, "locked": false }
  ],
  "assets": [
    {
      "id": "ast_5d1f0a3c",
      "kind": "video",
      "name": "IMG_4021.MOV",
      "url": "blob:https://www.edityaicreate.com/6c1d2f0e-0b1a-4b58-9f4f-1f6b5b7f5a01",
      "duration": 24.466667,
      "width": 1080,
      "height": 1920,
      "hasAudio": true,
      "source": "upload",
      "thumbnail": "data:image/jpeg;base64,/9j/4AAQSkZJRg=="
    },
    {
      "id": "ast_7be2c911",
      "kind": "video",
      "name": "พูดหน้าฉากเขียว.mp4",
      "url": "blob:https://www.edityaicreate.com/0c9e8f52-4c2e-44c5-8a3c-5a0b4c9d7e02",
      "duration": 8.2,
      "width": 1920,
      "height": 1080,
      "hasAudio": false,
      "source": "upload",
      "userPrompt": "วางมุมล่างขวาตอนพูดเรื่องราคา",
      "overlay": {
        "description": "คนพูดหน้าฉากเขียว",
        "shows": "ผู้หญิงพูดกับกล้องหน้าผ้าเขียว เห็นครึ่งตัว",
        "bestStart": 1,
        "bestEnd": 6,
        "orientation": "landscape",
        "suggestedPlacement": "pip",
        "suggestedMoment": "ตอนบอกราคา",
        "userPrompt": "วางมุมล่างขวาตอนพูดเรื่องราคา"
      }
    },
    {
      "id": "ast_c04a9d52",
      "kind": "image",
      "name": "คุชชั่นเปิดฝา",
      "url": "blob:https://www.edityaicreate.com/91b7f1c4-7c2a-4d0a-9c53-8d1e2f3a4b03",
      "duration": 0,
      "width": 1024,
      "height": 1024,
      "source": "upload",
      "credit": {
        "source": "gemini",
        "title": "คุชชั่นเปิดฝา",
        "creator": "Gemini",
        "license": "AI-generated",
        "query": "open cushion compact",
        "look": "photo-cutout"
      }
    },
    {
      "id": "ast_e8f0b6a7",
      "kind": "image",
      "name": "ผิวก่อนใช้.jpg",
      "url": "blob:https://www.edityaicreate.com/d2a1c0b9-5e6f-4a7b-8c9d-0e1f2a3b4c04",
      "duration": 0,
      "width": 3024,
      "height": 4032,
      "source": "upload"
    },
    {
      "id": "lib_upbeat-pop",
      "kind": "audio",
      "name": "อัปบีต ป๊อปสดใส",
      "url": "/library/music/upbeat-pop.wav",
      "duration": 16,
      "hasAudio": true,
      "source": "library",
      "libraryId": "upbeat-pop"
    },
    {
      "id": "lib_pop-clean",
      "kind": "audio",
      "name": "ป๊อปใสสั้น (Clean Pop)",
      "url": "/library/sfx/pop-clean.wav",
      "duration": 0.19,
      "hasAudio": true,
      "source": "library",
      "libraryId": "pop-clean"
    }
  ],
  "clips": [
    {
      "id": "clp_a0000001",
      "trackId": "trk_0e11a006",
      "type": "video",
      "name": "IMG_4021.MOV",
      "assetId": "ast_5d1f0a3c",
      "start": 0,
      "duration": 3.4,
      "trimStart": 1.2,
      "speed": 1,
      "volume": 1,
      "muted": false,
      "fadeIn": 0,
      "fadeOut": 0,
      "transform": { "x": 0.5, "y": 0.5, "scale": 1, "rotation": 0, "opacity": 1 },
      "fit": "cover",
      "filter": { "preset": "bright", "brightness": 1.1, "contrast": 1.02, "saturation": 1.08, "temperature": 0.05, "blur": 0, "vignette": 0 },
      "zoom": [
        { "t": 0, "scale": 1, "x": 0.5, "y": 0.5 },
        { "t": 0.22, "scale": 1.16, "x": 0.5, "y": 0.45 }
      ],
      "aiNote": "ฮุกเปิดคลิป"
    },
    {
      "id": "clp_a0000002",
      "trackId": "trk_0e11a006",
      "type": "video",
      "name": "IMG_4021.MOV",
      "assetId": "ast_5d1f0a3c",
      "start": 3.4,
      "duration": 4,
      "trimStart": 6,
      "speed": 1.25,
      "volume": 1,
      "muted": false,
      "fadeIn": 0,
      "fadeOut": 0,
      "transform": { "x": 0.5, "y": 0.5, "scale": 1, "rotation": 0, "opacity": 1 },
      "fit": "cover",
      "filter": { "preset": "bright", "brightness": 1.1, "contrast": 1.02, "saturation": 1.08, "temperature": 0.05, "blur": 0, "vignette": 0 },
      "transition": { "type": "whip", "duration": 0.35 }
    },
    {
      "id": "clp_a0000003",
      "trackId": "trk_0e11a006",
      "type": "video",
      "name": "IMG_4021.MOV",
      "assetId": "ast_5d1f0a3c",
      "start": 7.4,
      "duration": 3.6,
      "trimStart": 14.5,
      "speed": 1,
      "volume": 1.2,
      "muted": false,
      "fadeIn": 0,
      "fadeOut": 0.3,
      "transform": { "x": 0.5, "y": 0.5, "scale": 1, "rotation": 0, "opacity": 1 },
      "fit": "cover",
      "filter": {
        "preset": "custom",
        "brightness": 1.04,
        "contrast": 1.05,
        "saturation": 1.1,
        "temperature": 0.2,
        "blur": 0,
        "vignette": 0.15,
        "tint": 0.1,
        "fade": 0.08,
        "highlights": -0.2,
        "shadows": 0.25,
        "sharpen": 0.2,
        "grain": 0.1,
        "curve": [
          { "x": 0, "y": 0 },
          { "x": 0.25, "y": 0.18 },
          { "x": 0.75, "y": 0.82 },
          { "x": 1, "y": 1 }
        ],
        "hsl": { "red": { "hue": 0, "sat": 0.2, "lum": 0.05 } }
      }
    },
    {
      "id": "clp_a0000004",
      "trackId": "trk_0e11a005",
      "type": "image",
      "name": "คุชชั่นเปิดฝา",
      "assetId": "ast_c04a9d52",
      "start": 3.9,
      "duration": 3,
      "transform": { "x": 0.72, "y": 0.56, "scale": 0.38, "rotation": -4, "opacity": 1 },
      "fit": "contain",
      "filter": { "preset": "none", "brightness": 1, "contrast": 1, "saturation": 1, "temperature": 0, "blur": 0, "vignette": 0 },
      "frame": "outline",
      "motion": { "type": "float", "amount": 0.22, "speed": 0.55 },
      "animationIn": { "type": "pop", "duration": 0.35 },
      "animationOut": { "type": "fade", "duration": 0.2 }
    },
    {
      "id": "clp_a0000005",
      "trackId": "trk_0e11a004",
      "type": "image",
      "name": "ผิวก่อนใช้.jpg",
      "assetId": "ast_e8f0b6a7",
      "start": 4.2,
      "duration": 2.4,
      "transform": { "x": 0.28, "y": 0.4, "scale": 0.5, "rotation": 0, "opacity": 1 },
      "fit": "contain",
      "filter": { "preset": "none", "brightness": 1, "contrast": 1, "saturation": 1, "temperature": 0, "blur": 0, "vignette": 0 },
      "crop": { "left": 0.1, "top": 0.05, "right": 0.1, "bottom": 0.15 },
      "flipH": true,
      "mask": { "shape": "ellipse", "x": 0.5, "y": 0.5, "w": 0.8, "h": 0.6, "feather": 0.1 },
      "animationIn": { "type": "fade", "duration": 0.32 }
    },
    {
      "id": "clp_a0000006",
      "trackId": "trk_0e11a005",
      "type": "video",
      "name": "พูดหน้าฉากเขียว.mp4",
      "assetId": "ast_7be2c911",
      "start": 7.6,
      "duration": 3,
      "trimStart": 1,
      "speed": 1,
      "volume": 1,
      "muted": true,
      "fadeIn": 0,
      "fadeOut": 0,
      "transform": { "x": 0.7, "y": 0.6, "scale": 0.6, "rotation": 0, "opacity": 1 },
      "fit": "contain",
      "filter": { "preset": "none", "brightness": 1, "contrast": 1, "saturation": 1, "temperature": 0, "blur": 0, "vignette": 0 },
      "blend": "normal",
      "chroma": { "color": "#00b140", "tolerance": 0.35, "softness": 0.2, "spill": 0.5 },
      "keys": {
        "x": [
          { "t": 0, "v": 1.2, "ease": "out" },
          { "t": 0.5, "v": 0.7 }
        ],
        "opacity": [
          { "t": 2.6, "v": 1 },
          { "t": 3, "v": 0 }
        ]
      }
    },
    {
      "id": "clp_a0000007",
      "trackId": "trk_0e11a002",
      "type": "text",
      "name": "คุชชั่นตัวนี้ ติดทนจริง?",
      "text": "คุชชั่นตัวนี้ ติดทนจริง?",
      "role": "title",
      "start": 0,
      "duration": 2.8,
      "style": {
        "font": "kanit",
        "size": 72,
        "weight": 700,
        "color": "#ffffff",
        "strokeColor": "rgba(0,0,0,0.85)",
        "strokeWidth": 5,
        "background": null,
        "backgroundPadding": 14,
        "backgroundRadius": 16,
        "shadow": true,
        "align": "center",
        "lineHeight": 1.16,
        "maxWidth": 0.74,
        "highlightColor": "#ffe34d",
        "italic": false,
        "letterSpacing": 0
      },
      "transform": { "x": 0.5, "y": 0.2, "scale": 1, "rotation": 0, "opacity": 1 },
      "highlights": ["ติดทน"],
      "animationIn": { "type": "fade", "duration": 0.2 }
    },
    {
      "id": "clp_a0000008",
      "trackId": "trk_0e11a003",
      "type": "text",
      "name": "วันนี้จะมาลองให้ดูกัน",
      "text": "วันนี้จะมาลองให้ดูกัน",
      "role": "caption",
      "start": 0.4,
      "duration": 2.6,
      "style": {
        "font": "prompt",
        "size": 46,
        "weight": 500,
        "color": "#ffffff",
        "strokeColor": "rgba(0,0,0,0.72)",
        "strokeWidth": 3,
        "background": null,
        "backgroundPadding": 14,
        "backgroundRadius": 16,
        "shadow": true,
        "align": "center",
        "lineHeight": 1.24,
        "maxWidth": 0.72,
        "highlightColor": "#ffe34d",
        "italic": false,
        "letterSpacing": 0
      },
      "transform": { "x": 0.5, "y": 0.64, "scale": 1, "rotation": 0, "opacity": 1 },
      "animationIn": { "type": "none", "duration": 0.2 }
    },
    {
      "id": "clp_a0000009",
      "trackId": "trk_0e11a003",
      "type": "text",
      "name": "01 ชื่อแบรนด์\n*คุชชั่น*\n",
      "text": "01 ชื่อแบรนด์\n*คุชชั่น*\nชื่อรุ่น #เบอร์สี",
      "role": "label",
      "start": 3.6,
      "duration": 3.4,
      "style": {
        "font": "prompt",
        "size": 56,
        "weight": 700,
        "color": "#ffd9e6",
        "strokeColor": "rgba(0,0,0,0.7)",
        "strokeWidth": 3,
        "background": null,
        "backgroundPadding": 14,
        "backgroundRadius": 16,
        "shadow": true,
        "align": "center",
        "lineHeight": 1.18,
        "maxWidth": 0.74,
        "highlightColor": "#ffe34d",
        "italic": false,
        "letterSpacing": 0,
        "secondLineScale": 0.66,
        "thirdLineScale": 0.5
      },
      "transform": { "x": 0.5, "y": 0.2, "scale": 1, "rotation": 0, "opacity": 1 },
      "highlights": ["01", "*คุชชั่น*"],
      "animationIn": { "type": "fade", "duration": 0.22 },
      "animationOut": { "type": "fade", "duration": 0.14 }
    },
    {
      "id": "clp_a0000010",
      "trackId": "trk_0e11a003",
      "type": "text",
      "name": "290.-",
      "text": "290.-",
      "role": "price",
      "start": 7.8,
      "duration": 2.6,
      "style": {
        "font": "kanit",
        "size": 62,
        "weight": 700,
        "color": "#ffffff",
        "strokeColor": "rgba(0,0,0,0.78)",
        "strokeWidth": 0,
        "background": "#e63956",
        "backgroundPadding": 16,
        "backgroundRadius": 16,
        "shadow": true,
        "align": "center",
        "lineHeight": 1.24,
        "maxWidth": 0.84,
        "highlightColor": "#ffe34d",
        "italic": false,
        "letterSpacing": 0
      },
      "transform": { "x": 0.34, "y": 0.62, "scale": 1, "rotation": -5, "opacity": 1 },
      "animationIn": { "type": "stamp", "duration": 0.32 },
      "motion": { "type": "pulse", "amount": 0.3, "speed": 1.1 }
    },
    {
      "id": "clp_a0000011",
      "trackId": "trk_0e11a002",
      "type": "sticker",
      "emoji": "🛒",
      "start": 8.2,
      "duration": 2,
      "size": 160,
      "transform": { "x": 0.34, "y": 0.52, "scale": 1, "rotation": 0, "opacity": 1 },
      "animationIn": { "type": "pop", "duration": 0.3 }
    },
    {
      "id": "clp_a0000012",
      "trackId": "trk_0e11a001",
      "type": "effect",
      "effect": "flash",
      "intensity": 0.8,
      "start": 7.4,
      "duration": 0.4
    },
    {
      "id": "clp_a0000013",
      "trackId": "trk_0e11a007",
      "type": "audio",
      "name": "อัปบีต ป๊อปสดใส",
      "assetId": "lib_upbeat-pop",
      "role": "music",
      "start": 0,
      "duration": 11,
      "trimStart": 0,
      "speed": 1,
      "volume": 0.25,
      "muted": false,
      "fadeIn": 0.5,
      "fadeOut": 1,
      "loop": true,
      "duck": true
    },
    {
      "id": "clp_a0000014",
      "trackId": "trk_0e11a008",
      "type": "audio",
      "name": "ป๊อปใสสั้น (Clean Pop)",
      "assetId": "lib_pop-clean",
      "role": "sfx",
      "start": 3.9,
      "duration": 0.19,
      "trimStart": 0,
      "speed": 1,
      "volume": 0.5,
      "muted": false,
      "fadeIn": 0,
      "fadeOut": 0
    }
  ],
  "markers": [{ "id": "mrk_77aa0001", "t": 7.4, "label": "เริ่มพูดราคา" }]
}

```

### 1.12 Rows and z-order

1. `tracks[0]` is the top row and is drawn last. Draw rows from the last index to the first.
2. Inside one row, clips are drawn in the order they appear in `clips` (the sort is stable). Rows do not normally overlap themselves, so this rarely shows.
3. The usual order from the top: effect rows, text rows, overlay rows, main video, audio rows. An effect row sits above the text, so **effects change the text too**.
4. A clip whose `trackId` matches no track is treated as if it sat in row 0.

Where a new row goes (`insertTrack`):

| Kind | Position | Name |
|---|---|---|
| `effect` | index 0 | `เอฟเฟกต์` |
| `text` | above every row that is not an effect row | `ข้อความ` |
| `overlay` | directly above the main track | `ซ้อนภาพ` |
| `audio` | at the bottom | `เสียง` |

The second row of a kind is named with a number: `ซ้อนภาพ 2`, `ข้อความ 2`. (`วิดีโอ` is the name an extra video row would get; nothing creates one.)

Which row a new clip lands on (`findTrackFor`): the row asked for, if it is free for that whole time (its kind and its lock are **not** checked); else an unlocked row of the right kind that is free, searched from the bottom up for text, overlay and effect and from the top down for audio; else a new row. "Free" uses a tolerance of 0.0001 s, so clips may touch.

A video clip added without a row goes to the main row. An image added without a row goes to an overlay row. Text and stickers share the text rows.

Empty rows stay until the user removes them (ลบแถวว่าง). Only the AI (a new cut, and each set of chat changes) calls `pruneTracks`, which drops every empty row except the main one and one audio row.

### 1.13 Timeline rules

Two switches, both on at start, neither stored in the project: **magnet** (แทร็กหลักชิดกันเอง) and **snapping** (ดูดเข้าหาขอบคลิป). Undo keeps 120 steps; one drag is one step; undo clears the selection.

**Packing the main row** (`compactMain`): sort the main row by `start`, then lay the clips end to end from 0. With the magnet on it runs after every split-side delete, delete, cut, paste, duplicate, trim, move, speed change and length change that touches the main row. **Clips on other rows never move with it**: text and music keep their times when the main row closes up.

| Operation | Rule |
|---|---|
| Trim end | `duration = max(0.1, min(t - start, (asset.duration - trimStart) / speed))`. No upper limit for images, text, stickers, effects, looped sound, or an asset of unknown length. |
| Trim start | New start is at most `end - 0.1` and at least 0. For video and audio `trimStart += moved * speed`; if that would go below 0 the start stops where the file begins. Property keys shift by `-moved` (all kept). Zoom keys on **video** shift by `-moved` and those before 0 are dropped; zoom keys on **images are not shifted** (a bug, section 8). |
| After a main-row trim, magnet on | The row is packed, so a start trim pulls everything after it left and the clip returns to its old start. |
| After a main-row trim, magnet off | Gaps stay. If the clip now overlaps a neighbour, the later clips are pushed right by exactly the overlap. |
| Split (`splitClip`) | Refused within 0.03 s of either edge. Left keeps the id. Right gets a new id and `trimStart += leftDuration * speed`. `transition` and `animationIn` stay on the left, `animationOut` goes to the right. `fadeOut` of the left and `fadeIn` of the right become 0. Zoom keys are divided at the cut (a key exactly on it goes to both), the right ones shifted. Property keys are copied **whole** to both halves, the right ones shifted by `-leftDuration`. |
| Split at the playhead | Cuts the selected clips under the playhead. If none of the selection is under it, cuts everything under it on unlocked rows. |
| ตัดทิ้งด้านซ้าย / ขวา | Same choice of clips, but with nothing selected only the main-row clip. Trims that side to the playhead, then packs (magnet on). After a left cut on the main row the playhead moves to the clip's new start. |
| Delete | Skips locked rows. Packs the main row only when a main-row clip was deleted and the magnet is on. |
| Duplicate | The copy starts at the end of the original. On the main row the later clips are pushed right; elsewhere it uses the same row if free, else another. Several selected clips are duplicated from the last to the first. |
| Copy, paste | The earliest copied clip lands at the playhead and the rest keep their spacing. A main-row clip is inserted into the main row: if the playhead is inside a clip it goes **after** that clip, and later clips are pushed. Clips whose asset is gone are skipped. |
| Drop or move on the main row, magnet on | The clip is placed where it was dropped, then the row is packed. The new order is decided by `start`. |
| Move on another row | If it lands on top of another clip it moves to another free row of that kind, or a new one. |
| Move between rows | Allowed only while one clip is dragged, only to an unlocked row that takes its type. Several selected clips keep their rows. |
| Speed | `duration = duration * oldSpeed / newSpeed` (the same footage is used). Property keys and zoom keys are multiplied by `oldSpeed / newSpeed`, so they stay on the same picture. Transition, animation and fade lengths do not change. Then packs or pushes. |
| Typing a length (ยาว) | Minimum 0.1. **Not** limited by the file's length. |
| หยุดภาพ (freeze) | Reads the exact source frame at the playhead as a JPEG (quality 0.95) asset named `ภาพนิ่ง <file name>.jpg`, splits the clip there, pushes what follows on that row by 3 s and puts a 3 s image clip in between. Keeps position (as it is at that moment), fit, filter, green screen, mask, flips, crop and blend. Does not keep zoom, frame, motion or animations. |
| Marker | Ignored within 0.02 s of another. Kept sorted. |

**Snapping.** Points: 0, every marker, the start and end of every clip not being dragged, and the playhead. Reach: 8 px on screen, so `8 / pxPerSec` seconds. When moving, the start edge is tried first; the end edge only if the start did not snap. Keyframe diamonds snap only to the playhead, within 6 px. A drag starts after 2 px.

**Zoom of the timeline.** 8..400 px per second, start 60. Buttons ×1.4, keys ×1.25, wheel with Ctrl or Cmd ×1.15. พอดีจอ fits the whole length. [native] Pinch should keep the same 8..400 limits.

**Playhead.** Held in 0..project length. Frame step: `round(t * fps ± 1) / fps` with `project.fps`. Play from within 0.05 s of the end restarts at 0. Next and previous cut look at 0, the end, every clip edge and every marker, skipping points within 0.01 s.

### 1.14 Defaults when something is added

| Added | Where and how |
|---|---|
| Imported file | Appended to the main row when the main row is empty (not sound); otherwise it goes only to the shelf. |
| Video from the shelf | Appended to the end of the main row, `fit: cover`, whole file. |
| Picture from the shelf | 3 s. If the main row has a clip at the playhead: on an overlay row, `fit: contain`, `scale: 0.6`. Otherwise appended to the main row, `fit: cover`. |
| Sound file | At the playhead on an audio row, volume 1. |
| Music from the library | `start: 0`, `volume: 0.25`, `loop: true`, `duck: true`, `fadeIn: 0.5`, `fadeOut: 1`, `duration` = project length (its own length on an empty timeline). |
| Sound effect | At the playhead, volume `recommendedVolume`, or 0.55 when the sound has none (the online ones). |
| Text | 3 s at the playhead, x 0.5; y by role: caption 0.64, cta 0.8, price 0.62, others 0.2. `animationIn` fade 0.2 (caption: `none`). Text is `พิมพ์ซับตรงนี้` for captions, else the preset's label. `name` = the first 24 UTF-16 units of the text. |
| Sticker | 2 s, size 160, x 0.75, y 0.35, `animationIn` pop 0.3. |
| Effect | intensity 0.8; length flash 0.4, zoom-pulse 0.6, others 1.5. |
| Transition from the shelf, or dropped on a cut | `{type, duration}` on the incoming clip of the picked cut; with no cut picked, the cut nearest the playhead on the main row, else the selected picture clips, else the picture clip under the playhead. `duration` keeps what the clip had, else 0.5, never above `min(2, clip.duration)`. "ใช้กับทุกรอยต่อ" writes the same transition on every cut of the project. ตัดตรง stores `{type: "none", …}`. Delete with a cut picked does the same as ตัดตรง. |
| Detach sound (แยกเสียงออกเป็นคลิป) | For each selected video clip that sounds: a new audio clip (`role: "voice"`) on a sound row with the same `assetId`, `start`, `duration`, `trimStart`, `speed`, `volume`, `fadeIn`, `fadeOut` and volume keys; the video clip gets `muted: true`. **An audio clip may therefore point at a video asset**: read the sound of whatever file the asset is. It still counts as speech for ducking (4.3). |
| Replace media (แทนที่ด้วยไฟล์อื่น) | The clip keeps its id and everything on it; `assetId` and `name` change. The new file must be of the same kind. Video and sound keep `trimStart` when the new file has that stretch, else it moves back to fit; `duration` only ever gets shorter (never below 0.1), and the main row closes up when the magnet is on. A looping sound clip restarts at `trimStart: 0`. |
| One-press techniques (เทคนิคสำเร็จรูป) | Plain keys, nothing new in the file. `punch-in`: scale ×1.15, 1.25 or 1.35 over 0.25, 0.35 or 0.5 s from the playhead with ease `out`, x and y moving toward the chosen point (kept so a cover clip still fills the frame). `punch-out`: back to the clip's own transform fields with ease `out`. `slow-zoom`: scale ×1.06, 1.12 or 1.2 from the first to the last moment of the clip, `linear`. `reframe`: scale ×1.2, 1.35 or 1.5 and the chosen point brought to the centre, ease `in-out`, 0.2 s longer. `pop-in`: scale 0.01 to the clip's scale over the first 0.25 to 0.5 s with `back-out`. With the sound switch on, a library sound (`zoom-whoosh`, `swoosh-smooth`, `swoosh-fast`, `pop-clean`) is added 0.04 s before the move as an `sfx` clip. |
| Filter from the shelf | Replaces the whole `filter` of the selected media clips. **With nothing selected it changes every media clip in the project.** |
| Picture from ภาพ AI | 3 s at the playhead, x 0.72, y 0.56, `fit: contain`, in pop 0.35, out fade 0.2, frame and width by look (below). `scale = width / max(0.05, containWidth)` where `containWidth` is the share of the frame's width the picture fills at scale 1. |

| Look | Frame | Float | Width |
|---|---|---|---|
| `photo-cutout` | outline | amount 0.22, speed 0.55 | 0.38 |
| `cartoon` | outline | same | 0.36 |
| `3d` | none | same | 0.36 |
| `flat-icon` | none | same | 0.28 |
| `realistic` | polaroid | no | 0.46 |
| `painting` | torn | no | 0.46 |

### 1.15 Speed curve, steadying, cut-out, motion blur, beats (added 2026-12-19)

All optional. A project without them draws exactly as before. Code: `src/lib/editor/speed.ts`, `stabilize.ts`, `stabilize-run.ts`, `cutout.ts`, `beats.ts`, `bake.ts`, and `drawMoving` in `render.ts`.

**Speed curve.** `points` are `[x, speed]` pairs, x from 0 to 1 along the clip **on the timeline**, speed 0.1..10, straight lines between them; a missing end point repeats the nearest one. Only the shape matters: the clip's `speed` stays its **average**, so `duration × speed` is still the length of file the clip plays, and everything that reads `speed` and `duration` (trims, the AI's time mapping, an app that ignores the curve) stays right.

```
area(x)      = area under the points from 0 to x (trapezoids)
share(x)     = area(x) / area(1)                      // how much of the stretch of file has played
sourceTime   = trimStart + speed × duration × share((t − start) / duration)
speedNow     = speed × height(x) / area(1)            // what the sound's playback rate is set to
```

Past either end the clip goes on at that end's speed (a clip going out in a transition keeps moving). Cutting a curved clip (`pieceOf`) gives each piece the part of the curve it covers, stretched back over 0..1, with `speed = file seconds in the piece / piece length`, so the picture does not jump at the cut. Putting a curve on (`setSpeedCurve`) with a ready-made shape sets `speed` to that shape's own average and `duration` to `file length / speed`, and rescales the clip's keys and zoom keys by the change in length. Ready-made shapes (`SPEED_PRESETS`): `montage`, `hero`, `bullet`, `jump`, `flash-in`, `flash-out`. Sound follows the same curve (pitch rises and falls with it, as with plain speed).

**Motion blur.** `motionBlur × 0.07 s` is the shutter. When the clip's own pose (x, y, scale, zoom keys, rotation, way in or out) differs between the two ends of the shutter by more than 0.75 px, the clip is drawn at 6 moments spread evenly over the shutter, each at 1/6 strength, added together. The footage itself is read once at `t`: only the movement the editor gives the clip is blurred, not movement inside the footage. A clip that is not moving is drawn once.

**Steadying.** `path` holds one `[x, y]` pair per sample, `rate` samples a second starting at source second `from`; each is how far the window on the file sits off centre, as a share of the picture's width and height. The sample used is the one **at or before** the moment, with no blending between samples (when the file's frames are evenly spaced there is one sample per frame):

```
i  = clamp(floor((sourceTime − from) × rate + 0.05), 0, n − 1)
window width  = crop width / zoom      (same for height)
window left   = crop left + (crop width − window width) / 2 + path[2i] × crop width, kept inside the crop
```

`zoom` is `1 + 2 × largest offset + 0.004`. Measuring (`measureShake`): frames are shrunk to grey (short side 96 px, long side at most 192), the shift between neighbours is the offset with the lowest mean absolute difference inside ±12 % of the short side, refined to a part of a pixel; a pair whose best match is still poor is a cut to another shot and adds no movement. The camera's path is the running total; the steady path is that total smoothed with a Gaussian of 0.2, 0.45 or 0.9 s (level 1, 2, 3); the offset is the difference, limited to 3, 5 or 8 % of the picture. Sideways and up-down only: no rotation, no rolling-shutter repair. A clip whose largest offset is under 0.2 % gets no `stabilize` at all.

**Cut-out.** `cutout: true` keeps the people in the picture and makes the rest see-through, before crop, filter and everything else. The web uses MediaPipe's selfie segmenter (`public/vendor/mediapipe/selfie_segmenter.tflite`, one mask: how sure it is that a pixel is a person) on each frame. A frame with no person in it comes out empty. [native] Use the platform's own person segmentation (Vision on iPhone, ML Kit selfie segmentation on Android) and compare edges against a web export; the masks will not match pixel for pixel.

**Parallax** is not a field. It is a second clip: a copy of the clip with `cutout: true` on a new overlay row, muted, same times, with `keys.scale` going 1 → 1+a, while the clip itself gets `keys.scale` 1+a → 1+0.35a (a = 0.06, 0.10, 0.15 for light, medium, strong) and loses its own `cutout`.

**Reverse and voice** change no clip field. Each writes a **new file** and points the clip at it: the new asset carries `madeFrom` (`how: "reverse"` with the stretch `from`..`to` of the first file that was turned round; `how: "voice"` with the voice). Pressing reverse again points the clip back at `madeFrom.assetId` with `trimStart = to − (trimStart + duration × speed)`. A voice on a video clip first detaches its sound to a sound row (the video clip becomes `muted`), then changes that sound clip. Files of 30 s or less are reversed whole; longer ones only the stretch the clip shows, up to 2 minutes.

**Beats.** `beats` are the moments of the beat in the file. On the timeline a beat sits at `start + (beat − trimStart) / speed` when that falls inside the clip. They are drawn as dots on the clip, and clip edges and the playhead snap to them. Nothing in the picture or the sound depends on them.

**To-do.** `todo` is set only by the AI (Appendix B): work that needs the footage itself, which the planner cannot do. The web editor does each wish once the clip is on the timeline, in the order reverse, stabilize, voice, beats, and removes the wish **before** starting it, so a failure is not tried again. [native] An app that cannot do one of them should leave `todo` where it is: the web will finish it the next time the project is opened there.

[native] The app builds of 2026-12-19 do not draw any of these: a curved clip plays at its average speed (same length), steadied and cut-out clips show the plain picture, blur is off, a parallax pair shows as the same picture twice. Reversed and voice-changed clips play correctly, because they are ordinary files. Keep all the fields when writing a project back (1.1).

---

## 2. Rendering the picture

One function, `renderFrame(ctx, project, t, options)`, draws the preview and the export. It is a pure function of the project, the time and the decoded source frames. Build the native renderer the same way: **one function, used by the player and by the exporter**.

### 2.1 What the numbers assume

The web draws with a 2D canvas, which fixes several things a native renderer must copy on purpose:

| Canvas behaviour | What to do |
|---|---|
| All colour maths runs on gamma-encoded sRGB values in 0..1, 8 bits per channel, clamped after every step. | [native] Core Image works in linear light unless told otherwise: use a context whose working colour space is off (`kCIContextWorkingColorSpace: NSNull()`) or do the maths in a Metal shader on encoded values. On Android sample video as SDR and skip linearisation. [unverified] |
| `blur(r px)` is a Gaussian with **standard deviation r** in output px. It is not scaled by the clip's scale or zoom. | `CIGaussianBlur` `inputRadius` is the standard deviation. Android `RenderEffect.createBlurEffect(radius)` uses `sigma = 0.57735 * radius + 0.5`, so pass `(r - 0.5) / 0.57735`. [unverified] |
| Blur lets transparent edges in: a blurred full-frame clip fades towards its own edges and shows what is under it. | Do **not** clamp the edges before blurring. |
| `shadowBlur: b` is a Gaussian with standard deviation `b / 2`. Shadow blur and offset are in output px, always straight down, **not** turned or scaled with the clip. | Draw shadows in output space. |
| `globalAlpha` multiplies each draw call, not the finished clip. | For text, apply the alpha to the stroke and the fill separately; a half-transparent word shows its stroke under its fill. |
| `save` and `restore` keep clip paths, alpha and filter per element. | |
| Image scaling is bilinear-like (the browser's default smoothing). | Small differences are expected. |
| Colour of video: the browser converts to sRGB for drawing. HDR footage (iPhone HLG) is tone-mapped by the browser. | [unverified] Convert HDR to SDR Rec. 709 on decode and compare against a web export. |

### 2.2 Order of drawing

```text
W, H = output size;  k = min(W, H) / 1080
fill the frame with project.background   ("blur" -> black)
active = clips not on a hidden row, not audio, with start <= t < start + duration
sort by row index, highest first (stable)
for each: video/image -> drawMedia, text -> drawText, sticker -> drawSticker, effect -> applyEffect
```

A video or image clip whose source frame is not ready is skipped for that frame. The preview clamps `t` to `length - 0.001` so the last picture stays up at the end.

Which source frame: the last decoded frame whose timestamp is at or before `trimStart + (t - start) * speed` (that is what the decoder library's timestamp lookup is taken to return; [unverified] at exact boundaries). If the source has run out, the last frame it gave stays. No frame blending, no optical flow.

### 2.3 One video or image clip (`drawMedia`)

```text
lt    = t - start
tr    = transform at lt               # keyframes, 2.4
anim  = in, out, motion, transition   # 2.5, 2.6
frame = clip on the main row ? "none" : (clip.frame ?? "none")

1. crop
   l, tp, r, b = crop sides clamped to 0..1
   sw = max(0.05, 1 - l - r) * srcW;   sh = max(0.05, 1 - tp - b) * srcH
   sx = min(l * srcW, srcW - sw);      sy = min(tp * srcH, srcH - sh)

2. fit the cropped picture to the frame
   s = cover ? max(W/sw, H/sh) : min(W/sw, H/sh)
   w = sw * s;  h = sh * s

3. per-pixel stage, if the clip needs it (2.10); its output replaces the cropped picture

4. blurred background, only if: main row AND fit == contain AND project.background == "blur"
   draw the picture (cropped, staged) cover-fitted to W x H, at offset
   ((W - cw)/2 - 20, (H - ch)/2 - 20), size (cw + 40, ch + 40)      # 20 and 40 are output px, NOT times k
   with blur(30k) then brightness(0.75), full alpha, no transform, no zoom

5. transforms, outermost first
   zoom:   translate(z.x*W, z.y*H); scale(z.scale); translate(-z.x*W, -z.y*H)      # 2.5
   translate(tr.x*W + anim.dx, tr.y*H + anim.dy)
   rotate(tr.rotation + anim.rot)
   scale(tr.scale * anim.scale * anim.scaleX, tr.scale * anim.scale * anim.scaleY)
   alpha = clamp01(tr.opacity * anim.alpha);   blend mode

6. reveal clip, in local space (picture centred on 0,0)
   fp = frame == "none" ? 0 : min(w, h) * 0.12
   wipe  < 1: rect(-w/2 - fp, -h/2 - fp, (w + 2fp) * wipe, h + 4fp)
   split < 1: rect(-sw/2, -h/2 - fp, sw, h + 4fp)   with sw = (w + 2fp) * split
   (wipe wins when both are set)

7. draw
   frame == "none": flip (scale -1), filter string (2.7), draw at (-w/2, -h/2, w, h), then tone overlays (2.7)
   else:            the frame (2.8)

8. over the WHOLE output frame, outside every transform:
   flash > 0: white at that alpha;  dark > 0: black at that alpha
```

Details that are easy to miss:

- Zoom wraps the position too: an overlay with zoom keys moves towards or away from the focus point, it does not only grow.
- The blurred background ignores the clip's own alpha, zoom and transition. During a fade-in it is already there at full strength.
- Rotation does not change the fit. A 90° turn of a 9:16 clip leaves bars; the user scales it.
- `flipH` and `flipV` mirror the picture in place. They do not mirror the frame, the mask handle aside (section 5), or the movement.
- The hit box used for selecting is centred at `(x*W + dx, y*H + dy)`, size `w * scale`, `h * scale`, turned by `transform.rotation`. It ignores zoom and animated rotation.

### 2.4 Keyframes

Used for x, y, scale, rotation, opacity and volume. If a value has at least one key, the clip's own field is **ignored**.

```text
before the first key: first.v      after the last key: last.v
between a and b:  p = (lt - a.t) / max(0.0001, b.t - a.t);   v = a.v + (b.v - a.v) * ease(p)     # ease of the key on the LEFT
```

| `ease` | Thai label | Formula |
|---|---|---|
| `linear` (stored as absent) | สม่ำเสมอ | `p` |
| `in` | ออกตัวช้า | `p^3` |
| `out` | ช้าลงตอนถึง | `1 - (1 - p)^3` |
| `in-out` | ช้าทั้งต้นและปลาย | `p < 0.5 ? 4p^3 : 1 - (-2p + 2)^3 / 2` |
| `sine-in`, `sine-out`, `sine-in-out` | เร่งเบา ๆ, ชะลอเบา ๆ, นุ่มทั้งต้นและปลาย | `1 - cos(pπ/2)`, `sin(pπ/2)`, `-(cos(πp) - 1) / 2` |
| `quad-in`, `quad-out`, `quad-in-out` | เร่ง, ชะลอ, ช้า เร็ว ช้า | `p^2`, `1 - (1-p)^2`, `p < 0.5 ? 2p^2 : 1 - (-2p + 2)^2 / 2` |
| `expo-in`, `expo-out`, `expo-in-out` | นิ่งแล้วพุ่ง, พุ่งแรงแล้วชะลอ, นิ่ง พุ่ง นิ่ง | `2^(10p - 10)`, `1 - 2^(-10p)`, `p < 0.5 ? 2^(20p - 10) / 2 : (2 - 2^(-20p + 10)) / 2`; exactly 0 at p = 0 and 1 at p = 1 |
| `back-in`, `back-out`, `back-in-out` | ถอยก่อนแล้วพุ่ง, เลยเป้าแล้วเด้งกลับ, ถอย พุ่ง เด้งกลับ | c1 = 1.70158, c3 = 2.70158, c2 = c1·1.525: `c3·p^3 - c1·p^2`, `1 + c3(p-1)^3 + c1(p-1)^2`, `p < 0.5 ? ((2p)^2((c2+1)2p - c2)) / 2 : ((2p-2)^2((c2+1)(2p-2) + c2) + 2) / 2` |
| `bounce-out` | กระดอนตอนถึง | easeOutBounce (2.6) |
| `elastic-out` | สปริง | `2^(-10p) · sin((10p - 0.75) · 2π/3) + 1`; exactly 0 at p = 0 and 1 at p = 1 |
| `custom` | กำหนดเส้นโค้งเอง | the key carries `curve: [x1, y1, x2, y2]`, a CSS-style cubic bezier from (0,0) to (1,1): find t with `3(1-t)^2·t·x1 + 3(1-t)·t^2·x2 + t^3 = p` (24 halvings, tolerance 1e-6), then the value is the same polynomial with y1, y2. x1, x2 are kept in 0..1 and y1, y2 in -1..2, rounded to 3 decimals. With `curve` missing or broken the stretch is a straight line; `[0.42, 0, 0.58, 1]` is only what the picker starts a new curve from |

The names `in`, `out`, `in-out` are the cubic ones and are the Cubic In, Cubic Out and Cubic In-Out of the picker; the Thai label of every curve is in `EASE_GROUPS` (`src/lib/editor/easing.ts`), which is what the apps show. **A name a reader does not know is a straight line**, so an older app opens a newer project without failing. The back, bounce and elastic curves leave 0..1 on the way; after interpolation scale is held at 0.01 or more, opacity in 0..1 and volume in 0..2.

"Graph" in the interface (กราฟ) sets `ease` (and `curve`) on the key at the **left** of the stretch the playhead is in. With "ใช้กับทุกค่าที่ขยับในช่วงนี้" on, every keyed value whose stretch covers the playhead gets the same one.

Editing rules: two keys closer than 0.004 s are the same key. Moving a slider or dragging the picture writes a key at the playhead if that value has keys, otherwise it changes the field. Removing the last key copies its value into the field, so nothing jumps. ล้างคีย์ removes all keys of a value and keeps the value shown at the playhead. Rotation is interpolated as a plain number: 350 to 10 turns backwards through 340°.

### 2.5 Zoom keys

Sorted by `t`. Before the first and after the last they hold. Between two keys every field (scale, x, y) uses `in-out` with `p = (lt - a.t) / max(0.001, b.t - a.t)`. Nothing is applied when the scale is exactly 1.

### 2.6 Animations, motion and transitions

All of them change one shared state, which starts neutral: `alpha 1, rot 0, dx 0, dy 0, scale 1, scaleX 1, scaleY 1, blur 0, wipe 1, split 1, flash 0, dark 0`, and for text `reveal 1, letterPop 1, wordPop 1, wave 1, extraTracking 0, glitch 0`. `blur` is px at 1080 and is added to the clip's own blur. The order is: in, out, motion, transition. Alphas and scales multiply, offsets add.

**Progress.** In: `p = lt / in.duration`. Out: `p = (duration - lt) / out.duration`, so **out plays the same curve backwards**, from 1 down to 0. Skipped when `p >= 1` or the duration is 0. Below, `e = 1 - (1 - p)^3`, and `s` is +1 for in and -1 for out.

Helper curves:

```text
easeOutBack(p)   = 1 + 2.70158 (p-1)^3 + 1.70158 (p-1)^2
easeOutBounce(p) = standard: n = 7.5625, d = 2.75
   p < 1/d: n p^2;  p < 2/d: n (p-1.5/d)^2 + .75;  p < 2.5/d: n (p-2.25/d)^2 + .9375;  else n (p-2.625/d)^2 + .984375
elastic(p)       = 0 at 0, 1 at 1, else 2^(-9p) * sin((10p - 0.75) * 2π/3) + 1
```

| id | Thai label | In | Out (when different) |
|---|---|---|---|
| `none` | ไม่มี | nothing | |
| `fade` | เฟด | alpha ×e | |
| `pop` | ป๊อป | scale ×max(0.01, 0.3 + 0.7·easeOutBack(p)); alpha ×min(1, 3p) | scale ×(0.5 + 0.5e); alpha ×min(1, 3p) |
| `elastic` | ยืดหยุ่นเด้ง | scale ×max(0.05, 0.2 + 0.8·elastic(p)); alpha ×min(1, 4p) | scale ×(0.4 + 0.6e); alpha ×min(1, 4p) |
| `scale-bounce` | ขยายเด้งใหญ่ | q = sin(2πp)(1-p)·0.16; scale ×max(0.05, 0.2 + 0.8·easeOutBounce(p)); scaleX ×(1 + q); scaleY ×(1 - 0.7q); alpha ×min(1, 4p) | scale ×(0.4 + 0.6e); alpha ×e |
| `bounce` | เด้งสปริง | scale ×(1 + sin(2.5πp)(1-p)·0.3); alpha ×min(1, 4p) | same |
| `stamp` | ปั๊มกระแทก | h = min(1, p/0.55); r = p > 0.55 ? sin(π(p-0.55)/0.45)·0.08 : 0; scale ×(2.15 - 1.15·easeOut(h) - r); alpha ×min(1, 5p); blur +10(1 - easeOut(h)) | scale ×(1 + 0.5(1-e)); alpha ×e |
| `letter-pop` | เด้งทีละตัว | text only: letterPop = p (3.5) | alpha ×e |
| `word-pop` | เด้งทีละคำ | text only: wordPop = p | alpha ×e |
| `wave` | คลื่นทีละตัว | text only: wave = p | alpha ×e |
| `typewriter` | พิมพ์ทีละตัว | text only: reveal = p | alpha ×e |
| `tracking-in` | บีบช่องไฟหรู | extraTracking +34(1-e); alpha ×min(1, 1.25e) | extraTracking +18(1-e); alpha ×e |
| `rise-blur` | ลอยชัดขึ้น | dy +s·0.065H(1-e); blur +14(1-e); alpha ×min(1, 1.3e) | same, s = -1 |
| `blur-in` | ชัดขึ้นจากเบลอ | blur +22(1-e); alpha ×min(1, 1.4e); scale ×(1.08 - 0.08e) | same without the scale |
| `slide-up` | สไลด์ขึ้น | dy +s·0.12H(1-e); alpha ×e | s = -1 |
| `slide-down` | สไลด์ลง | dy -s·0.12H(1-e); alpha ×e | s = -1 |
| `slide-left` | สไลด์ซ้าย | dx +s·0.25W(1-e); alpha ×e | s = -1 |
| `slide-right` | สไลด์ขวา | dx -s·0.25W(1-e); alpha ×e | s = -1 |
| `zoom-in` | ซูมเข้า | scale ×(0.6 + 0.4e); alpha ×e | same |
| `zoom-out` | ซูมออก | scale ×(1.4 - 0.4e); alpha ×e | same |
| `wipe` | ปาดเข้า | wipe = e (from the left) | same (closes towards the left) |
| `split-in` | แยกกลางเข้า | split = e; alpha ×min(1, 1.4e) | same |
| `flip-in` | พลิกขึ้น | scaleY ×max(0.02, e); dy +s·0.03H(1-e); alpha ×min(1, 2.4p) | s = -1 |
| `swing` | แกว่งเข้า | rot -22·cos(2.6πp)(1-p)^1.6; scale ×(0.86 + 0.14e); alpha ×min(1, 4p) | rot +14(1-e); alpha ×e |
| `drop` | ตกลงมา | dy -0.16H(1 - easeOutBounce(p)); alpha ×min(1, 5p) | dy +0.08H(1-e); alpha ×e |
| `glitch-in` | กลิตช์เข้า | glitch = 1-p (text only); dx +0.022W·sin(48p)(1-p); dy +0.008H·cos(37p)(1-p); alpha ×(p < 0.12: 0.35; < 0.22: 1; < 0.3: 0.55; else 1) | dx +0.018W·sin(36p)(1-p); alpha ×e |
| `shake-in` | สั่นกระตุกเข้า | dx +0.026W·sin(5πp)(1-p); rot +4.5·sin(5πp)(1-p); alpha ×min(1, 4.5p) | same |

Angles inside `sin` and `cos` are radians; `rot` is degrees. The four text-only ways in do **nothing** on a video, an image or a sticker (they appear at once); their way out is a fade on everything. Stickers also ignore `scaleX`, `scaleY`, `wipe`, `split` and `glitch`, so `wipe` on a sticker does nothing and `flip-in` only moves and fades it.

Groups shown in the text inspector:

| Group id | Thai label | Items in order |
|---|---|---|
| `basic` | เรียบง่าย | `none`, `fade`, `rise-blur`, `blur-in`, `tracking-in` |
| `kinetic` | ทีละตัว / ทีละคำ | `letter-pop`, `word-pop`, `wave`, `typewriter` |
| `bouncy` | เด้งสนุก / ป้ายยา | `pop`, `elastic`, `scale-bounce`, `bounce`, `swing`, `drop` |
| `slide` | สไลด์ / เปิดม่าน | `slide-up`, `slide-down`, `slide-left`, `slide-right`, `wipe`, `split-in`, `flip-in` |
| `impact` | แรง / กระแทก | `stamp`, `zoom-in`, `zoom-out`, `glitch-in`, `shake-in` |

**Motion** (ขยับระหว่างอยู่บนจอ) runs the whole time the clip is on screen. `a = min(1, amount)`, `φ = 2π · max(0.02, speed) · lt`, `ramp = min(1, lt / 0.4)`.

| id | Thai label | default amount | default speed (cycles/s) |
|---|---|---|---|
| `none` | นิ่ง | 0 | 0 |
| `float` | ลอยขึ้นลง | 0.35 | 0.55 |
| `sway` | โยกซ้ายขวา | 0.35 | 0.6 |
| `pulse` | ตุ้บ ๆ | 0.3 | 1.1 |
| `heartbeat` | เต้นเป็นจังหวะ | 0.35 | 1 |
| `wiggle` | ดุ๊กดิ๊ก | 0.4 | 2.2 |
| `jitter` | สั่นมือวาด | 0.35 | 6 |
| `spin` | หมุนช้า ๆ | 0.3 | 0.12 |

| id | Formula |
|---|---|
| `float` | dy += sin(φ)·a·0.014H·ramp |
| `sway` | rot += sin(φ)·a·9·ramp |
| `pulse` | scale ×= 1 + a·0.07·(0.5 - 0.5cos φ)·ramp |
| `heartbeat` | c = fract(speed·lt); b1 = c < 0.18 ? sin(πc/0.18) : 0; b2 = 0.24 <= c < 0.42 ? 0.72·sin(π(c-0.24)/0.18) : 0; scale ×= 1 + a·0.11·max(b1, b2)·ramp |
| `wiggle` | rot += sin(φ)·a·6·ramp; dx += sin(1.37φ + 1)·a·0.005W·ramp |
| `jitter` | n = floor(lt·max(1, 2·speed)); r(m, o) = 2·fract(sin(n·m + o)·43758.5453) - 1; dx += r(12.9898, 0)·a·0.004W·ramp; dy += r(78.233, 1.7)·a·0.004H·ramp; rot += r(39.425, 3.1)·a·2.8·ramp |
| `spin` | rot += (360·max(0.02, speed)·lt·max(0.3, a)) mod 360 (no ramp) |

`fract(x) = x - floor(x)`. Use 64-bit floats here; 32-bit gives different jumps.

**Transitions** belong to the clip that **comes in** and run over its first `transition.duration` seconds. `p = lt / transition.duration`, active for `0 <= p < 1`. A transition longer than its clip (possible after a trim; the interface never sets one) is simply cut off where the clip ends. Nothing on the timeline moves or gets shorter.

**Two pictures are mixed.** The clip going out is the picture clip (video or image) on the **same row** whose end is within 0.001 s of the incoming clip's start. While the transition runs it is still drawn, as it looked at its last moment (animation, keys, zoom and filter read at `end - 0.0001`, so a clip with an out-animation stays in that animation's last pose, often invisible, for the whole transition), and its footage **keeps playing past its out-point**: source time `trimStart + (t - start)·speed`, held on the last frame once the file has no more (a picture simply stays). It is silent there. Each of the two clips is first drawn whole, with everything of its own, onto a layer of the full frame; the transition then places the two layers. On the main row the pivot of zoom, spin and circle is the centre of the frame; on any other row it is the centre of the incoming clip. A clip with a blend mode keeps it on its layer.

With `e = in-out(p)`, `o = 1 - (1-p)^3`, `i = p^3`, `h = sin(πp)`, A = outgoing layer, B = incoming layer, drawn in the order written:

| id | Thai label | Group | Formula |
|---|---|---|---|
| `none` | ตัดตรง | | nothing |
| `fade` | ละลาย | นุ่ม | A; B alpha e |
| `blur` | เบลอ | นุ่ม | A blur 30p; B alpha e, blur 30(1-p) |
| `dip-black`, `dip-white` | จางดำ, จางขาว | นุ่ม | p < 0.5: A, then the colour at in-out(2p). Else B, then the colour at 1 - in-out(2p - 1) |
| `slide-left`, `slide-right` | ดันไปซ้าย, ดันไปขวา | เลื่อน | A dx ∓o·W; B dx ±(1-o)·W (B comes from the right for `slide-left`) |
| `slide-up`, `slide-down` | ดันขึ้น, ดันลง | เลื่อน | A dy ∓o·H; B dy ±(1-o)·H (B comes from below for `slide-up`) |
| `whip` | วิปแพน | เลื่อน | A dx -e·W, blur 26h; B dx (1-e)·W, blur 26h |
| `zoom` | ซูมเข้า | ซูมและหมุน | A scale 1 + 1.2i, blur 14h; B scale 0.5 + 0.5o, alpha (p - 0.1)/0.4, blur 14h |
| `zoom-out` | ซูมออก | ซูมและหมุน | B scale 1 + 1.2(1-o), blur 14h; then A on top, scale 1 - 0.5i, alpha 1 - (p - 0.45)/0.4, blur 14h |
| `spin` | หมุน | ซูมและหมุน | A rotate 90i°, scale 1 + 0.8i, blur 12h; B rotate -90(1-o)°, scale 1 + 0.8(1-o), alpha (p - 0.2)/0.4, blur 12h |
| `wipe-left`, `wipe-right`, `wipe-up`, `wipe-down` | ปาดไปซ้าย, ปาดไปขวา, ปาดขึ้น, ปาดลง | ปาดเปิด | A; B only inside a rectangle that grows to the whole frame with e (`wipe-left` grows from the right edge leftwards, `wipe-up` from the bottom upwards) |
| `circle` | วงกลมเปิด | ปาดเปิด | A; B only inside a circle at the pivot, radius e × the distance to the farthest corner |
| `flash` | แฟลชขาว | แรง | p < 0.3: A, then white at (p/0.3)^2. Else B, then white at (1 - (p - 0.3)/0.7)^2 |
| `shake` | สั่นกระแทก | แรง | one layer (A while p < 0.5, then B) with dx sin(38p)·0.035W·h, dy cos(31p)·0.02H·h, scale 1 + 0.08h, blur 10h |

Alpha values are held in 0..1. Blur is in pixels of a 1080-wide frame and scales with the frame; a blurred layer is drawn slightly larger (× (1 + 3·blur/min(W, H))) so its soft edge stays outside.

**With no clip going out** (the first clip of a row, or a gap before it) only B is drawn: `fade` alpha e; `blur` blur 30(1-p); `dip-*` and `flash` run only their second half (q = 0.5 + p/2, and 0.3 + 0.7p); slides as above without A; `whip` dx (1-o)·0.5W, blur 26(1-p); `zoom` scale 1 + 0.35(1-o), blur 14(1-p); `zoom-out` scale 0.7 + 0.3o, alpha e; `spin` as above with alpha e. This is also what a reader that knows only the first nine types should fall back to. **A type a reader does not know is a straight cut.**

[native] The app builds released before 2026-12-19 draw the first nine types one-sided (the incoming clip over the background) and show the eleven newer ones as a straight cut. From branch `feat/editor-capcut` (iPhone `3dfd84c`, Android `31253da`) the apps draw all twenty as above, with the outgoing clip's layer and its tail of footage. The timeline must not get shorter: do not build this on an `AVMutableVideoComposition` transition or a Media3 overlap.

### 2.7 Filters and colour

Presets (ฟิลเตอร์สำเร็จรูป). Choosing one replaces the whole `filter` with these seven values.

| id | Thai label | Description in the UI | brightness | contrast | saturation | temperature | blur | vignette |
|---|---|---|---|---|---|---|---|---|
| `none` | ปกติ | ไม่ปรับสี | 1 | 1 | 1 | 0 | 0 | 0 |
| `bright` | สว่างใส | สว่าง ใส ผิวดูดี เหมาะบิวตี้/สกินแคร์ | 1.1 | 1.02 | 1.08 | 0.05 | 0 | 0 |
| `warm` | อุ่น | โทนอุ่น ละมุน อาหาร คาเฟ่ น้ำหอม | 1.04 | 1.05 | 1.1 | 0.35 | 0 | 0.15 |
| `cool` | เย็น | โทนเย็น เทค แกดเจ็ต สดชื่น | 1.02 | 1.08 | 0.95 | -0.35 | 0 | 0.1 |
| `vivid` | สีสด | สีจัด ป๊อป วัยรุ่น ขายของ | 1.03 | 1.12 | 1.35 | 0.05 | 0 | 0 |
| `pastel` | พาสเทล | นุ่ม จาง Lemon8 มินิมอล | 1.1 | 0.9 | 0.85 | 0.1 | 0 | 0 |
| `vintage` | วินเทจ | ฟิล์มเก่า อบอุ่น | 1 | 0.92 | 0.75 | 0.3 | 0 | 0.35 |
| `mono` | ขาวดำ | ขาวดำ ดราม่า | 1.02 | 1.15 | 0 | 0 | 0 | 0.25 |
| `cinematic` | ซีเนมาติก | คอนทราสต์ลึก หรูหรา พรีเมียม | 0.97 | 1.18 | 0.9 | 0.12 | 0 | 0.4 |

**Plain path** (no stage field, no green screen, no mask). The canvas filter string is built in this order, leaving out neutral ones: `brightness(b) contrast(c) saturate(s) hue-rotate(h deg) blur(r px)`, where `r = (filter.blur + anim.blur) * k`, dropped when `r <= 0.3` and rounded to 0.1 px. Maths per pixel on encoded sRGB, clamped to 0..1 after each step:

```text
brightness  c = c * b
contrast    c = (c - 0.5) * k + 0.5
saturate    L = 0.213 r + 0.715 g + 0.072 b;   c = L + (c - L) * s
hue-rotate  C = cos(h), S = sin(h)
  r' = r(.213 + .787C - .213S) + g(.715 - .715C - .715S) + b(.072 - .072C + .928S)
  g' = r(.213 - .213C + .143S) + g(.715 + .285C + .140S) + b(.072 - .072C - .283S)
  b' = r(.213 - .213C - .787S) + g(.715 - .715C + .715S) + b(.072 + .928C + .072S)
blur        Gaussian, sigma = r output px
```

As 4x5 matrices (row = output channel; last column = offset in 0..1):

```text
brightness b:  [b 0 0 0 0 | 0 b 0 0 0 | 0 0 b 0 0 | 0 0 0 1 0]
contrast c:    [c 0 0 0 (1-c)/2 | 0 c 0 0 (1-c)/2 | 0 0 c 0 (1-c)/2 | 0 0 0 1 0]
saturate s:    [.213+.787s  .715-.715s  .072-.072s 0 0 | .213-.213s  .715+.285s  .072-.072s 0 0 | .213-.213s  .715-.715s  .072+.928s 0 0 | 0 0 0 1 0]
```

Because of the clamp after each step they cannot be multiplied into one matrix when a step leaves 0..1. Android's `ColorMatrix` takes offsets in 0..255.

**Tone overlays** are drawn straight after the picture, as rectangles the size of the picture in its local space, with the clip's alpha multiplied in. Order: temperature, tint, fade, vignette. Each is skipped at or under 0.01.

| Setting | Overlay |
|---|---|
| `temperature` | solid `#ff8a2a` (warm, > 0) or `#2a7bff` (cool), blend **soft-light**, alpha ×min(0.9, 0.9·\|t\|) |
| `tint` | solid `#ff4fd8` (magenta, > 0) or `#3fd66b` (green), blend **soft-light**, alpha ×min(0.8, 0.8·\|t\|) |
| `fade` | solid grey `v = round(min(1, fade)·0.34·255)`, blend **screen** |
| `vignette` | radial gradient centred on the picture, from radius 0.25·min(w, h) (transparent black) to 0.75·max(w, h) (black at min(0.9, v)), normal blend |

Soft-light, per channel, backdrop `b`, source `s`:

```text
s <= 0.5:  b - (1 - 2s) * b * (1 - b)
s >  0.5:  b + (2s - 1) * (D(b) - b)     D(b) = b <= 0.25 ? ((16b - 12)b + 4)b : sqrt(b)
```

A clip that has a blend mode **and** a tone overlay is drawn alone on an empty layer at full alpha first, then that layer is blended onto the frame with the clip's alpha. Framed clips (2.8) take the filter string but **never** the tone overlays: temperature, tint, fade and vignette do nothing on them.

### 2.8 Frames (กรอบภาพ / PiP)

Only on rows other than the main row. `m = min(w, h)`, `u = k / max(0.05, transform.scale)`: one reference px measured in the clip's local space, so border width stays the same on screen whatever the scale (animated scale does change it).

Soft shadow: `rgba(0,0,0,0.32)`, shadowBlur `22u`, offset down `9u`. Those two numbers are used as output px, which canvas does not scale with the clip, so the on-screen shadow is **larger for smaller pictures**: at scale 0.38 and 1080 wide it is blur 58 px and offset 24 px. Copy it as it is, or the same project will look different.

| id | Thai label | Drawing |
|---|---|---|
| `none` | ไม่มีกรอบ | picture and tone overlays only |
| `rounded` | มุมโค้งมน (PiP) | r = min(0.08m, 36u); border = max(2, 5u); plate `rgba(255,255,255,0.96)` grown by the border with corner r + border, soft shadow; picture clipped to corner r |
| `outline` | ขอบขาวไดคัท | **images**: die-cut. Border B = max(3, 9u). Stamp the picture 24 times around a circle of radius B, paint the result solid white, draw the picture on top; soft shadow under the whole. Follows the transparency of a PNG. **Videos**: rounded plate, r = min(0.05m, 22u), border max(3, 9u), white, soft shadow |
| `shadow` | เงานุ่ม | picture with the soft shadow (follows transparency) |
| `torn` | กระดาษฉีก | p = 0.05m, amp = max(2, 0.012m); torn plate `#f7f4ee` grown by p, soft shadow; picture clipped to a torn path with amp 0.7 |
| `circle` | วงกลม | r = m/2; white disc radius r + max(3, 8u), soft shadow; picture clipped to radius r |
| `polaroid` | โพลารอยด์ | p = 0.06m; plate `#fbfbf8` from (-w/2 - p, -h/2 - p), size (w + 2p, h + 4.2p), soft shadow; picture on top, not clipped |

The filter string applies to the picture only, except on an image with `outline`, where it also covers the white border. For images the crop and mirror are applied before the frame, so an outline follows the cropped shape.

Torn path: points every `step = max(6, 1.6·amp)` along the four sides in order top, right, bottom, left; each point is moved across its side by `(rnd(n++) - 0.5)·2·amp`, where `n` counts from 0 and the start point uses two values (x, then y). The random source, seeded with the clip id (the inner path uses id + `"i"`):

```text
h = 2166136261;  for each UTF-16 unit c of the seed: h = imul32(h XOR c, 16777619)      # signed 32-bit
rnd(n) = fract( sin((h % 9973) * 0.137 + n * 12.9898) * 43758.5453 )                    # % keeps the sign of h
```

### 2.9 Blend modes (ผสมกับชั้นล่าง)

Applied against everything already drawn. These are the W3C compositing formulas.

| id | Thai label | Core Image | Android `BlendMode` |
|---|---|---|---|
| `normal` | ปกติ | source over | `SRC_OVER` |
| `screen` | สกรีน (สว่างขึ้น) | `CIScreenBlendMode` | `SCREEN` |
| `lighten` | เอาส่วนสว่าง | `CILightenBlendMode` | `LIGHTEN` |
| `multiply` | คูณ (มืดลง) | `CIMultiplyBlendMode` | `MULTIPLY` |
| `darken` | เอาส่วนมืด | `CIDarkenBlendMode` | `DARKEN` |
| `overlay` | โอเวอร์เลย์ | `CIOverlayBlendMode` | `OVERLAY` |
| `soft-light` | แสงนุ่ม | `CISoftLightBlendMode` | `SOFT_LIGHT` |
| `hard-light` | แสงจัด | `CIHardLightBlendMode` | `HARD_LIGHT` |
| `difference` | ส่วนต่างสี | `CIDifferenceBlendMode` | `DIFFERENCE` |

[native] The platform columns are name matches, not tested. Android's `BlendMode` needs API 29.

### 2.10 The per-pixel stage

A clip goes through the shader when it has `chroma`, or `mask`, or any of `highlights`, `shadows`, `sharpen`, `grain` (at 0.005 or more), a curve that is not straight (a point 0.004 or more off the diagonal), or an `hsl` shift of 0.005 or more. It then gets its **plain colour settings in the shader too**, not through the filter string; only `blur` is left for the filter string. On framed clips temperature, tint, fade and vignette are set to 0.

Input: the source texture, sampled bilinearly, clamped at the edges, over the cropped area. Output size: width `clamp(16 .. cropped source width, w * transform.scale * anim.scale * zoom.scale)`, height in proportion, each side 2..2048 px, rounded. `uv` runs 0..1 over the cropped picture. Order, exactly:

```glsl
// LUMA = (.2126, .7152, .0722)   CB = (-.168736, -.331264, .5)   CR = (.5, -.418688, -.081312)

// 1 sharpen:  S = sharpen * 1.5;  px = 1/1080 of the picture's width (the same distance vertically)
c = clamp(c + (4c - (up + down + left + right)) * S)

// 2 green screen:  T = 0.02 + tolerance * 0.5;   F = 0.005 + softness * 0.3
d     = distance( (dot(c,CB), dot(c,CR)), (dot(key,CB), dot(key,CR)) )
keep  = smoothstep(T, T + F, d)
near  = 1 - smoothstep(T, T + F + 0.2, d)
c     = mix(c, vec3(dot(c, LUMA)), near * spill)
alpha = alpha * keep

// 3 brightness, contrast, saturation, hue: as in 2.7
// 4 temperature:  c = mix(c, softLight(c, t > 0 ? (1, .541, .165) : (.165, .482, 1)), min(.9, |t| * .9))
// 5 tint:         c = mix(c, softLight(c, t > 0 ? (1, .310, .847) : (.247, .839, .420)), min(.8, |t| * .8))

// 6 highlights and shadows
l = dot(c, LUMA);   c = clamp(c + shadows * .3 * (1-l)^2 + highlights * .3 * l^2)

// 7 colour families (i = 0..5: red, yellow, green, cyan, blue, magenta, centred at hue i/6)
hsl  = rgb2hsl(c)
adj  = sum over i of shift[i] * max(0, 1 - 6 * circularDistance(hsl.x, i/6))
amt  = smoothstep(.04, .2, hsl.y)
hsl.x = fract(hsl.x + adj.hue * amt / 12)                       // 1 = 30 degrees
hsl.y = clamp(hsl.y * (1 + adj.sat * amt))
hsl.z = clamp(hsl.z + adj.lum * amt * .3 * (1 - |2*hsl.z - 1| * .5))
c = hsl2rgb(hsl)

// 8 tone curve: the same 256-step table for r, g and b
// 9 fade:      g = round(min(1, fade) * .34 * 255) / 255;  c = 1 - (1-c) * (1-g)
// 10 vignette: r0 = min(w,h) * .25;  r1 = max(w,h) * .75   (output px)
c *= 1 - clamp((length((uv - .5) * size) - r0) / (r1 - r0)) * min(.9, vignette)

// 11 grain: cells tied to the picture, 540 across its short side; changes 24 times a second
cell = floor(uv * size / max(1, min(w,h) / 540));   tm = (floor(t * 24) % 97) * 1.37     // t = timeline time
n = fract(sin(dot(cell + tm, (12.9898, 78.233))) * 43758.5453) - .5
c = clamp(c + n * grain * .28)

// 12 mask
q = (uv - centre) / max(size_of_mask * .5, .0005)
d = ellipse ? length(q) : max(|q.x|, |q.y|)
m = 1 - smoothstep(1 - max(.002, feather), 1, d);   if (invert) m = 1 - m
alpha *= m
// output is premultiplied
```

`smoothstep(a, b, x)`: `t = clamp((x-a)/(b-a)); t*t*(3-2t)`. The feather eats **inwards** from the mask's edge. The mask uses the cropped picture's own axes, before the flip. The exact grain pattern depends on the graphics chip's 32-bit `sin`; match its strength and size, not its pixels.

**Tone curve** to table: sort by x, clamp to 0..1, drop a point less than 0.004 after the one before it, then monotone cubic interpolation (Fritsch and Carlson). Tangents start as the mean of the two neighbouring slopes (0 if they change sign; the end ones are the end slopes); then for each piece with slope `d`: if `d = 0` both tangents are 0, else with `a = m_i/d, b = m_{i+1}/d`, when `a² + b² > 9` both are scaled by `3/sqrt(a² + b²)`. Table entry `i = round(255 · f(i/255))`.

If WebGL is missing or its context is lost, the web draws the clip on the plain path, without these tools. [native] The apps should always have them: a Metal kernel on iPhone; on Android a Media3 `GlEffect` or an AGSL `RuntimeShader` (API 33+, so OpenGL is the safer choice). [unverified]

### 2.11 Effects (effect rows)

`p = clamp01((t - start) / max(0.01, duration))`, `I = intensity`. An effect changes the finished frame under it: every row below, and clips earlier in the list on the same row.

| id | Thai label | Formula |
|---|---|---|
| `flash` | แฟลช | white over the frame at alpha I·(1-p)^1.5 |
| `shake` | สั่น | frame on black, moved by (N(31t), N(37t + 3))·0.025·W·I, then scaled 1.06 about the centre. N(x) = 2·fract(sin(127.1x)·43758.5453) - 1. Uses timeline time |
| `zoom-pulse` | ซูมเต้น | frame on black, scaled 1 + 0.15·I·sin(πp) about the centre |
| `vignette` | ขอบมืด | radial gradient over the frame: radius 0.25·min(W,H) clear, to 0.72·max(W,H) black at 0.85·I |
| `blur` | เบลอ | frame on black, Gaussian sigma 24·I·k (edges darken towards black) |
| `black-white` | ขาวดำ | `grayscale(I)` then `contrast(1.1)` |
| `glow` | เรืองแสงนุ่ม | the frame drawn again over itself, blend **screen**, alpha 0.55·I, with blur 18k then brightness 1.1 |

`grayscale(I)`: matrix rows with `g = 1 - I`: `(.2126+.7874g, .7152-.7152g, .0722-.0722g)`, `(.2126-.2126g, .7152+.2848g, .0722-.0722g)`, `(.2126-.2126g, .7152-.7152g, .0722+.9278g)` (the CSS filter definition; [unverified] against the browser's output).

### 2.12 Stickers

`size * k` px, drawn centred at the transform, with the emoji font. Uses x, y, scale, rotation, opacity, motion, in and out. The shelf offers, in this order:

```text
🔥 ✨ 💖 😍 😱 👍 👀 💯 🛒 ⭐ 🌸 💸 ⚡ 🎉 ✅ ❌ 👉 💬 🧴 🌿
```

Any text typed in the emoji box is accepted. The glyph comes from the device: Apple Color Emoji on iPhone and Mac, Noto Color Emoji on Android. **The same sticker looks different on each system.** [native] To make it identical, ship one emoji image set in both apps and on the web. Today nothing guarantees it.

### 2.13 Safe zones

Shown over the player on 9:16 only (แสดงเซฟโซน); never exported. Values are shares of the frame. The right column is blocked only from `rightFrom` down; `corner` is a floating app button at the left edge, from the top margin down to `y1`.

| Platform | Surface | top | bottom | left | right | rightFrom | corner x1, y1 |
|---|---|---|---|---|---|---|---|
| tiktok | organic | 0.073 | 0.2 | 0.06 | 0.133 | 0.36 | 0.09, 0.24 |
| tiktok | shop | 0.073 | 0.27 | 0.06 | 0.133 | 0.36 | 0.09, 0.24 |
| tiktok | ads | 0.125 | 0.344 | 0.111 | 0.167 | 0.4375 | |
| reels | organic | 0.11 | 0.24 | 0.06 | 0.13 | 0.45 | |
| reels | shop | 0.11 | 0.28 | 0.06 | 0.13 | 0.45 | |
| reels | ads | 0.14 | 0.35 | 0.06 | 0.06 | 0 | |
| facebook | organic | 0.11 | 0.25 | 0.06 | 0.13 | 0.45 | |
| facebook | shop | 0.11 | 0.28 | 0.06 | 0.13 | 0.45 | |
| facebook | ads | 0.14 | 0.35 | 0.06 | 0.06 | 0 | |
| shorts | organic | 0.1 | 0.25 | 0.045 | 0.178 | 0.4 | |
| shorts | shop | 0.1 | 0.29 | 0.045 | 0.178 | 0.4 | |
| shorts | ads | 0.15 | 0.35 | 0.045 | 0.178 | 0 | |
| shopee | organic | 0.073 | 0.25 | 0.06 | 0.133 | 0.36 | 0.09, 0.24 |
| shopee | shop | 0.073 | 0.29 | 0.06 | 0.133 | 0.36 | 0.09, 0.24 |
| shopee | ads | 0.073 | 0.34 | 0.06 | 0.133 | 0.36 | 0.09, 0.24 |
| lemon8 | all | 0.05 | 0.06 | 0.05 | 0.05 | 0 | |
| any, frame not 9:16 | all | 0.05 | 0.05 | 0.05 | 0.05 | 0 | |

The player's list: `TikTok มีตะกร้า` (tiktok shop, the first choice), `TikTok โพสต์ปกติ` (organic), `TikTok โฆษณา` (ads), `Instagram Reels` (reels organic), `YouTube Shorts` (shorts organic). It also draws dashed lines 12.5% from the top and bottom, labelled `กรอบปกโปรไฟล์`: the 3:4 part a profile grid shows.

The AI adds 0.015 of air inside these margins (`safeBox`) and treats the right margin above `rightFrom` as at most 0.05.

---

## 3. Text

### 3.1 Presets

Choosing a preset in the inspector (สไตล์) replaces the whole `style` and the `role`, and leaves the position, text and animation alone. Adding one from the shelf also sets the position by role (1.14). In the ข้อความ tab, ซับไตเติล, tapping a caption style when captions exist restyles **every** clip with `role: "caption"`. Sizes are px at 1080.

Type and layout:

| id | Thai label | role | font | size | weight | italic | align | lineHeight | maxWidth | letterSpacing | 2nd / 3rd line scale |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `caption-kol-clean` | ซับขาวขอบบาง | caption | prompt | 46 | 500 | no | center | 1.24 | 0.72 | 0 | - / - |
| `caption-minimal` | ซับมินิมอลไร้ขอบ | caption | prompt | 42 | 400 | no | center | 1.24 | 0.72 | 0 | - / - |
| `caption-punchy` | ซับสั้นจังหวะเร็ว | caption | kanit | 54 | 700 | no | center | 1.24 | 0.72 | 0 | - / - |
| `caption-box` | ซับบนแถบโปร่ง | caption | prompt | 42 | 500 | no | center | 1.24 | 0.72 | 0 | - / - |
| `title-tiktok` | หัวข้อขาวหนา | title | kanit | 72 | 700 | no | center | 1.16 | 0.74 | 0 | - / - |
| `editorial-title` | หัวข้อมีเชิงคลีน | title | pridi | 68 | 600 | no | center | 1.18 | 0.74 | 1 | 0.6 / - |
| `kol-hook-yellow` | คำเน้นสีเหลือง | title | kanit | 66 | 700 | no | center | 1.16 | 0.72 | 0 | - / - |
| `title-handwrite` | ลายมือนุ่มนวล | title | itim | 62 | 400 | no | center | 1.24 | 0.72 | 0 | - / - |
| `kol-card` | ป้ายชื่อสินค้า 3 ชั้น | label | prompt | 56 | 700 | no | center | 1.18 | 0.74 | 0 | 0.66 / 0.5 |
| `editorial-tag` | ป้ายชื่อสินค้ามินิมอล | label | prompt | 40 | 500 | no | center | 1.24 | 0.6 | 0.3 | 0.82 / - |
| `kol-note` | โน้ตสั้นล่างจอ | label | prompt | 44 | 600 | no | center | 1.22 | 0.7 | 0 | - / - |
| `kol-aside` | โน้ตแซวลายมือ | label | sriracha | 58 | 400 | no | center | 1.24 | 0.7 | 0 | - / - |
| `kol-list` | ลิสต์รันข้อสะสม | label | kanit | 44 | 500 | no | left | 1.28 | 0.7 | 0 | - / - |
| `corner-tag` | ป้ายเล็กค้างทั้งคลิป | label | prompt | 32 | 400 | yes | center | 1.24 | 0.6 | 0 | - / - |
| `keyword-pop` | คำเน้นสั้นขาว | label | kanit | 66 | 700 | no | center | 1.24 | 0.7 | 0 | - / - |
| `verdict-yes` | คำตัดสิน: ซ้ำ/ผ่าน | label | kanit | 72 | 700 | no | center | 1.24 | 0.7 | 0 | - / - |
| `verdict-no` | คำตัดสิน: ไม่ซ้ำ/เตือน | label | kanit | 72 | 700 | no | center | 1.24 | 0.7 | 0 | - / - |
| `label-chip` | ป้ายเล็กสีขาว | label | prompt | 38 | 600 | no | center | 1.24 | 0.84 | 0 | - / - |
| `price-tag` | ป้ายราคา | price | kanit | 62 | 700 | no | center | 1.24 | 0.84 | 0 | - / - |
| `cta-basket` | ปุ่มกดตะกร้า | cta | kanit | 50 | 700 | no | center | 1.24 | 0.84 | 0 | - / - |

Colour, stroke, shadow, plate:

| id | color | highlightColor | strokeColor | strokeWidth | shadow | background | bg padding | bg radius |
|---|---|---|---|---|---|---|---|---|
| `caption-kol-clean` | `#ffffff` | `#ffe34d` | `rgba(0,0,0,0.72)` | 3 | yes | null | 14 | 16 |
| `caption-minimal` | `#ffffff` | `#ffe34d` | `rgba(0,0,0,0.78)` | 0 | yes | null | 14 | 16 |
| `caption-punchy` | `#ffffff` | `#ffe34d` | `rgba(0,0,0,0.85)` | 4.5 | yes | null | 14 | 16 |
| `caption-box` | `#ffffff` | `#ffe34d` | `rgba(0,0,0,0.78)` | 0 | no | `rgba(15,15,18,0.56)` | 12 | 12 |
| `title-tiktok` | `#ffffff` | `#ffe34d` | `rgba(0,0,0,0.85)` | 5 | yes | null | 14 | 16 |
| `editorial-title` | `#ffffff` | `#ffe34d` | `rgba(0,0,0,0.78)` | 0 | yes | null | 14 | 16 |
| `kol-hook-yellow` | `#ffe34d` | `#ffffff` | `rgba(0,0,0,0.88)` | 4.5 | yes | null | 14 | 16 |
| `title-handwrite` | `#fffdf5` | `#ffe34d` | `rgba(0,0,0,0.55)` | 2 | yes | null | 14 | 16 |
| `kol-card` | `#ffd9e6` | `#ffe34d` | `rgba(0,0,0,0.7)` | 3 | yes | null | 14 | 16 |
| `editorial-tag` | `#ffffff` | `#ffe34d` | `rgba(0,0,0,0.78)` | 0 | yes | null | 14 | 16 |
| `kol-note` | `#ffffff` | `#ff8ab8` | `rgba(0,0,0,0.7)` | 3 | yes | null | 14 | 16 |
| `kol-aside` | `#ffe34d` | `#ff9cc4` | `rgba(0,0,0,0.86)` | 3.5 | yes | null | 14 | 16 |
| `kol-list` | `#ffffff` | `#ffe34d` | `rgba(0,0,0,0.78)` | 3.5 | yes | null | 14 | 16 |
| `corner-tag` | `rgba(255,255,255,0.94)` | `#ffe34d` | `rgba(0,0,0,0.78)` | 0 | yes | null | 14 | 16 |
| `keyword-pop` | `#ffffff` | `#ffe34d` | `rgba(0,0,0,0.84)` | 4.5 | yes | null | 14 | 16 |
| `verdict-yes` | `#fff5f9` | `#ffe34d` | `#b81d58` | 5 | yes | null | 14 | 16 |
| `verdict-no` | `#fff3b8` | `#ffe34d` | `rgba(24,24,28,0.9)` | 5 | yes | null | 14 | 16 |
| `label-chip` | `#18181b` | `#ffe34d` | `rgba(0,0,0,0.78)` | 0 | yes | `rgba(255,255,255,0.92)` | 11 | 14 |
| `price-tag` | `#ffffff` | `#ffe34d` | `rgba(0,0,0,0.78)` | 0 | yes | `#e63956` | 16 | 16 |
| `cta-basket` | `#18181b` | `#ffe34d` | `rgba(0,0,0,0.78)` | 0 | yes | `#ffd147` | 14 | 32 |

`shadow: yes` is one fixed shadow (3.4), not a setting with values. `background: null` means the padding and radius are not used. No preset sets `underline` or `arc`.

Everything starts from `BASE_TEXT`:

```json
{
  "font": "prompt",
  "size": 56,
  "weight": 600,
  "color": "#ffffff",
  "strokeColor": "rgba(0,0,0,0.78)",
  "strokeWidth": 4,
  "background": null,
  "backgroundPadding": 14,
  "backgroundRadius": 16,
  "shadow": true,
  "align": "center",
  "lineHeight": 1.24,
  "maxWidth": 0.84,
  "highlightColor": "#ffe34d",
  "italic": false,
  "letterSpacing": 0
}
```

What each is for (text as in the code; the AI reads it, the shelf does not show it):

| id | Description in the UI (Thai, as written) |
|---|---|
| `caption-kol-clean` | ซับขาวขอบบาง มีเงานุ่ม อ่านง่าย ไม่รกจอ แบบมือตัดต่อ KOL ไทย |
| `caption-minimal` | ตัวขาวบาง ไม่มีขอบ มีแค่เงานุ่ม เหมาะคลิปบิวตี้คลีนและ Lemon8 |
| `caption-punchy` | ซับคำสั้น ตัวหนาขอบคม เน้นคำสำคัญสีเหลือง เหมาะคลิปสนุกและขายของ |
| `caption-box` | ตัวขาวบนแถบดำโปร่ง ใช้เมื่อฉากหลังสว่างหรือลายตาจนอ่านยาก |
| `title-tiktok` | ตัวขาวหนาขอบเข้มบาง ไม่มีกล่อง อ่านทันทีใน 3 วิแรก เช่น 'เปิดกรุคุชชั่น' |
| `editorial-title` | ฟอนต์มีเชิงสีขาว เงานุ่ม ไม่มีกล่องและขอบ เหมาะบิวตี้ น้ำหอม และงานดูแพง เช่น 'Lip combo' |
| `kol-hook-yellow` | ตัวเหลืองอุ่นขอบดำบาง ใช้กับคำเน้นหรือมุกสั้น 1 ถึง 3 คำ เช่น 'นะคะ' 'โคตรแพง' |
| `title-handwrite` | ฟอนต์ลายมือสีครีม เงานุ่ม ไม่มีกล่อง เหมาะโน้ตน่ารักและ Lemon8 |
| `kol-card` | ขึ้นด้านบนตอนเปิดตัวสินค้าแต่ละชิ้น: แบรนด์ / *หมวด* สีเหลือง / ชื่อรุ่นและเบอร์สี เช่น 'ชื่อแบรนด์\n*บลัชออน*\nชื่อรุ่น #เบอร์สี' ใส่เลขลำดับหน้าแบรนด์เฉพาะคลิปที่มีหลายชิ้น |
| `editorial-tag` | ชื่อแบรนด์และรุ่นตัวขาวบาง เงานุ่ม ไม่มีขอบและกล่อง วางมุมบนซ้ายหรือขวา หรือข้างสินค้า |
| `kol-note` | คำสรุปสั้น 2 ถึง 6 คำ ไม่มีกล่อง สีตามรูปคำ: ปกติขาว '#ไม่กวนเมคอัพ' ชมพู '*ควรมี*' '(จะหมดละ)' เหลือง |
| `kol-aside` | ลายมือเหลืองเอียงนิด ๆ เหมือนเจ้าของคลิปเขียนแซวเอง ใช้กับมุกหรือคำบ่นสั้น เช่น 'หมดเกลี้ยงจ้าา' '(ตุนไว้แล้วด้วย)' |
| `kol-list` | รายการเลขข้อเรียงลงมา เพิ่มทีละข้อเมื่อพูดถึงชิ้นใหม่ เช่น '1.ดินสอลบขอบปาก\n2.คอลเลคเตอร์สีสว่าง' |
| `corner-tag` | ข้อความเล็กค้างตลอดคลิป เช่น '#No sponsor' '[fav] [no sponsor]' หรือชื่อผู้พูดสองคน |
| `keyword-pop` | คำสั้น 1 ถึง 3 คำเน้นจังหวะ เช่น 'เริ่ด!!!' 'หอมสะอาด' ตัวขาวขอบบางคม ไม่มีกล่อง |
| `verdict-yes` | คำตัดสินสั้นชัดโทนชมพู เช่น 'ซ้ำแน่นอน' 'ผ่าน!' |
| `verdict-no` | คำตัดสินสั้นชัดสีเหลืองครีม เช่น 'ไม่ซ้ำ' 'ข้ามก่อน' |
| `label-chip` | ป้ายเล็กพื้นขาว เช่น 'ก่อนใช้' 'หลังใช้' |
| `price-tag` | ป้ายราคาแดง อ่านง่าย สำหรับคลิปขายของ TikTok Shop |
| `cta-basket` | ปุ่มโทนเหลืองอุ่น ชวนกดตะกร้าท้ายคลิปขายของ |

Shelf sections: เฮดไลน์ / ฮุก (role title), ป้ายราคา ชวนกด ป้ายเล็ก (price, cta, label), and the captions under ซับไตเติล.

Old templates and saved AI plans may name retired presets. An unknown id falls back to `title-tiktok`.

| Retired id | Use instead |
|---|---|
| `caption-classic` | `caption-kol-clean` |
| `caption-bold-yellow` | `caption-punchy` |
| `title-luxury` | `editorial-title` |
| `title-pastel` | `title-tiktok` |
| `title-lime` | `kol-hook-yellow` |
| `product-header` | `kol-card` |
| `product-luxury` | `editorial-tag` |
| `badge-note` | `kol-note` |

### 3.2 Fonts

All from Google Fonts, SIL Open Font License, upright only, subsets Thai and Latin.

| `font` key | Google family | Weights loaded | Mood (shown to the AI) |
|---|---|---|---|
| `noto-sans-thai` | Noto Sans Thai | 400, 500, 600, 700, 800 | อ่านง่าย กลาง ๆ ใช้กับซับได้ทุกแนว |
| `kanit` | Kanit | 400, 500, 600, 700, 800 | หนา ชัด วัยรุ่น เฮดไลน์ TikTok |
| `prompt` | Prompt | 400, 500, 600, 700, 800 | โมเดิร์น สะอาด รีวิวสินค้า |
| `mitr` | Mitr | 400, 600 | กลมมน เป็นมิตร น่ารัก |
| `itim` | Itim | 400 | ลายมือน่ารัก Lemon8 พาสเทล |
| `sriracha` | Sriracha | 400 | ลายมือสนุก ขี้เล่น |
| `chakra-petch` | Chakra Petch | 400, 600, 700 | เทค เกมมิ่ง แกดเจ็ต |
| `pridi` | Pridi | 400, 500, 600, 700 | หรูหรา มีเชิง น้ำหอม/แบรนด์พรีเมียม |

Weight names: 400 ปกติ, 500 กลาง, 600 หนา, 700 หนามาก, 800 หนาสุด. An unknown font key draws in Noto Sans Thai. A missing weight follows CSS font matching (and a missing bold may be faked by the browser).

[native] Ship these font files in both apps, from the same Google Fonts version as the web, and turn the system's text scaling off for them. Noto Sans Thai is a variable font on Google Fonts; take static instances or set the weight axis. The interface uses Noto Sans Thai too. The watermark asks for another font, IBM Plex Sans Thai (6.4, and bug 37).

Italic: no italic file is loaded, so `corner-tag` is the upright Prompt slanted by the browser. [unverified] Chrome's slant is about 14 to 20 degrees; measure it from a web export before choosing a skew for the apps. Prompt has a real italic, which would look different.

### 3.3 Layout

```text
k = min(W, H) / 1080;   maxW = style.maxWidth * W
for each paragraph i of text.split("\n"):
    scale_i  = i == 0 ? 1 : i == 1 ? sub : third
               sub   = secondLineScale if 0 < it < 1 else 1
               third = thirdLineScale  if 0 < it < 1 else sub        (paragraph 3 and all later ones)
    size_i   = style.size * k * scale_i
    weight_i = (i == 0 or scale_i == 1) ? weight : max(400, weight - 200)
    wrap the paragraph at maxW with that font -> lines; each line keeps size_i; line height = size_i * lineHeight
blockW = widest line;  blockH = sum of line heights;  pad = background ? backgroundPadding * k : 0
```

- The block is centred on `(x*W + dx, y*H + dy)`, then turned and scaled (2.3). Lines go down from `-blockH/2`; each line's text is drawn at the middle of its own line box with the canvas baseline `middle`.
- `middle` is halfway between the font's ascent and descent after these are normalised to one em. [unverified] In Chrome: `(ascent - descent) / 2` above the alphabetic baseline, from the OS/2 typographic metrics scaled so that they add to the font size. Check each font against a web export.
- Align: `center` centres each line on 0. `left` starts each line at `-blockW/2`; `right` ends each at `+blockW/2`. The block itself stays centred on `x`, so `align` only matters with two lines or more.
- `letterSpacing * k` px is added after every character, the last one included, so a spaced line sits half a space to the left of true centre.
- The text is stored composed (NFC): the editor normalises what is typed.

**Wrapping.** Thai has no spaces, so lines break between **words found by a dictionary**: `Intl.Segmenter("th", { granularity: "word" })`. Spaces and punctuation come out as their own segments.

```text
line = ""
for word in segments(paragraph):
    if line != "" and width(line + word) > maxW:  emit(trimEnd(line));  line = trimStart(word)
    else: line += word
emit(trimEnd(line))
```

A single word wider than `maxW` is **not** broken; it runs past the limit. An empty paragraph keeps its line height. `maxWidth` is the only thing that wraps; the padding of the plate is added outside it.

[native] Use ICU's Thai dictionary to get the same breaks: `android.icu.text.BreakIterator.getWordInstance(ULocale("th"))` on Android; on iPhone `CFStringTokenizer` with the Thai locale or `String.enumerateSubstrings(options: .byWords)` (which skips punctuation, so use range gaps). Do not use the platform's own line breaking (`TextView`, `UILabel`, Core Text's typesetter): it hyphenates, balances and breaks differently. [unverified] Dictionaries differ between ICU versions, so a rare word may break elsewhere; if that matters, write the line breaks into the text as `\n`.

Letters are grouped as grapheme clusters (`granularity: "grapheme"`), so a Thai vowel or tone mark never separates from its letter. Swift `Character` and ICU's character instance do the same.

### 3.4 Drawing

Line by line, run by run (a run is a stretch of plain or highlighted text), left to right:

1. **Plate**, if `background` is set, the line is not blank and the text is not on an arc: a rounded rectangle **per line**, x `x0 - pad`, y `line centre - lineHeight/2 - 0.35·pad`, width `lineWidth + 2·pad`, height `lineHeight + 0.7·pad`, corner `min(backgroundRadius * k, half of either side)`. No shadow on the plate. Plates of neighbouring lines overlap; a half-transparent one shows a darker band there.
2. **Glitch copies**, when glitch > 0.05: the run in `#00f0ff` shifted left and then in `#ff2a85` shifted right by `glitch * 10k`, at 0.55 of the alpha, no shadow.
3. **Stroke**, if `strokeWidth > 0`: round joins, line width `2 * strokeWidth * scale_i * k`, centred on the outline (the fill then covers the inner half, so `strokeWidth` px show outside). With `shadow`: `rgba(0,0,0,0.48)`, blur 12k (sigma 6k), offset 4k down.
4. **Fill** in `color` or `highlightColor`. The fill has a shadow only when there is no stroke: `rgba(0,0,0,0.58)`, blur 14k (sigma 7k), offset 4k down.

Runs are finished one after another, so the stroke and shadow of a highlighted word lie on top of the end of the run before it. Text shadows keep their size in output px when the clip's scale changes.

**Underline** (ขีดเส้นใต้): under the last line only, not on an arc. Top at `blockH/2 - lastLineHeight/2 + 0.62 * lastSize`, thickness `max(1.5k, 0.05 * lastSize)`, colour `color`. Width grows with `min(reveal, 1.15 * unit progress)`. With a stroke and no plate it is first outlined in `strokeColor` at width `strokeWidth * k`.

**Arc** (โค้ง): only when the laid-out text is **one line** and `|arc| >= 3`; clamped to ±300. Positive arches up.

```text
θ = |arc| in radians;  R = lineWidth / θ;  sag = R (1 - cos(θ/2))
for each grapheme: φ = (distance so far + its width/2 - lineWidth/2) / R
place at ( R sin φ,  y + sign * (R (1 - cos φ) - sag/2) ),  turned by sign * φ
```

Each grapheme is drawn alone (plate and underline are left out).

### 3.5 Letter, word and wave animations

Used while `letterPop`, `wordPop` or `wave` is below 1. Units are graphemes (`letter-pop`, `wave`) or dictionary words (`word-pop`), counted through all lines, n in total. For unit i at progress p:

```text
stagger = 0.62 letter, 0.55 word, 0.52 wave
from    = n > 1 ? i / (n - 1) * stagger : 0
lp      = clamp01( (p - from) / max(0.08, 1 - stagger) )          # not drawn while lp <= 0.01
letter, word:  scale = max(0.05, 0.25 + 0.75 * easeOutBack(lp));  alpha = min(1, 2.6 lp)
wave:          scale = 0.72 + 0.28 * easeOut(lp);  alpha = min(1, 2.8 lp);  dy = (1 - easeOut(lp)) * 18k - sin(π lp) * 26k
```

Each unit scales about its own centre. The plate is there in full from the start. `typewriter` shows the first `floor(total graphemes * p)` graphemes; the lines are already laid out, so nothing moves.

`tracking-in` changes the letter spacing **before** the wrap, so a long line can wrap into more lines at the start of the animation and settle back.

### 3.6 Highlighted words, and karaoke

`highlights` is a list of substrings. In each laid-out line, scan from the left; at each position take the **longest** highlight that matches there, exact and case-sensitive; that run gets `highlightColor`. It changes only the colour, not the weight or size, and it does not depend on time.

- A highlight that falls across a line break is not found.
- The inspector's field (เน้นคำ) is comma separated, so a highlight cannot contain a comma there.
- The AI writes markers such as `*คำ*` and `#คำ` into the text itself; they are drawn as typed.

**There is no karaoke.** No word has a time in the model, and nothing lights up word by word as it is spoken. Captions are ordinary text clips, one clip per line of speech. If the apps want it, it has to be added to the model and to the web first; do not invent a private field.

---

## 4. Sound

### 4.1 Which clips sound

Video and audio clips that are not `muted`, not on a muted row, with volume above 0 (or any volume key above 0), and whose asset does not say `hasAudio: false`. Hidden rows still sound.

### 4.2 The export mix

48 kHz, stereo, rendered offline, then encoded. If no clip qualifies the file has **no audio track**.

```text
source (playback rate = speed, so pitch follows speed; looped clips repeat 0..file length, starting at trimStart % length)
  -> volume-key curve, if the clip has volume keys
  -> gain (volume, fades, ducking)
  -> limiter: compressor, threshold -1.5 dB, knee 4 dB, ratio 12, attack 3 ms, release 80 ms, on the whole mix
```

| Step | Rule |
|---|---|
| Volume | `min(2, volume)`, linear. 1 is the file's own level; 2 is +6 dB |
| Volume keys | Replace `volume` (which then counts as 1). Same curve as 2.4, sampled 100 times a second (2 to 6000 points), clamped 0..2 |
| Micro-fade | Video clips only: both fades are at least `min(0.012, 0.1 * duration)` s, to hide clicks at cuts |
| Fade in | Linear from 0 to the level over `fadeIn` |
| Fade out | Linear to 0 over the last `fadeOut`. Left out when `fadeIn + fadeOut >= duration` |
| Duck | 4.3 |

The Web Audio compressor also adds a small make-up gain and looks ahead a few ms. [unverified] By the specification's formula that is about +0.3 dB for these settings. Any limiter that holds peaks near -1.5 dB will do.

### 4.3 Ducking (เบาลงตอนพูด)

Audio clips with `duck: true` drop to **0.32** of their level while speech plays. "Speech" is not detected: it is the time covered by every sounding video clip (not muted, row not muted) whose asset has `hasAudio: true`, and since 2026-12-19 on the web also by every sounding audio clip with `role: "voice"` (a voice recording, or sound taken out of a video). A voice clip itself never ducks. [native] The apps do the same from branch `feat/editor-capcut`; builds released before 2026-12-19 count video clips only. Intervals less than 0.45 s apart are joined, so quick cuts do not pump the music.

For each interval inside the clip (after the fade-in, before the fade-out): ramp down linearly over the 0.15 s **before** it starts, hold, ramp up over the 0.15 s after it ends. If the interval begins within 0.02 s of the end of the fade-in, or ends within 0.02 s of the fade-out, that ramp is left out and the level is simply already down.

### 4.4 The preview

Plays the files with media elements instead of the mixer: volume is capped at 1, ducking is an instant ×0.35 whenever a speaking clip is under the playhead, both fades are multiplied, there is no limiter and no micro-fade. Pitch follows speed, as in the export. See section 8. [native] Copy the **export** in both places.

Platform notes, from general knowledge [unverified]: on iPhone set `audioTimePitchAlgorithm = .varispeed` to make pitch follow speed, and note that `AVMutableAudioMixInputParameters` is documented for volumes 0..1, so levels up to 2 need a tap or an `AVAudioEngine` offline render. On Android, Media3 keeps the pitch by default: set the pitch equal to the speed.

### 4.5 Music

Built in (`/library/music/<id>.wav`, 4 files):

| id | Label | BPM | Length (s) | Energy |
|---|---|---|---|---|
| `upbeat-pop` | อัปบีต ป๊อปสดใส | 120 | 16 | high |
| `hype-trap` | แทร็ปมันส์ | 140 | 13.714 | high |
| `chill-lofi` | ชิลโลไฟ | 85 | 22.588 | mid |
| `luxury-ambient` | หรูหรา นุ่มลึก | 70 | 20.571 | low |

Online: `GET /v1/sounds?kind=music|sfx` on the API, public, no sign-in, optional `category` and `q`, at most 400 rows, cached 5 minutes. Each row: `{ id, kind, title, label, category, tags[], duration, url, licence, author, sourceName, sourceUrl }`. Public-domain files. A row added to a project becomes an asset `lib_<id>` with `source: "library"` and the row's absolute `url`. The panel says: ใช้ในคลิปขายของได้ ไม่ต้องให้เครดิต.

| Kind | Categories (key: label, in order) |
|---|---|
| music | `upbeat` สดใส, `chill` ชิล, `luxury` หรู นุ่ม, `cute` น่ารัก, `hype` มันส์, `acoustic` อะคูสติก, `cinematic` ซีเนมาติก, `funny` ตลก |
| sfx | `pop` ป๊อป, `whoosh` วูบ, `ding` ติ๊ง, `click` คลิก, `impact` กระแทก, `cash` เหรียญ, `camera` กล้อง, `notify` แจ้งเตือน, `comedy` ตลก, `ambient-hit` เปิดตัว |

The AI and templates use only the built-in sounds.

### 4.6 Built-in sound effects

`/library/sfx/<id>.wav`. "Volume" is the level the clip gets when added.

| id | Label | s | Category | Energy | Volume |
|---|---|---|---|---|---|
| `pop-clean` | ป๊อปใสสั้น (Clean Pop) | 0.19 | text_pop | soft | 0.5 |
| `pop-cute-1` | ป๊อปโน้ตสดใส (Cute Pop Chime) | 0.837 | highlight | medium | 0.45 |
| `pop-cute-2` | ป๊อปฟองนุ่ม (Soft Bubble Pop) | 0.68 | text_pop | soft | 0.45 |
| `tiktok-pop-chime` | ติ๊งป๊อป TikTok (TikTok Pop Chime) | 1.323 | product_reveal | medium | 0.48 |
| `tiktok-sparkle-chime` | วิ้งประกายบิวตี้ (Sparkle Chime) | 0.619 | beauty | soft | 0.45 |
| `tiktok-boom-bling` | บูมวิ้งไวรัล (TikTok Boom Bling) | 1.072 | impact | punchy | 0.48 |
| `ding-crisp` | ติ๊งใสคม (Crisp Ding) | 0.528 | highlight | soft | 0.45 |
| `bell-clear` | กระดิ่งใสชัด (Clear Bell) | 1.271 | highlight | medium | 0.42 |
| `point-bloop` | ปุ๊บชี้จุด (Point Bloop) | 0.9 | comedy | soft | 0.46 |
| `click-soft` | คลิกนุ่ม (Soft Click) | 0.486 | ui | soft | 0.45 |
| `click-ui` | คลิกปุ่มจิ๋ว (Micro UI Tick) | 0.19 | ui | soft | 0.48 |
| `whoosh-snap` | วูบสั้นคม (Snappy Whoosh) | 0.405 | transition | medium | 0.5 |
| `swoosh-fast` | ฟิ้วเร็วปัง (Fast Swoosh) | 0.197 | transition | punchy | 0.48 |
| `swoosh-smooth` | วูบนุ่มลื่น (Smooth Swoosh) | 0.602 | transition | soft | 0.48 |
| `zoom-whoosh` | วูบซูมลึก (Zoom Whoosh) | 1.45 | transition | medium | 0.42 |
| `camera-flash` | ชัตเตอร์แฟลช (Camera Flash) | 1.15 | product_reveal | medium | 0.44 |
| `bass-drop` | เบสดรอปทุ้ม (Sub Bass Drop) | 1.25 | impact | punchy | 0.45 |
| `punch-hit` | ตึ่งกระแทกมุก (Punch Impact) | 0.715 | comedy | punchy | 0.42 |
| `glitch-digital` | กลิตช์สะดุด (Digital Glitch) | 0.95 | comedy | medium | 0.36 |
| `shock-sting` | ช็อกหักมุม (Shock Sting) | 1.4 | impact | punchy | 0.38 |

Older ids still resolve (`SFX_ALIASES`): `pop`→pop-clean, `pop-bubble`→pop-cute-2, `bubble`→pop-cute-2, `ding`→ding-crisp, `sparkle`→tiktok-sparkle-chime, `chime`→tiktok-sparkle-chime, `boom`→tiktok-boom-bling, `tiktok-boom-sparkle`→tiktok-boom-bling, `click`→click-ui, `cash`→bell-clear, `cash-register`→bell-clear, `shutter`→camera-flash, `whoosh`→whoosh-snap, `swoosh`→swoosh-smooth, `swoosh-up`→swoosh-smooth, `riser`→zoom-whoosh, `buzz`→shock-sting, `scratch`→glitch-digital, `vinyl-scratch`→glitch-digital, `boing-funny`→point-bloop, `comic-bonk`→punch-hit, `bruh-fail`→bass-drop, `tung`→punch-hit, `heartbeat`→bass-drop.

### 4.7 Waveform, silence, sound check

`analyzeAudio` decodes uploads to 16 kHz and measures, on the device:

| Result | How |
|---|---|
| Waveform | peak of each 1/50 s |
| Silences | RMS in 20 ms windows; silent when under `clamp(min(floor + 10, speech - 14), -52, -28)` dBFS, where `floor` is the 15th and `speech` the 70th percentile; kept when 0.25 s or longer |
| เสียงเบามาก | peak under -26 dBFS, or `speech` under -36 |
| ไม่มีเสียง | peak under -55 dBFS |

Silences go to the AI, which cuts on them. **There is no button that removes silences by hand**, and the results are not saved in the project.

Not in the web editor at all: voice effects, voice changer, noise reduction, loudness matching, beat detection, voice recording, text to speech, reversing, speed ramps, splitting a video's sound into its own clip, keeping the pitch when speed changes.

---

## 5. Every tool the web editor has

The checklist for the apps. "Where" is the place on a wide screen; when the window is narrower than 56 rem (896 px) or very low, the shelf and the inspector are bottom sheets opened from ไทม์ไลน์, คลัง, ปรับแต่ง. `mod` is Cmd on a Mac and Ctrl elsewhere. Letters are matched by the physical key, so they work with a Thai keyboard layout.

### 5.1 Project and view

| Tool | Where | Changes | Limits | Keys |
|---|---|---|---|---|
| Rename (click the name) | top bar | `project.name` | cannot be undone | |
| สัดส่วนภาพ | top bar, player, project panel | `aspectRatio` | 5 shapes; clips are not moved | |
| พื้นหลัง: เบลอจากคลิป, ดำ, ขาว, สีอื่น | inspector, nothing selected | `background` | blur shows only behind a main clip set to พอดีจอ | |
| ย้อนกลับ | top bar, timeline | history | 120 steps, lost on reload | mod+Z |
| ทำซ้ำ | top bar, timeline | history | | mod+Shift+Z, mod+Y |
| เล่น / หยุด | player | nothing | | Space |
| ถอยหนึ่งเฟรม, ไปข้างหน้าหนึ่งเฟรม | player | playhead | grid of `project.fps` | ←, → |
| ถอย 1 วินาที, ไปข้างหน้า 1 วินาที | keys only | playhead | | Shift+←, Shift+→ |
| ไปรอยตัดก่อนหน้า, ไปรอยตัดถัดไป | keys only | playhead | clip edges and markers | ↑, ↓ |
| ไปต้นคลิป, ไปท้ายคลิป | keys only | playhead | | Home, End |
| แสดงเซฟโซน | player | nothing | 9:16 only, 5 views | |
| ดูเต็มจอ | player | nothing | | mod+Shift+F |
| ซูมออก, ซูมเข้า, slider | timeline | nothing | 8..400 px/s | mod+-, mod+= |
| พอดีจอ | timeline | nothing | | Shift+Z |
| แทร็กหลักชิดกันเอง ไม่เหลือช่องว่าง | timeline | switch, not saved | turning it on does not pack by itself | P |
| ดูดเข้าหาขอบคลิปและหัวอ่าน | timeline | switch, not saved | 8 px | N |
| คีย์ลัดทั้งหมด | top bar | nothing | | ? |
| เรียกน้อง Edity (AI chat) | top bar, when hidden | any clip | costs credits | |
| ส่งออก | top bar | nothing | section 6 | mod+E |

### 5.2 Shelf

| Tool | Where | Changes | Limits |
|---|---|---|---|
| นำเข้า / ลากไฟล์มาวาง | สื่อ | `assets` (and the main row if empty) | video mp4, mov, webm, m4v, mkv; audio mp3, wav, m4a, aac, ogg, flac; images the browser opens. No size limit in the editor |
| Add to the timeline (+) or drag | สื่อ | new clip, 1.14 | |
| Note for the AI (บอก AI ว่าจะวาง … ตรงไหน) | สื่อ, per file | `asset.userPrompt` | pictures and videos |
| แทนที่ด้วยคลิปของฉัน (template slots) | สื่อ, when slots are empty | 7.6 | |
| เพลงประกอบ | เสียง | music clip | search, categories, listen first |
| เสียงเอฟเฟกต์ | เสียง | sfx clip | same |
| ข้อความ | ข้อความ | text clip | 16 presets |
| ซับไตเติล: เพิ่มซับเอง 1 บรรทัด, สไตล์ซับ | ข้อความ | caption clip, or the style of all captions | 4 presets |
| ให้น้อง Edity ถอดเสียงทำซับ | ข้อความ, ซับไตเติล | opens the AI chat | needs sign-in and credits |
| สติกเกอร์ | สติกเกอร์ | sticker clip | 20 emoji |
| เอฟเฟกต์ | เอฟเฟกต์ | effect clip | 7 |
| ทรานสิชัน | ทรานสิชัน | `transition` | 20 with ตัดตรง, in five groups, applied to a cut (see the ops table); each tile can also be dragged onto a cut |
| ฟิลเตอร์ | ฟิลเตอร์ | `filter` | 9; nothing selected = every clip |
| ภาพ AI: คลังภาพฟรี, Gemini, OpenAI | ภาพ AI | image asset and clip | six looks; needs sign-in; AI pictures cost credits; a picture can also replace the one in the selected clip (แทนภาพที่เลือกอยู่) |

### 5.3 Timeline

| Tool | Where | Changes | Limits | Keys |
|---|---|---|---|---|
| เลือกและย้ายคลิป | toolbar | pointer mode | Shift or mod click adds to the selection | A |
| ใบมีด คลิกตรงไหนตัดตรงนั้น | toolbar | pointer mode, then splits | | B |
| Move, trim, change row | drag | `start`, `duration`, `trimStart`, `trackId`, keys | 1.13 | |
| ตัดคลิปที่หัวอ่าน | toolbar, menu | split | 0.03 s from an edge | mod+B, S |
| ตัดทิ้งด้านซ้ายของหัวอ่าน | toolbar, menu | trim start | | Q |
| ตัดทิ้งด้านขวาของหัวอ่าน | toolbar, menu | trim end | | W |
| ลบ | toolbar, menu, panel | removes clips | not on locked rows | Delete, Backspace |
| ทำสำเนา | toolbar, menu, panel | new clips | | mod+D |
| คัดลอก | menu, panel | clipboard, in memory | works on locked rows | mod+C |
| ตัดไปวางที่อื่น | menu | removes, clipboard | | mod+X |
| วางที่หัวอ่าน | menu | new clips | same project's files only | mod+V |
| เลือกทุกชิ้น | keys only | selection | | mod+A |
| เลิกเลือก / วางใบมีด | keys only | selection, pointer mode | | Esc |
| หยุดภาพ 3 วินาทีที่หัวอ่าน | toolbar, menu | asset, split, image clip | video only; always 3 s | |
| กลับด้านซ้ายขวา | toolbar, menu | `flipH` | video, image | |
| หมุน 90 องศา | toolbar, menu | `rotation` to the next multiple of 90, 0..270 | anything with a transform | |
| ครอปภาพ | toolbar, menu | opens ครอป | video, image | |
| ปักหมุดที่หัวอ่าน | toolbar, menu, panel | `markers` | not within 0.02 s of another; double click removes it | M |
| Rename, go to, remove a marker | inspector, nothing selected | `markers` | 40 characters | |
| เพิ่มแถว: ภาพหรือวิดีโอซ้อน, ข้อความ, เสียง, เอฟเฟกต์ | timeline header, menu | `tracks` | | |
| แถวใหม่ (drop above the main row) | while dragging media | `tracks`, clip | | |
| ปิดเสียง, ซ่อน, ล็อก | row header | `muted`, `hidden`, `locked` | | |
| ลบแถวว่าง | row header | `tracks` | empty, and not the main row | |
| Keyframe diamonds | on the clip | `keys` | drag moves every key at that time; arrows move one frame; Delete removes | |

### 5.4 On the picture

| Tool | Changes | Limits |
|---|---|---|
| Drag | `x`, `y`, or a key at the moment the drag began | sticks to the centre within 0.012; not on locked rows |
| Corner handle | `scale` | 0.1..6 |
| Mask outline and its corner | `mask` | centre 0..1, size 0.02..1.5; follows flips |
| Colour picker for the green screen | `chroma.color` | mean of 3 × 3 px of the drawn frame without the key |

Playback stops when a keyed value is grabbed. A video or picture hit test takes the top-most box under the finger.

### 5.5 Inspector

Tabs: video พื้นฐาน, เสียง, ความเร็ว, แอนิเมชัน, ปรับสี · image พื้นฐาน, แอนิเมชัน, ปรับสี · text ข้อความ, แอนิเมชัน · audio เสียง, ความเร็ว · sticker พื้นฐาน, แอนิเมชัน · effect พื้นฐาน.

| Section and controls | Changes | Limits (step) |
|---|---|---|
| **ตำแหน่งและขนาด**: ซ้าย–ขวา, บน–ล่าง | `x`, `y` ◆ | -20..120% (0.5) |
| ขนาด | `scale` ◆ | 0.1..4 (0.01) |
| หมุน, หมุน 90° | `rotation` ◆ | ±180 (1) |
| กลับซ้ายขวา, กลับบนล่าง | `flipH`, `flipV` | video, image |
| ทึบแสง | `opacity` ◆ | 0..100% (1) |
| การเต็มจอ: เต็มจอ (ตัดขอบที่เกิน), พอดีจอ (เห็นทั้งภาพ) | `fit` | |
| ผสมกับชั้นล่าง | `blend` | 9 modes |
| คืนค่าเดิม | x 0.5, y 0.5 (text and stickers keep y), scale 1, rotation 0, their keys removed | opacity is left alone |
| **ครอป**: ตัดซ้าย, ตัดขวา, ตัดบน, ตัดล่าง, 9:16, 4:5, 1:1, 16:9, ไม่ครอป | `crop` | 0..90% for a pair (0.5); the shapes cut both sides evenly and replace the other cuts |
| **กรอบภาพ / PiP** | `frame` | 7; not on the main row |
| **เวลา**: เริ่มที่, ยาว | `start`, `duration` | ยาว at least 0.1; start is fixed on a packed main row |
| **เสียงของคลิป**: ระดับเสียง | `volume` ◆ | 0..200% (1) |
| ค่อย ๆ ดังขึ้น, ค่อย ๆ เบาลง | `fadeIn`, `fadeOut` | 0..5 s (0.1) |
| ปิดเสียง | `muted` | |
| วนซ้ำ, เบาลงตอนพูด | `loop`, `duck` | audio clips |
| **ความเร็ว** | `speed`, `duration`, keys | 0.25..4 (0.05); 0.5 0.75 1 1.25 1.5 2 3 |
| **ตอนเข้าและตอนออก**: เข้า, ออก | `animationIn`, `animationOut` | 27 with ไม่มี; new length 0.32 s, or 0.42 for tracking-in, wave and letter-pop; at least 0.05 |
| **ขยับระหว่างอยู่บนจอ**: แบบ, แรง, รอบต่อวินาที | `motion` | 5..100%, 0.05..3 (0.05) |
| **ทรานสิชันตอนเริ่มคลิป**: แบบ, ยาว | `transition` | 0.1..2 s (0.05) |
| **ซูมตามจังหวะ (คีย์เฟรม)**: วินาทีที่, ซูม (เท่า), จุดเน้น X%, จุดเน้น Y% | `zoom` | scale 1..4; first key 1×, later 1.3×; not within 0.03 s of another |
| **ฟิลเตอร์สำเร็จรูป**, คืนค่าเดิม | `filter` | 9 |
| **แสง**: ความสว่าง, คอนทราสต์ | `brightness`, `contrast` | 0.5..1.6 |
| ส่วนสว่าง, ส่วนมืด | `highlights`, `shadows` | ±1 |
| ซีดจาง, ขอบมืด | `fade`, `vignette` | 0..1 |
| **สี**: ความสด | `saturation` | 0..2 |
| เย็น–อุ่น, เขียว–ชมพู | `temperature`, `tint` | ±1 |
| เฉดสี | `hue` | ±180° (1) |
| **ความคมและเนื้อภาพ**: คมชัด, เกรนฟิล์ม | `sharpen`, `grain` | 0..1 |
| เบลอ | `filter.blur` | 0..20 (0.5) |
| **เส้นโค้งโทน**: คอนทราสต์, สว่างขึ้น, มืดลง, ซีดแบบฟิล์ม, เพิ่มจุด, คืนเส้นตรง | `curve` | 2..8 points, 0.02 apart |
| **ปรับทีละสี**: แดง, เหลือง, เขียว, ฟ้าอมเขียว, น้ำเงิน, ม่วงชมพู × เฉด, ความสด, ความสว่าง | `hsl` | ±1 (เฉด shown as ±30°) |
| **กรีนสกรีน (ลบสีพื้นหลัง)**: เปิดใช้, สีที่ลบ, ดูดสีจากภาพ, ช่วงสีที่ลบ, ขอบนุ่ม, ลดสีสะท้อน | `chroma` | 0..1 |
| **มาสก์ (โชว์เฉพาะบางส่วน)**: ไม่มี, สี่เหลี่ยม, วงรี, ซ้าย–ขวา, บน–ล่าง, กว้าง, สูง, ขอบนุ่ม, กลับด้าน | `mask` | centre 0..100%, size 2..150% |
| **ข้อความ**: text, เน้นคำ, สไตล์ | `text`, `name`, `highlights`, `style`, `role` | |
| **ตัวอักษร**: ฟอนต์, ขนาด, น้ำหนัก, จัดวาง (ชิดซ้าย, กึ่งกลาง, ชิดขวา), กว้างสุด, สีตัวอักษร, สีคำเน้น, ขีดเส้นใต้, โค้ง | `style` | size 20..200 (1), width 30..100%, arc ±60° |
| **ขอบ พื้นหลัง เงา**: ขอบ, สีขอบ, พื้นหลัง, สีพื้น, เงา | `style` | stroke 0..20 (0.5); a new plate is `#ffd6e7` |
| Accent helpers: ใส่ é à ç ñ; เปลี่ยน e' เป็น é | `text` | for foreign product names |
| **สติกเกอร์**: อีโมจิ, ขนาด | `emoji`, `size` | 40..600 |
| **เอฟเฟกต์**: แบบ, ความแรง | `effect`, `intensity` | 0..100% |
| Several selected: ทำสำเนา, คัดลอก, ลบ | clips | no shared sliders |

◆ = can have keyframes: the diamond adds or removes a key at the playhead, arrows go to the previous and next key, a list picks the easing, ล้างคีย์ removes them all.

Curve shapes: คอนทราสต์ (0,0) (.25,.18) (.75,.82) (1,1) · สว่างขึ้น (0,0) (.5,.62) (1,1) · มืดลง (0,0) (.5,.38) (1,1) · ซีดแบบฟิล์ม (0,.08) (.5,.5) (1,.94).

`docs/EDITOR.md` lists what is not built, with reasons. Besides the sound tools in 4.7: cross-dissolve, linked or nested clips, replacing a clip's media, LUT files, background removal, stabilising, tracking, box selection, a rotate handle, a chosen cover frame.

---

## 6. Export

### 6.1 Choices (ส่งออกวิดีโอ)

| Choice | Options | Default |
|---|---|---|
| ความละเอียด | 1080p (full size), 720p (× 2/3, each side rounded to an even number) | 1080p |
| เฟรมเรต | 24, 30, 60 fps | 30 |
| คุณภาพ | สูง (แนะนำสำหรับ TikTok), ไฟล์เล็ก | สูง |

| Shape | 1080p | 720p |
|---|---|---|
| 9:16 | 1080 × 1920 | 720 × 1280 |
| 3:4 | 1080 × 1440 | 720 × 960 |
| 1:1 | 1080 × 1080 | 720 × 720 |
| 4:5 | 1080 × 1350 | 720 × 900 |
| 16:9 | 1920 × 1080 | 1280 × 720 |

Frames: `ceil(length * fps)`, frame i drawn at `t = i / fps`, constant rate, shown for `1 / fps`.

### 6.2 Codecs

| | Normal | If the browser cannot |
|---|---|---|
| File | MP4 | WebM |
| Picture | H.264 (`avc`), a key frame every 2 s | VP9 |
| Sound | AAC, 48 kHz stereo | Opus, also inside MP4 if only AAC is missing |

[native] Write H.264 and AAC in MP4, SDR Rec. 709, key frame every 2 s. Both phones always can.

### 6.3 Quality and size

The web does not ask for a bitrate. It passes `QUALITY_HIGH` or `QUALITY_MEDIUM` to mediabunny 1.66.5, which **first tries constant quality** (a fixed quantiser) and uses a bitrate only where the encoder has no such mode. So file size depends on the footage.

| | สูง | ไฟล์เล็ก |
|---|---|---|
| H.264 quantiser | 22 | 29 |
| VP9 quantiser, Chromium 145 and later (0..255) / older (0..63) | 112 / 28 | 144 / 36 |
| AAC | 192 kbps | 128 kbps |
| Opus, stereo | 130 kbps | 69 kbps |

Fallback H.264 bitrates, worked out from the library's formula `3,000,000 * (W*H / 2,073,600)^0.95 * factor` with factor 2.0368 (high) or 1.0757 (medium). VP9 is 0.6 of these. The frame rate is not in the formula.

| Size | สูง (kbps) | ไฟล์เล็ก (kbps) |
|---|---|---|
| 1080 × 1920, 1920 × 1080 | 6111 | 3227 |
| 1080 × 1440 | 4650 | 2456 |
| 1080 × 1350 | 4373 | 2310 |
| 1080 × 1080 | 3538 | 1869 |
| 720 × 1280, 1280 × 720 | 2829 | 1494 |
| 720 × 960 | 2152 | 1137 |
| 720 × 900 | 2024 | 1069 |
| 720 × 720 | 1638 | 865 |

[unverified] Read from the library's code, not measured on real files. [native] `AVAssetWriter` and `MediaCodec` work best with a bitrate; a quantiser of 22 on phone footage usually needs **more** than the 6 Mbps above, so measure a few web exports before choosing a target.

### 6.4 Watermark

**A normal export never has a watermark, on the free plan or on Pro.** Two other renders do:

| Render | Text | Settings |
|---|---|---|
| Free AI preview, when a user is out of credits | `ตัวอย่างจาก Edity` | first 15 s, × 2/3, 30 fps, ไฟล์เล็ก; the footage is cut to 24 s first |
| Copy of a clip sent to a client to check | free `ตัวอย่างตรวจงาน Edity`, Pro `ตัวอย่างตรวจงาน` | whole clip, `fit: contain`, × 2/3, 30 fps, ไฟล์เล็ก |

Drawn over the finished frame:

```text
size = max(14, round(min(W,H) * 0.04));  font 700 IBM Plex Sans Thai;  alpha 0.26
fill white;  stroke rgba(0,0,0,.6), width max(1.5, .09 size), drawn under the fill
origin at the centre, turned -0.42 rad
stepX = text width + 3.2 size;   stepY = 5.6 size;   far = hypot(W,H)/2 + stepX;   drift = (t * size * .7) % stepX
rows y from -ceil(far/stepY)*stepY to far;  columns x from -ceil(far/stepX)*stepX - drift (+ stepX/2 on odd rows) to far
```

### 6.5 Plan limits

The editor puts **no plan limit on exporting**: no limit on length, size, count or resolution, and no sign-in. Limits start when a file goes to the server (backend `src/lib/plans.ts`; each can be changed by an environment setting, so ask the API rather than build them in):

| | ฟรี | Pro (199 THB a month) |
|---|---|---|
| Storage | 2 GB | 10 GB |
| One video | 250 MB | 500 MB |
| Clips kept in the library | 5 | 300 |
| Saved styles | 1 | 30 |
| Client review links a month | 1 | no limit |
| Scripts a month | 3 | no limit |
| AI credits a month | 0 | 150 |

### 6.6 Name, and what follows

- `<project name or "edity">-<shape with x>-<1080|720>p.<mp4|webm>`, for example `รีวิวคุชชั่น ตัวใหม่-9x16-1080p.mp4`. Studio renders are named `edity-<time in base 36>.<ext>`.
- After a finished export the web counts it, and if the project has `templateId` and the user is signed in, sends `POST /v1/templates/{templateId}/export`. That is what credits the template's maker, so the apps must send it too.
- The user can then save the file to the library (7.5).
- Cancelling stops between frames and leaves no file.

---

## 7. Storage and hand-off

### 7.1 On the device

Everything the editor needs lives in the browser, under names of the account it belongs to (`<owner>` is `guest` or `user:<id>`). For somebody who is signed in, the account keeps a copy (7.7).

| Where | Key | Holds |
|---|---|---|
| localStorage | `edity:project:v2:<owner>` | the project that is open, as JSON. Saved 600 ms after the last change |
| IndexedDB `edity-media:v2:<owner>`, store `blobs` | asset id | the file of every uploaded asset. Deleting a project removes the files nothing else uses |
| the same store | `["project", id]`, `["timeline", id]` | every project of this device: a line for the list, and its timeline (`src/lib/editor/projects.ts`) |
| IndexedDB `edity-park`, store `intake` | `pending` | files picked before signing in; read once, dropped after 30 minutes |
| IndexedDB `edity-images`, store `shelf` | image id | the newest 40 pictures per account from the AI picture page |
| localStorage | `edity:token` | the sign-in token |
| localStorage | `edity.assistant.v1` | position and state of the AI helper |
| localStorage | `edity:editor-image-source` | last picture source chosen |
| localStorage | `edity:gemini-files` | AI upload ids, reused for 46 hours |
| localStorage | `edity:ai-memory` | what the AI remembers about the open project |
| localStorage | `edity:stage` | `off` turns the shader off, for testing |
| sessionStorage | `edity:studio-brief`, `edity:pending-ai-revision` | text handed to the next page, read once |

Opening a stored project (`reviveProject`): every asset with `source: "upload"` gets a new object URL from its stored file. If the file is not there, the asset stays with `url: ""` and its clips stay on the timeline: a **gap**. It is drawn as nothing, makes no sound, and stops the export with the file's name. Never drop a clip because its file is missing: the project would lose it on every other device too. Library and placeholder assets keep the `url` they have.

`thumbnail` is a data URL and is saved with the project locally, so a project with many files can pass the browser's storage limit; the save then fails silently (section 8).

### 7.2 What a stored project looks like in each place

| Place | Uploaded assets' `url` | Left out | Size limit |
|---|---|---|---|
| localStorage | `blob:` URL, dead after the page closes | nothing | browser quota, about 5 million characters [unverified] |
| Clip library, `projectJson` | `""` | `thumbnail`, `gemini` | 1,000,000 characters; bigger ones are not stored, silently |
| Order hand-over, `editableProject` | address of the uploaded file | `thumbnail`, `gemini`, assets no clip uses | 1,500,000 characters, refused with a message |

**There is no version number inside the project.** The `v2` is only in the storage key.

### 7.3 Asset addresses, and what the apps should do

| `source` | `url` on the web | Native |
|---|---|---|
| `upload` | `blob:...` (this page only), `""`, or a stored file's `https` address | Never read a `blob:` address. Keep a table from asset id to local file. If the file is not local and the address is `https`, download it under the same asset id |
| `library`, built in | `/library/music/<id>.wav`, `/library/sfx/<id>.wav` | Ship the 24 files in the app, keyed by `libraryId`. Fallback: put `https://www.edityaicreate.com` in front |
| `library`, online | absolute `https` address | Download and cache by asset id (`lib_<id>`) |
| `placeholder` | a `data:image/jpeg` card, half the output size | Decode it, or draw the card from `slot` (7.6). Compare by `source`, never by picture |

There is no separate `source` for pictures found or drawn by the AI: they are `upload` assets with a `credit`.

[native] Rules that keep files exchangeable:

1. Write the same JSON, field for field. Keep fields you do not know and write them back.
2. Never write a device path (`file://`, `ph://`, `content://`) into `url`. Leave `""` and look the file up by id.
3. Copy picked media into the app's own storage, as the web does. A photo-library reference can disappear or be edited later.
4. Keep the original file name in `name`; exports and hand-overs use it.
5. Fill `width` and `height` with the size **after** the file's rotation flag, as the browser does, and `duration` in seconds.
6. `hasAudio` must be a real answer (is there an audio track), because ducking reads it.

### 7.4 Into the editor

| From | What happens |
|---|---|
| Home or studio, ตัดเอง | A fresh project named after the first file, 9:16, or 3:4 for Lemon8. Footage goes on the main row in the order picked; pictures and overlay clips go to the media bin only |
| AI studio | The compiled project is already in memory; the editor opens it (Appendix B) |
| Template | `compileTemplate`, then the user's files fill the slots in order (7.6). `templateId` is set |
| Clip library, review room | `editClip`: the saved project if **every** file is on this device, else the finished MP4 as one clip. From a review, the client's comments wait in the AI chat box as unsent text |
| Order, buyer's side | `openHandedProject`: downloads every file, stores it, opens the project. Offered after the buyer approves |
| New openings, Lemon8 version | An ordinary project built by `src/lib/clips/variants.ts` |

Opening a template, a library clip or an order's project clears the AI chat and the AI's memory of the old project. Only the order page warns that the project open in the editor will be replaced; the others replace it without asking.

### 7.5 Out of the editor

**Save to the library** (`POST /v1/hub/videos`, signed in). The finished file is uploaded first; then:

```json
{ "...upload fields": "", "title": "up to 100 characters", "source": "edity", "aspectRatio": "9:16",
  "projectJson": { "...": "7.2" }, "parentVideoId": "optional", "variantLabel": "optional" }
```

Lists return `hasProject: true`; `GET /v1/hub/videos/{id}` returns `projectJson`.

**Hand over with an order** (`handoff_project`). Uploaded assets in use go to `<prefix>/orders/<orderId>/<file name>`, then the project is sent as `editableProject`. The server refuses a project whose uploaded assets are not all inside that folder. The creator can send it from the start of the work until after completion. On a private store the buyer gets signed addresses that expire, so download at once; do not save those addresses.

### 7.6 Template slots

`compileTemplate` turns each slot into an image clip on the main row whose asset has `source: "placeholder"` and `slot: { index, label, hint }`.

| Item | Value |
|---|---|
| Asset and clip name | `ช่อง N: <label>` |
| Card | half the output size, JPEG quality 0.86, `#e6f5ff` and `#eef7d6` in turn, dashed border, number, label, hint, `แทนที่ด้วยคลิปของคุณใน Editor` |
| Transition | 0.35 s, not on the first slot |
| Slot motion | `punch-in`: zoom 1 at 0, 1.16 at `min(0.22, d/3)`, focus (0.5, 0.45). `slow-push`: 1 at 0, 1.12 at d |
| Texts | animation in 0.35 s (`pop` if unknown), y: top 0.165, upper 0.27, middle 0.5, lower 0.66, bottom 0.76 |
| Stickers | size 170, pop 0.3 s, corners x 0.2 or 0.8, y 0.2 or 0.7 |
| Sound effects | the sound's own volume, else 0.48 |
| Music | whole length, volume 0.32, loop, duck, fade out 0.8 s |

Filling a slot (`fillSlot`) swaps the image clip for a video clip with the same id of row, start, filter, transition and zoom, `fit: cover`. Footage shorter than the slot is slowed, to 0.5× at most: `speed = max(0.5, footage / slot)`. Footage shorter than half the slot leaves a gap after it. A picture keeps the clip and only changes its asset. Exporting with unfilled slots exports the cards.

### 7.7 Projects in the account

The API is `docs/MOBILE_API.md` 4.22 in the API repo; the web's code is `src/lib/editor/projects.ts` (this device) and `src/lib/editor/cloud.ts` (the account). All three editors follow the same rules.

**What is kept.** The timeline of every project of a signed-in person, by itself. The footage only for a project with "เก็บไฟล์บนคลาวด์" switched on (`keepFiles`), counted in the plan's storage. A guest's projects stay on the device and are not moved into an account by signing in. Every project needs an id of its own (`prj_` and random characters) before it is kept: `prj_initial`, the id of a fresh page, is the same everywhere and must be replaced.

**What a device remembers about each project**

| Field | Meaning |
|---|---|
| `base` | the account's version this device has; 0 = the account has none |
| `changed`, `synced` | time of the last change, and the `changed` that was last sent or received. Different = there is something to send |
| `saveId` | the save under way. Written down **before** it is sent, cleared by its answer |
| `mark` | a hash of the timeline in this row, by the rule for a change below. It tells whether the copy on screen was made from this row |
| `keepFiles`, `stay` | `stay` says why a project only lives here: `plan` (no room for another project), `storage` (no room for its files), `big` (over 3.5 MB of timeline) |

A change is a change of the timeline without `url`, `thumbnail` and `gemini` of its assets. Giving an asset its address back, or drawing its thumbnail, is not one; otherwise two devices answer each other for ever.

**One round**, when the editor or the project list opens, when the app comes back to the front, when the line comes back, and 4 s after the last save:

0. Every call names the account this device's store belongs to (`X-Edity-Account`). 409 `account`: somebody else is signed in by now. Stop, and touch nothing.
1. Send the deletions that were made without a line, each with the version this device had. 409 `conflict`: it was worked on elsewhere since, so it is not deleted and comes back in the list. Then read the whole list.
2. For every project of this device, the one changed last first:
   - the account has another version than `base`, and its `saveId` is ours: the answer to our save got lost. Take the version number, nothing else.
   - the account has another version and nothing changed here: the account's takes its place. On the open project the playhead stays, undo starts again, and one line says which device it came from.
   - the account has another version and this one changed too: this device's work moves to a new id, named "… (สำเนาจากเครื่องนี้)", and the account's takes the old id. When it is open, the editor goes on with the copy, so nothing on screen moves.
   - the account no longer has it (asked by id, 404 `deleted`), nothing changed and it is not open: it is removed here too. When it is open or changed, it stays with `base: 0` and is sent as a new project after the next change.
   - something to send: `PUT`. `stay: "plan"` is tried again only once the list has room.
3. Upload the files in `missing` that are on this device.

A project the account refuses for a reason of its own does not stop the ones after it. Only a lost line, a busy server or a wrong account ends the round.

**Nothing on screen is older than it looks.** The same project can be open twice (two tabs, two windows), and a draft can be older than the stored project (the page closed between the two writes). So the copy on screen, and the draft, remember the `mark` they were made from. Before a save, compare it with the row:

- the same: save.
- another, and the copy on screen was not changed: the stored one is newer. Show it.
- none, and the copy on screen was not changed: it was deleted in another window. Leave it on screen and write nothing; the next change makes it a project again.
- another, and it was changed: both were worked on. The copy on screen goes on under a new id, "… (สำเนาจากเครื่องนี้)".

A row is never overwritten by a copy that was not made from it. That holds for a snapshot too: the project of a finished clip (`projectJson`), of an AI edit that waits, or one handed over with an order. When the stored project with that id has changed since, the snapshot opens as a new project named "… (รุ่นที่บันทึกไว้)", and the stored one stays as it is. Opened again, it finds that same copy as long as nobody changed it. An AI edit goes on with the stored project when that still has every file the request is about; otherwise the request moves to the copy.

**Deleting.** The project goes from this device and, with its version, from the account. Files that only it uses go too, but never the footage of clips in the video library (`inClips` in the answer), and not before that answer is here.

While น้อง Edity is at work on the open project it is not replaced or renamed; the next round does that.

**Opening a project of another device.** The timeline opens at once with its gaps. Files the account has are then read, those used first on the timeline first, in pieces of 8 MB by `Range`, so a lost line costs one piece and no answer takes the server longer than it may. Each file is stored under the asset's own id. Phones wait for Wi-Fi unless the person allows mobile data, for uploads and for these downloads.

**Filling a gap by hand.** The person picks the original on this device. It is accepted when it is the same kind and the length is within 0.5 s (a picture: the same width and height), and takes the place of the missing file under the same asset id.

**Words for the list**: อยู่ในเครื่องนี้, กำลังซิงก์, ซิงก์แล้ว, กำลังอัปโหลดไฟล์ 40%, กำลังโหลดไฟล์ 40%, รอ Wi-Fi, อยู่ในเครื่องนี้ รอเชื่อมต่อ, ไฟล์ยังไม่ครบ ขาด 2 ไฟล์, ซิงก์แล้ว แต่พื้นที่ไม่พอเก็บไฟล์, อยู่ในเครื่องนี้ บัญชีเก็บครบ 10 โปรเจกต์แล้ว, and ตัดล่าสุดบน iPhone for one that is only in the account.

---

## 8. Differences between preview and export, and bugs

Found by reading; none of them was changed. "Native" says what the apps should do so that all three still agree.

### 8.1 Preview and export differ

| # | What | Preview | Export | Native |
|---|---|---|---|---|
| 1 | Ducking | ×0.35, at once | ×0.32, ramps of 0.15 s, gaps under 0.45 s joined | follow the export in both |
| 2 | Volume over 100% | capped at 100% | up to 200% | export |
| 3 | Limiter and 12 ms micro-fades | none | yes. A comment in `export.ts` calls the two mixes equal; they are not | export |
| 4 | Fades longer together than the clip | both applied, multiplied | fade out is skipped, so the sound stops dead | fix in all three: shorten both in proportion |
| 5 | Frame rate | draws at the screen's rate, at any time | at 24, 30 or 60. `project.fps` is ignored by the dialog | offer the same choice |
| 6 | Source detail | full frames | decoded at no more than 1.25× the size that covers the frame, so a deep zoom (over 1.25×) is softer than in the preview | decode at full size when the clip is zoomed |
| 7 | Small blurs | canvas is as small as the player, so a blur at or under 0.3 px disappears earlier, and the 20 px edge of the blurred background is wider in proportion | full size | scale every constant by k |
| 8 | Shader lost (WebGL context) | the clip is drawn without curve, mask, green screen and so on | the export stops with an error | not applicable |
| 9 | Grain | pattern differs with the output size and the graphics chip | | match the look only |

### 8.2 Behaviour that surprises

| # | What | Consequence |
|---|---|---|
| 10 | Older app builds draw transitions one-sided (2.6) | The web since 2026-12-19, and the apps from branch `feat/editor-capcut`, draw the outgoing clip under the incoming one. An app build released before that draws the incoming clip alone, so `fade` there dips to the background colour, and the eleven newer types are a straight cut |
| 11 | `flash` and `dip-black` cover the whole frame | also when the clip is a small overlay |
| 12 | Effect rows change the text | because they sit above it |
| 13 | A hidden row still sounds | hide and mute are separate |
| 14 | Packing the main row does not move other rows | captions drift from the speech after a manual cut |
| 15 | A new overlay row goes **under** the overlay rows already there; a new text row goes **above** the text rows already there | `insertTrack` |
| 16 | ฟิลเตอร์ with nothing selected changes every clip, and a preset wipes highlights, shadows, sharpen, grain, curve and colour families | undo brings them back |
| 17 | Frames do nothing on the main row; temperature, tint, fade and vignette do nothing on framed clips | the inspector still shows those sliders |
| 18 | Ducking treats a video with any audio track as speech for its whole length | music stays low under silent-but-recorded footage |
| 19 | `hasAudio` missing | the clip is mixed, but does not duck the music |
| 20 | Pitch follows speed | stated in the inspector; intended |
| 21 | `tracking-in` re-wraps long lines while it runs (3.5) | lines can jump |
| 22 | Half-transparent plates overlap between lines (3.4) | darker bands |
| 23 | A frame's shadow grows as the picture gets smaller (2.8) | |
| 24 | Stickers use the device's own emoji | another look on each system |
| 25 | Constant-quality encoding first (6.3) | file size cannot be predicted |

### 8.3 Bugs

| # | Bug | Where |
|---|---|---|
| 26 | Trimming the start of an **image** clip does not move its zoom keys; a video's do move | `trimClip` in `ops.ts` |
| 27 | Splitting, or trimming the start of a video, drops the zoom keys before the cut instead of keeping the value there. A clip zoomed to 1.16 that is cut after its last key has **no** keys on the right half, and jumps back to 1×. Property keys do not have this problem | `splitClip`, `trimClip` in `ops.ts` |
| 28 | หยุดภาพ leaves out zoom, frame and motion, so a zoomed clip jumps back to 1× when it freezes | `insertFreeze` in `ops.ts` |
| 29 | Typing a length (ยาว) can pass the end of the file; the last picture stays and the sound ends | `Inspector.tsx` |
| 30 | A new clip can land on a locked row, or on a row of another kind, when that row is asked for and is free | `findTrackFor` in `ops.ts` |
| 31 | Tone overlays (temperature, tint, fade, vignette) paint the clip's whole rectangle, so a see-through PNG gets a tinted box | `drawTone` in `render.ts` |
| 32 | The selection box ignores zoom and animated rotation | `hitBoxes` in `render.ts` |
| 33 | Highlights cannot contain a comma in the inspector and are missed across a line break | `Inspector.tsx`, `render.ts` |
| 34 | A failed save (storage full) is silent, while the top bar says บันทึกในเครื่องแล้ว | `saveProject` in `persist.ts` |
| 35 | Fixed 2026-12-18: files that are gone leave a gap to fill, their clips stay (7.7) | `reviveProject` |
| 36 | `docs/EDITOR.md` says volume goes to 150%; the code allows 200% | docs |
| 37 | The watermark asks for `IBM Plex Sans Thai`, but on this branch the page loads only the eight video fonts (`src/app/fonts.ts`). Unless that font is installed on the computer, the watermark is drawn in the browser's default font. Noto Sans Thai is the likely intent | `drawWatermark` in `export.ts` |
| 38 | [unverified] Safari support for the canvas `filter` and `letterSpacing` properties is recent or missing in older versions; filters and letter spacing would then be lost in preview and export | `render.ts` |

### 8.4 How to prove the apps match

[native] Export `project`s like the one in 1.11 from the web at 1080p, take the frames at fixed times as PNG before encoding, and compare them with the app's renderer at the same times. One project per family is enough: text presets, animations at p = 0.25 and 0.6, filters, stage tools, frames, blends, effects. Compare with a tolerance (for example a mean difference under 2 of 255), not pixel for pixel: text rasterising and blur differ between systems. Use Appendix A for unit tests of the pure functions.

---

## Appendix A: test values

Printed by the web functions on 2026-12-15, for W = 1080, H = 1920, rounded to 4 places. Fields not shown are neutral.

**Easing**

| p | 0.1 | 0.25 | 0.5 | 0.75 | 0.9 |
|---|---|---|---|---|---|
| easeOut | 0.271 | 0.5781 | 0.875 | 0.9844 | 0.999 |
| in-out | 0.004 | 0.0625 | 0.5 | 0.9375 | 0.996 |
| easeOutBack | 0.4088 | 0.8174 | 1.0877 | 1.0641 | 1.0143 |
| easeOutBounce | 0.0756 | 0.4727 | 0.7656 | 0.9727 | 0.9881 |

**Animations, transitions, motion.** `in` and `out` at progress p; transitions at p; motion with its default amount and speed, 1.3 s into the clip.

```text
in 0.25 fade {"alpha":0.5781}
in 0.25 pop {"alpha":0.75,"scale":0.8722}
in 0.25 letter-pop {"letterPop":0.25}
in 0.25 word-pop {"wordPop":0.25}
in 0.25 wave {"wave":0.25}
in 0.25 elastic {"scale":0.9159}
in 0.25 stamp {"scale":1.1866,"blur":1.6228}
in 0.25 scale-bounce {"scale":0.5781,"scaleX":1.12,"scaleY":0.916}
in 0.25 tracking-in {"alpha":0.7227,"extraTracking":14.3438}
in 0.25 rise-blur {"alpha":0.7516,"dy":52.65,"blur":5.9063}
in 0.25 blur-in {"alpha":0.8094,"scale":1.0338,"blur":9.2813}
in 0.25 typewriter {"reveal":0.25}
in 0.25 slide-up {"alpha":0.5781,"dy":97.2}
in 0.25 slide-down {"alpha":0.5781,"dy":-97.2}
in 0.25 slide-left {"alpha":0.5781,"dx":113.9063}
in 0.25 slide-right {"alpha":0.5781,"dx":-113.9063}
in 0.25 zoom-in {"alpha":0.5781,"scale":0.8313}
in 0.25 zoom-out {"alpha":0.5781,"scale":1.1687}
in 0.25 bounce {"scale":1.2079}
in 0.25 wipe {"wipe":0.5781}
in 0.25 split-in {"alpha":0.8094,"split":0.5781}
in 0.25 flip-in {"alpha":0.6,"dy":24.3,"scaleY":0.5781}
in 0.25 swing {"rot":6.3033,"scale":0.9409}
in 0.25 drop {"dy":-162}
in 0.25 glitch-in {"alpha":0.55,"dx":-9.5617,"dy":-11.3445,"glitch":0.75}
in 0.25 shake-in {"rot":-2.3865,"dx":-14.8917}
in 0.6 fade {"alpha":0.936}
in 0.6 pop {"scale":1.0695}
in 0.6 letter-pop {"letterPop":0.6}
in 0.6 word-pop {"wordPop":0.6}
in 0.6 wave {"wave":0.6}
in 0.6 elastic {"scale":0.9811}
in 0.6 stamp {"scale":0.9726}
in 0.6 scale-bounce {"scale":0.818,"scaleX":0.9624,"scaleY":1.0263}
in 0.6 tracking-in {"extraTracking":2.176}
in 0.6 rise-blur {"dy":7.9872,"blur":0.896}
in 0.6 blur-in {"scale":1.0051,"blur":1.408}
in 0.6 typewriter {"reveal":0.6}
in 0.6 slide-up {"alpha":0.936,"dy":14.7456}
in 0.6 slide-down {"alpha":0.936,"dy":-14.7456}
in 0.6 slide-left {"alpha":0.936,"dx":17.28}
in 0.6 slide-right {"alpha":0.936,"dx":-17.28}
in 0.6 zoom-in {"alpha":0.936,"scale":0.9744}
in 0.6 zoom-out {"alpha":0.936,"scale":1.0256}
in 0.6 bounce {"scale":0.88}
in 0.6 wipe {"wipe":0.936}
in 0.6 split-in {"split":0.936}
in 0.6 flip-in {"dy":3.6864,"scaleY":0.936}
in 0.6 swing {"rot":-0.9516,"scale":0.991}
in 0.6 drop {"dy":-69.888}
in 0.6 glitch-in {"dx":-4.769,"dy":-6.0105,"glitch":0.4}
in 0.6 shake-in {}
out 0.25 fade {"alpha":0.5781}
out 0.25 pop {"alpha":0.75,"scale":0.7891}
out 0.25 letter-pop {"alpha":0.5781}
out 0.25 word-pop {"alpha":0.5781}
out 0.25 wave {"alpha":0.5781}
out 0.25 elastic {"scale":0.7469}
out 0.25 stamp {"alpha":0.5781,"scale":1.2109}
out 0.25 scale-bounce {"alpha":0.5781,"scale":0.7469}
out 0.25 tracking-in {"alpha":0.5781,"extraTracking":7.5938}
out 0.25 rise-blur {"alpha":0.7516,"dy":-52.65,"blur":5.9063}
out 0.25 blur-in {"alpha":0.8094,"blur":9.2813}
out 0.25 typewriter {"alpha":0.5781}
out 0.25 slide-up {"alpha":0.5781,"dy":-97.2}
out 0.25 slide-down {"alpha":0.5781,"dy":97.2}
out 0.25 slide-left {"alpha":0.5781,"dx":-113.9063}
out 0.25 slide-right {"alpha":0.5781,"dx":113.9063}
out 0.25 zoom-in {"alpha":0.5781,"scale":0.8313}
out 0.25 zoom-out {"alpha":0.5781,"scale":1.1687}
out 0.25 bounce {"scale":1.2079}
out 0.25 wipe {"wipe":0.5781}
out 0.25 split-in {"alpha":0.8094,"split":0.5781}
out 0.25 flip-in {"alpha":0.6,"dy":-24.3,"scaleY":0.5781}
out 0.25 swing {"alpha":0.5781,"rot":5.9063}
out 0.25 drop {"alpha":0.5781,"dy":64.8}
out 0.25 glitch-in {"alpha":0.5781,"dx":6.0087}
out 0.25 shake-in {"rot":-2.3865,"dx":-14.8917}
out 0.6 fade {"alpha":0.936}
out 0.6 pop {"scale":0.968}
out 0.6 letter-pop {"alpha":0.936}
out 0.6 word-pop {"alpha":0.936}
out 0.6 wave {"alpha":0.936}
out 0.6 elastic {"scale":0.9616}
out 0.6 stamp {"alpha":0.936,"scale":1.032}
out 0.6 scale-bounce {"alpha":0.936,"scale":0.9616}
out 0.6 tracking-in {"alpha":0.936,"extraTracking":1.152}
out 0.6 rise-blur {"dy":-7.9872,"blur":0.896}
out 0.6 blur-in {"blur":1.408}
out 0.6 typewriter {"alpha":0.936}
out 0.6 slide-up {"alpha":0.936,"dy":-14.7456}
out 0.6 slide-down {"alpha":0.936,"dy":14.7456}
out 0.6 slide-left {"alpha":0.936,"dx":-17.28}
out 0.6 slide-right {"alpha":0.936,"dx":17.28}
out 0.6 zoom-in {"alpha":0.936,"scale":0.9744}
out 0.6 zoom-out {"alpha":0.936,"scale":1.0256}
out 0.6 bounce {"scale":0.88}
out 0.6 wipe {"wipe":0.936}
out 0.6 split-in {"split":0.936}
out 0.6 flip-in {"dy":-3.6864,"scaleY":0.936}
out 0.6 swing {"alpha":0.936,"rot":0.896}
out 0.6 drop {"alpha":0.936,"dy":9.8304}
out 0.6 glitch-in {"alpha":0.936,"dx":2.9646}
out 0.6 shake-in {}
transitions
0.25 fade {"alpha":0.0625}
0.25 dip-black {"dark":0.9375}
0.25 flash {"flash":0.5625}
0.25 zoom {"scale":1.1477,"blur":10.5}
0.25 slide-left {"dx":455.625}
0.25 slide-up {"dy":810}
0.25 whip {"dx":227.8125,"blur":19.5}
0.25 blur {"blur":22.5}
0.6 fade {"alpha":0.744}
0.6 dip-black {"dark":0.256}
0.6 flash {"flash":0.16}
0.6 zoom {"scale":1.0224,"blur":5.6}
0.6 slide-left {"dx":69.12}
0.6 slide-up {"dy":122.88}
0.6 whip {"dx":34.56,"blur":10.4}
0.6 blur {"blur":12}
motion lt=1.3 defaults
float {"dy":-9.1814}
sway {"rot":-3.0942}
pulse {"scale":1.02}
heartbeat {"scale":1.024}
wiggle {"rot":-1.8492,"dx":1.009}
jitter {"rot":0.143,"dx":-0.1759,"dy":1.5445}
spin {"rot":16.848}
```

**Keys, curve, noise**

| Input | Output |
|---|---|
| Zoom keys `(t 0, scale 1, x .5, y .5)`, `(t .22, scale 1.16, x .5, y .45)` at 0.11 | scale 1.08, x 0.5, y 0.475 |
| Property keys `(t 0, v .5, in-out)`, `(t 1, v .7)`, `(t 2, v .2, out)` at -1, 0, 0.25, 0.5, 1, 1.5, 3 | 0.5, 0.5, 0.5125, 0.6, 0.7, 0.45, 0.2 |
| Curve คอนทราสต์ at 16, 64, 128, 192, 240 | 11, 46, 128, 210, 245 |
| `N(31 * 0.5)` (shake, 2.11) | 0.8559 |
| Torn-edge source seeded with `clp_a1b2c3d4`: rnd(0), rnd(1) | 0.3395, 0.4099 |

**Timeline.** A: start 0, duration 4, trimStart 2, speed 1.5, fadeIn 0.5, fadeOut 0.5, transition fade, in pop, out fade, zoom keys at 0 and 3, x keys at 0 and 2. B: start 4, duration 2. Both on the main row; A's file is 10 s long.

| Operation | Result |
|---|---|
| Split A at 1 | A: duration 1, fadeOut 0, zoom [0], x [0, 2], transition and in kept, no out. New: start 1, duration 3, trimStart 3.5, fadeIn 0, fadeOut 0.5, out fade, zoom [2], x [-1, 1] |
| Trim A's start to 1, then pack | A: start 0, duration 3, trimStart 3.5, zoom [2], x [-1, 1]. B: start 3 |
| Trim A's end to 99 | A: duration 5.3333 (8 s of footage left at 1.5×) |
| A's speed to 3, then pack | A: duration 2, zoom [0, 1.5], x [0, 1]. B: start 2 |
| Duplicate A | copy at 4, B at 8 |
| Remove A, then pack | B: start 0 |
| Insert C (2 s) on the main row at 1 | A at 0, C at 4, B at 6 |

Rows created by adding, in this order, a text, an image, a sound, an effect, then a second of the first three at the same time, give from the top: `เอฟเฟกต์`, `ข้อความ 2`, `ข้อความ`, `ซ้อนภาพ`, `ซ้อนภาพ 2`, the main row, `เสียง`, `เสียง 2`.

---

## Appendix B: what the AI writes

The AI never writes a project. It writes an `EditScript`, and `compileScript` turns that into the **same project model** with the same `ops`. The apps get the compiled project and need no special case for it. This appendix says which values to expect, and what to keep in mind when the apps let the user edit an AI cut.

### B.1 Mark and rebuild

- Every clip the AI makes has `aiNote` (the reason, in Thai; a main clip without one gets `ช่วงที่ AI เลือกเก็บไว้`).
- A new AI cut **removes every clip with `aiNote` and everything on the main row**, then builds again. Clips the user added on other rows stay, at their old times.
- It ends with `pruneTracks`.
- Chat changes (`applyPatches` in `src/lib/ai/revise.ts`) edit the open project in place, as one undo step. They may write values the inspector's sliders cannot: text size 16..260, weight 300..900 (300 and 900 are not loaded, so the nearest weight is drawn), stroke 0..24, arc ±300. Read them as they are; do not clamp to the slider's range when opening a project.

### B.2 Input

```ts
interface EditScript { version: 1; summary: string; aspectRatio: AspectRatio; filterPreset: string;
  sourceVolume: number;              // 0..2
  voice?: string;                    // a voice on all the speech: high | low | robot | phone | echo
  segments: { assetId; from; to; speed /* 0.5..3 */; transition; why;
              speedCurve?; reverse?; stabilize? /* 1..3 */ }[];             // seconds in the file
  ops: PlanOp[] }                    // tool: text | captions | sfx | music | zoom | sticker | effect | image | overlay | move
```

(Shortened; the full types are in `src/lib/ai/contracts.ts`.) An op's times are in the footage (`timeRef: "source"`), on the timeline, or counted back from the end. Op positions are in percent, 0..100.

### B.3 Output

| Thing | Values |
|---|---|
| Main clips | `fit: cover`, speed 0.5..3, volume `sourceVolume`, the chosen filter preset. Edges move to a nearby silence or the end of a sentence. Transition 0.35 s, except `flash` 0.25, `shake`, `whip`, `zoom`, `zoom-out` 0.3, `fade`, `blur`, `dip-white` 0.4, `dip-black` 0.5, and never more than half the clip |
| Footage wider than the frame | `transform.x` set, or `keys.x` that slide the window to keep the subject in view (0.5 s, `in-out`) |
| Zoom | 4 zoom keys per use: 1 → scale → scale → 1, scale 1.02..2 (1.2), ramps `min(0.18, length/3)` |
| Text | a preset (default `kol-note`), then changes to font, size (20..220), colours, underline, arc (±120), tilt (±20). Position names: top 0.17, upper 0.26, center 0.5, lower 0.67, bottom 0.7 |
| Text in | `editorial-title`, `editorial-tag`, `kol-card`: fade 0.22. `kol-note`, `kol-list`: fade 0.16. `kol-aside`, `kol-hook-yellow`, `keyword-pop`, `verdict-yes`, `verdict-no`: pop 0.16. `caption-punchy`: pop 0.12. `corner-tag` and other captions: none. Others: fade 0.2. A chosen animation: 0.18 to 0.95 s by type |
| Text out | fade 0.14; captions none; a chosen one 0.18 |
| Notes | `#...` in pink `#ff4d88` with a white 4 px stroke; `(...)` and starred `*...*` in yellow `#ffe34d`. `kol-aside` leans 3° left and right in turn |
| Captions | one clip per piece of at most 14 characters (8..40), cut at word boundaries, time shared by length; y 0.64 or higher up when that spot is taken |
| Sound effects | volume given (0..0.65), else `min(0.42, 0.85 × its own volume)`; fadeIn 0.006, fadeOut `min(0.05, 0.2 × length)`; at least 0.38 s apart; the four whooshes start 0.08 s early |
| Music | volume 0.12 (0..0.4), loop, duck, fadeIn 0.4, fadeOut 1.2 |
| Sticker | size 170 (60..400), tilt ±25, pop 0.3 s in, `wiggle` at 0.25 |
| Found or drawn picture | `fit: contain`, about 0.34 of the frame's width, frame `outline` or `shadow`, `float` at 0.22, in 0.35 s, out 0.2 s |
| User's own picture | by layout. Width: full 1, center 0.56, packshot 0.6, pip 0.42, side 0.34, sticker 0.22. Seconds: 2.6, 2, 6, 3, 3, 2.5. `packshot` holds in the middle, then glides to a corner with `keys.x`, `keys.y` and `keys.scale` over 0.4 s (`in-out`) |
| Second video | on an overlay row, muted unless asked (then 0.65), at most 8 s. `cutaway`: full frame, fade 0.2. `split`: width 0.92 at y 0.28, `rounded`. `pip`: width 0.42 (0.28..0.54), `rounded`, slides in 0.32 s |
| Effect | intensity 0.7 (0..1), at least 0.15 s |
| Move (`tool: "move"`) | `technique` `punch-in`, `punch-out`, `slow-zoom`, `reframe`: the editor's own one-press techniques (`applyTechnique`), written as `keys` on the main clip under that moment, strength 0..2, 0.2..1.2 s, held to the end of the clip. `motionBlur` 0..1 goes on that clip. `parallax` makes the pair of 1.15 |
| Segment `speedCurve` | one of the six ready-made shapes on the clip; the segment's `speed` becomes the shape's average. Dropped on a segment shorter than 1.2 s |
| Segment `reverse`, `stabilize`; script `voice`; music `beats: true` | written as `todo` on the clip (1.15): the device makes them after the cut is on the timeline |
| Second video with `cutout: true` | `cutout` on that clip (not on a `cutaway`, which fills the frame) |

Afterwards every text, sticker and picture the AI added is moved inside the platform's safe area (2.13), unless it has x or y keys, is meant to fill the frame, or is a video. Moving is all it does; sizes do not change.

The AI uses **none** of these: the shader tools (2.10), blend modes, flips, crop, rotation, free keyframes other than the moves above, per-clip colour, freeze frame, replace media, volume keys, markers, online sounds. Chat changes can also set `speedCurve`, `reverse`, `stabilize`, `motionBlur`, `cutout`, `voice` and `beats` on clips that are already there. [native] An app that has not built those yet can still show every AI cut correctly, except for what a user added on the web afterwards.

[native] The least an app needs before AI cuts look right: the main row with trims, speed, cover fit and crop; zoom keys; `keys` on x, y and scale; the 9 transitions; all text presets with strokes, plates and highlights; the animations in B.3 (and the other ones, since the AI may choose any of the 27); pictures with frames; stickers; motion; effects; filter presets; music with loop and duck; sound effects.
