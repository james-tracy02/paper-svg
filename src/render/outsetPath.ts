import paper from "paper";
import svgpath from "svgpath";
import { PaperOffset } from "paperjs-offset";

let initialized = false;

/**
 * Lazily initialize paper.js with a headless canvas.
 * Must be called before any paper.Path construction.
 */
export const ensureSetup = () => {
  if (initialized) return;
  paper.setup(new paper.Size(1, 1));
  initialized = true;
};

/**
 * `d` in absolute coordinates, with every closed subpath ending exactly where it starts. paper.js writes paths as
 * relative steps rounded to a few decimals, and the rounding adds up to a gap of about 1e-5 that `z` then closes with
 * a line of its own, pointing anywhere. Chromium's merge of a clip-path's shapes trips over that line at some
 * transforms and drops most of the clip (a thigh's shadow vanishing in one pose).
 */
export const closeExactly = (d: string): string => {
  const path = svgpath(d).abs();
  let start = { x: 0, y: 0 };
  let drawn = -1;
  const ends = new Map<number, { x: number; y: number }>();
  path.iterate((segment, index, x, y) => {
    const command = segment[0];
    if (command === "M") start = { x: segment[1], y: segment[2] };
    else if (command !== "Z") drawn = index;
    else if (drawn === index - 1 && Math.hypot(x - start.x, y - start.y) < CLOSING_GAP) ends.set(drawn, start);
  });
  path.iterate((segment, index) => {
    const end = ends.get(index);
    if (!end) return;
    if (segment[0] === "H" || segment[0] === "V") return [["L", end.x, end.y]];
    return [[...segment.slice(0, -2), end.x, end.y] as typeof segment];
  });
  return path.toString();
};

/** The widest gap closeExactly takes for rounding: far over what paper.js leaves, far under any drawn edge. */
const CLOSING_GAP = 1e-3;

/** Small extra padding beyond the stroke to avoid sub-pixel aliasing gaps. */
const CLIP_OUTSET = 0.2;

/** Cache keyed by `d` + outset amount. */
const cache = new Map<string, string>();

/**
 * Expand an SVG path-data string outward by `amount` units (defaults to CLIP_OUTSET).
 * Results are cached so repeated calls with the same `d` + amount are free.
 * Returns the original `d` unchanged if offsetting fails or produces
 * an empty result (e.g. self-intersecting offset on tiny paths).
 */
/**
 * Offsets an SVG path-data string by `amount` units: out when positive, in when negative. Undefined when offsetting
 * fails. Uncached; see outsetPathData.
 */
export const offsetPathData = (d: string, amount: number): { d: string; bounds: paper.Rectangle; source: paper.Rectangle } | undefined => {
  try {
    ensureSetup();
    const src = new paper.CompoundPath(d);
    // PaperOffset grows a clockwise outline and shrinks a counter-clockwise one, so make outer outlines clockwise
    // (holes counter-clockwise, so they shrink) whichever way the path was drawn.
    src.reorient(false, true);
    const source = src.bounds;
    const result = PaperOffset.offset(src, amount, { join: "round" });
    src.remove();
    if (!result) return undefined;
    const out = { d: result.pathData, bounds: result.bounds, source };
    result.remove();
    return out.d ? out : undefined;
  } catch {
    return undefined;
  }
};

/**
 * Expand an SVG path-data string outward by `amount` units (defaults to CLIP_OUTSET).
 * Results are cached so repeated calls with the same `d` + amount are free.
 * Returns the original `d` unchanged if offsetting fails or produces
 * an empty result (e.g. self-intersecting offset on tiny paths).
 */
export const outsetPathData = (d: string, amount: number = CLIP_OUTSET): string => {
  const key = `${amount}:${d}`;
  const cached = cache.get(key);
  if (cached !== undefined) return cached;
  const offset = offsetPathData(d, amount);
  const out = offset ? closeExactly(offset.d) : d;
  cache.set(key, out);
  return out;
};
