import svgpath from "svgpath";
import type { Matrix2x2 } from "../types/Transform";
import paper from "paper";
import { closeExactly, ensureSetup, offsetPathData } from "./outsetPath";

const IDENTITY: Matrix2x2 = { a: 1, b: 0, c: 0, d: 1 };
/** Decimals the stretch is rounded to, so a pose that only turns a node keeps hitting the cache. */
const STRETCH_PRECISION = 3;
/** Most inset paths kept per source path before its cache is cleared. */
const MAX_PER_PATH = 64;

const round = (value: number) => Number(value.toFixed(STRETCH_PRECISION));

/**
 * The stretch of a linear map (SVG order: x' = a·x + c·y, y' = b·x + d·y): the symmetric S with L = R·S, R a
 * rotation or reflection. Offsetting is unchanged by R, so an offset made in S's space holds at any rotation.
 */
export const stretchOf = (l: Matrix2x2): Matrix2x2 => {
  // S = √(LᵀL), for a symmetric positive 2×2 M: (M + √det·I) / √(trace + 2√det).
  const p = l.a * l.a + l.b * l.b;
  const q = l.a * l.c + l.b * l.d;
  const r = l.c * l.c + l.d * l.d;
  const s = Math.sqrt(Math.max(0, p * r - q * q));
  const t = Math.sqrt(p + r + 2 * s);
  if (!t || !s) return IDENTITY;
  return { a: round((p + s) / t), b: round(q / t), c: round(q / t), d: round((r + s) / t) };
};

/** Linear parts of SVG transform strings (no translation), by string. */
const linearByTransform = new Map<string, Matrix2x2>();

/** The linear part of an SVG transform attribute, read off the unit vectors it maps. */
export const linearOf = (transform: string | undefined): Matrix2x2 => {
  if (!transform) return IDENTITY;
  const cached = linearByTransform.get(transform);
  if (cached) return cached;
  // Three absolute points: the origin and the two unit vectors' ends.
  const [ox, oy, xx, xy, yx, yy] = (svgpath("M0 0L1 0L0 1").transform(transform).abs().toString().match(/-?[\d.]+(?:e-?\d+)?/gi) ?? []).map(Number);
  const linear = { a: xx - ox, b: xy - oy, c: yx - ox, d: yy - oy };
  linearByTransform.set(transform, linear);
  return linear;
};

export const multiplyLinear = (m: Matrix2x2, n: Matrix2x2): Matrix2x2 => ({
  a: m.a * n.a + m.c * n.b,
  b: m.b * n.a + m.d * n.b,
  c: m.a * n.c + m.c * n.d,
  d: m.b * n.c + m.d * n.d,
});

const byPath = new Map<string, Map<string, string>>();

/** A path's bounds; undefined when it doesn't parse. */
const boundsOf = (d: string) => {
  try {
    ensureSetup();
    const path = new paper.CompoundPath({ pathData: d, insert: false });
    const bounds = path.bounds;
    path.remove();
    return bounds;
  } catch {
    return undefined;
  }
};

/** Within `inner`, give or take a little: a collapsed offset comes back as stray loops outside its source. */
const contains = (outer: { left: number; top: number; right: number; bottom: number }, inner: typeof outer) => {
  const tolerance = Math.max(outer.right - outer.left, outer.bottom - outer.top) * 1e-3;
  return (
    inner.left >= outer.left - tolerance &&
    inner.top >= outer.top - tolerance &&
    inner.right <= outer.right + tolerance &&
    inner.bottom <= outer.bottom + tolerance
  );
};

/** Pieces each curve is cut into before it's shrunk, in the order tried: the offset fails on some shapes at one and not another. */
const CURVE_PIECES = [2, 4, 3];

/**
 * `d` made ready to shrink by `amount`: closed, its curves cut into `pieces`.
 *
 * - An open subpath is filled up to the line joining its ends, but has no outline there, so the shape shouldn't shrink
 *   from that line. The line is moved out by `amount`, and shrinking brings it back to where it was.
 * - PaperOffset checks a curve's offset only at its middle, so a lopsided curve comes out too far in along one half.
 *   Shorter curves are close to even.
 */
const readyToShrink = (d: string, amount: number, pieces: number): string => {
  ensureSetup();
  const compound = new paper.CompoundPath({ pathData: d, insert: false });
  for (const path of compound.children as paper.Path[]) {
    if (!path.closed && path.segments.length > 1) {
      const start = path.firstSegment.point;
      const end = path.lastSegment.point;
      const gap = start.subtract(end);
      if (gap.length > OPEN_GAP) {
        const out = new paper.Point(gap.y, -gap.x).normalize(path.area >= 0 ? amount : -amount);
        path.add(end.add(out), start.add(out));
      }
    }
    path.closed = true;
    for (const curve of path.curves.slice()) {
      if (!curve.hasHandles()) continue;
      for (let left = pieces; left > 1; left--) curve.divideAtTime((left - 1) / left);
    }
  }
  const out = compound.pathData;
  compound.remove();
  return out;
};

/** The widest gap between a subpath's ends that still counts as closed. */
const OPEN_GAP = 1e-3;

/** `d` shrunk by `amount` in its own space; undefined when every try fails or strays outside `d`. */
const shrink = (d: string, amount: number, source: paper.Rectangle | undefined): string | undefined => {
  if (!source) return undefined;
  for (const pieces of CURVE_PIECES) {
    const result = offsetPathData(readyToShrink(d, amount, pieces), -amount);
    if (result && contains(source, result.bounds)) return result.d;
  }
  return undefined;
};

/**
 * `d` shrunk by `amount` world units on every side (grown, when negative), where `linear` maps its space to the world. The offset is made
 * in the space of `linear`'s stretch (see stretchOf), so it's even in the world however the shape is scaled or
 * skewed, and holds while the node turns. A shape the inset swallows comes back empty. Cached.
 */
export const insetPathData = (d: string, amount: number, linear: Matrix2x2): string => {
  if (!amount) return d;
  const stretch = stretchOf(linear);
  const key = `${amount}|${stretch.a}|${stretch.b}|${stretch.d}`;
  let cache = byPath.get(d);
  const cached = cache?.get(key);
  if (cached !== undefined) return cached;

  const det = stretch.a * stretch.d - stretch.b * stretch.c;
  let out = d;
  if (det > 0) {
    const stretched = svgpath(d).matrix([stretch.a, stretch.b, stretch.c, stretch.d, 0, 0]).toString();
    const source = boundsOf(stretched);
    if (amount > 0 && source && (source.width <= 2 * amount || source.height <= 2 * amount)) {
      out = "";
    } else {
      const offset = amount > 0 ? shrink(stretched, amount, source) : offsetPathData(stretched, -amount)?.d;
      // An offset that fails keeps the shape as is.
      if (offset) {
        out = svgpath(closeExactly(offset))
          .matrix([stretch.d / det, -stretch.b / det, -stretch.c / det, stretch.a / det, 0, 0])
          .toString();
      }
    }
  }

  if (!cache || cache.size >= MAX_PER_PATH) byPath.set(d, (cache = new Map()));
  cache.set(key, out);
  return out;
};
