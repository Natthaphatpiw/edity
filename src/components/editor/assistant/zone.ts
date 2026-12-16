/**
 * Where the helper may stand in the editor: below the top bar (so never over the export
 * button) and above the player's controls and the timeline (so never over those either).
 * Measured from the page, with safe guesses when the layout cannot be read.
 */

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const PAD = 8;
/** extra room at the top and the right for the put-away button that hangs off the helper's corner */
const CORNER = 8;

/** the editor's rows, found from an element rendered inside the editor's root */
function rows(inside: Element | null) {
  const root = inside?.parentElement ?? null;
  const header = root?.querySelector(":scope > header") ?? null;
  const band = header?.nextElementSibling ?? null;
  return { header, band };
}

/** the box the helper's top-left corner may be in, for a helper of this size */
export function zone(inside: Element | null, w: number, h: number): Box {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const { header, band } = rows(inside);
  const top = (header?.getBoundingClientRect().bottom ?? 48) + PAD + CORNER;
  let floor = band?.getBoundingClientRect().bottom ?? vh - 300;
  // the player keeps its play controls in a row under the picture: stand above that row too
  const stage = band?.querySelector("canvas")?.parentElement?.parentElement?.getBoundingClientRect();
  if (stage && floor - stage.bottom > 0 && floor - stage.bottom <= 72) floor = stage.bottom;
  const bottom = Math.max(top, Math.min(floor, vh) - h - 2);
  // the player may be a column of its own (a phone held sideways); the timeline beside it stays clear
  const edge = Math.min(vw, band?.getBoundingClientRect().right ?? vw);
  return { left: PAD, top, right: Math.max(PAD, edge - w - PAD - CORNER), bottom };
}

export const clamp = (p: { x: number; y: number }, b: Box) => ({ x: Math.min(b.right, Math.max(b.left, p.x)), y: Math.min(b.bottom, Math.max(b.top, p.y)) });

/** the helper's usual corner: the lower right of the preview, beside the picture and above its play controls */
export function home(inside: Element | null, w: number, h: number, stretch = 0) {
  const b = zone(inside, w, h);
  const { band } = rows(inside);
  const canvas = band?.querySelector("canvas") ?? null;
  let column: Element | null = canvas;
  while (column && column.parentElement !== band) column = column.parentElement;
  const r = column?.getBoundingClientRect();
  // the ground beside the picture, when it is wide enough to stand on: in the middle of it, so the picture stays whole
  const side = beside(canvas, r);
  if (r && side >= w && r.right <= window.innerWidth) return clamp({ x: r.right - side + (side - w) / 2, y: r.bottom - h - 64 }, b);
  // `stretch` is how far it wanders either way: leave that much room so it stays beside the picture
  if (r && r.width > w * 3 + stretch * 2) return clamp({ x: r.right - w - 16 - stretch, y: r.bottom - h - 64 }, b);
  // a narrow player between two side panels (an opened foldable): stay beside the picture, off the panels
  if (r && r.width > w * 2 && r.right < window.innerWidth - w) return clamp({ x: r.right - w - CORNER, y: r.bottom - h - 64 }, b);
  return clamp({ x: b.right - 12, y: b.bottom - 8 }, b);
}

/** free ground between the picture's right edge and the player's */
const beside = (canvas: Element | null, column: DOMRect | undefined) => (canvas && column ? column.right - canvas.getBoundingClientRect().right : 0);

/** how far it may wander from its spot without stepping onto a side panel or the picture; 0 keeps it still */
export function roam(inside: Element | null, stretch: number, w = 0) {
  const { band } = rows(inside);
  const canvas = band?.querySelector("canvas") ?? null;
  let column: Element | null = canvas;
  while (column && column.parentElement !== band) column = column.parentElement;
  const r = column?.getBoundingClientRect();
  const side = beside(canvas, r);
  if (side >= w) return Math.max(0, Math.min(stretch, (side - w) / 2 - 8));
  return r && r.right < window.innerWidth - 8 && r.width < 420 ? 0 : stretch;
}

/** keep a window whole on screen, above `inset` px at the bottom; one taller or wider than the page is pinned to its top-left */
export function clampWindow(p: { x: number; y: number }, w: number, h: number, inset = 0) {
  const vw = window.innerWidth;
  const vh = window.innerHeight - inset;
  return { x: Math.max(PAD, Math.min(vw - w - PAD, p.x)), y: Math.max(PAD, Math.min(vh - h - PAD, p.y)) };
}

/** the editor's own bar along the bottom of a narrow screen, when it is showing */
export function dock(inside: Element | null) {
  const nav = inside?.parentElement?.querySelector(":scope > nav") ?? null;
  return nav && getComputedStyle(nav).display !== "none" ? nav : null;
}

/** the library and the inspector: side columns on a wide screen, sheets over the lower page on a narrow one */
export function panels(inside: Element | null) {
  const { band } = rows(inside);
  return band ? Array.from(band.querySelectorAll(":scope > aside")) : [];
}

/** true while one of them is open as a sheet */
export const sheetOpen = (els: Element[]) =>
  els.some((el) => {
    const s = getComputedStyle(el);
    return s.position === "fixed" && s.display !== "none";
  });
