/**
 * Where a vertical line crosses one of a sprite's shapes, in the space of the node the sprite is set on: the top and
 * bottom of the shape at a given column, rather than of its bounds. A curved shape's highest and lowest points sit
 * off to its sides (a smile's corners), so this finds the edge over a chosen spot instead, such as a mouth's middle.
 */
import paper from "paper";
import svgpath from "svgpath";
import type { Sprite } from "../types/Sprite";
import { ensureSetup } from "./outsetPath";
import { matrixTransformToSvg, spriteUserSpace } from "./transform";

export type SpriteColumn = {
  /** The column measured, in node space. */
  x: number;
  /** Highest and lowest crossing, in node space (y up). */
  top: number;
  bottom: number;
};

export type SpriteColumnOptions = {
  /** Which of the custom sprite's elements to measure. Default 0. */
  elementIndex?: number;
  /** The column, in node space. Default: the middle of the element's drawn bounds. */
  x?: number;
};

const IDENTITY = { translate: { x: 0, y: 0 }, matrix: { a: 1, b: 0, c: 0, d: 1 } };

const cache = new Map<string, SpriteColumn | null>();
const CACHE_SIZE = 500;

/** The element's path data in the node's SVG space (y down), with every sprite transform applied. */
const nodeSpacePath = (sprite: Sprite, elementIndex: number) => {
  const element = sprite.customSprite?.elements[elementIndex];
  if (!element?.d) return undefined;
  let path = svgpath(element.d);
  if (element.transform) path = path.transform(element.transform);
  return path.transform(matrixTransformToSvg(spriteUserSpace(IDENTITY, sprite))).toString();
};

/** How near a path's ends must be, as a share of its size, for it to count as closed. */
const CLOSE_TOLERANCE = 0.02;

/**
 * Closes paths whose ends nearly meet. Drawn outlines often stop just short of their start, leaving a gap that a
 * column through the shape's middle can slip through, missing that edge.
 */
const closeNearlyClosed = (shape: paper.CompoundPath) => {
  for (const child of shape.children as paper.Path[]) {
    if (child.closed || !child.firstSegment || !child.lastSegment) continue;
    const size = Math.max(child.bounds.width, child.bounds.height);
    if (child.firstSegment.point.getDistance(child.lastSegment.point) <= size * CLOSE_TOLERANCE) child.closed = true;
  }
};

const measure = (d: string, column: number | undefined): SpriteColumn | null => {
  ensureSetup();
  const shape = new paper.CompoundPath({ pathData: d, insert: false });
  closeNearlyClosed(shape);
  const bounds = shape.bounds;
  const x = column ?? bounds.center.x;
  const line = new paper.Path.Line({
    from: [x, bounds.top - 1],
    to: [x, bounds.bottom + 1],
    insert: false,
  });
  const ys = shape.getIntersections(line).map((hit) => hit.point.y);
  shape.remove();
  line.remove();
  if (!ys.length) return null;
  // SVG y runs down; node space runs up.
  return { x, top: -Math.min(...ys), bottom: -Math.max(...ys) };
};

/**
 * The top and bottom of a custom sprite's element along a vertical line, in the space of the node the sprite is set
 * on (y up), before the node's own transform. Undefined when the sprite has no such element or the line misses it.
 * Results are cached by the element's placed path, so calling this every build is cheap.
 */
export const measureSpriteColumn = (sprite: Sprite, options: SpriteColumnOptions = {}): SpriteColumn | undefined => {
  const d = nodeSpacePath(sprite, options.elementIndex ?? 0);
  if (!d) return undefined;
  const key = `${options.x ?? ""}|${d}`;
  if (!cache.has(key)) {
    if (cache.size >= CACHE_SIZE) cache.clear();
    let result: SpriteColumn | null = null;
    try {
      result = measure(d, options.x);
    } catch {
      result = null;
    }
    cache.set(key, result);
  }
  return cache.get(key) ?? undefined;
};
