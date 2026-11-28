import paper from "paper";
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
  const out = offsetPathData(d, amount)?.d ?? d;
  cache.set(key, out);
  return out;
};
