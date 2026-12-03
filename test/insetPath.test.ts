import { describe, expect, it } from "vitest";
import paper from "paper";
import { insetPathData, linearOf, stretchOf } from "../src/render/insetPath";
import { ensureSetup } from "../src/render/outsetPath";

const boundsOf = (d: string, matrix?: [number, number, number, number]) => {
  ensureSetup();
  const path = new paper.CompoundPath({ pathData: d, insert: false });
  if (matrix) path.transform(new paper.Matrix(matrix[0], matrix[1], matrix[2], matrix[3], 0, 0));
  return [path.bounds.x, path.bounds.y, path.bounds.width, path.bounds.height].map((v) => Number(v.toFixed(3)));
};

const SQUARE = "M 0 0 L 10 0 L 10 10 L 0 10 Z";
const IDENTITY = { a: 1, b: 0, c: 0, d: 1 };

describe("insetPathData", () => {
  it("shrinks a shape by the amount on every side", () => {
    expect(boundsOf(insetPathData(SQUARE, 1, IDENTITY))).toEqual([1, 1, 8, 8]);
  });

  it("insets evenly in the world when its space is stretched", () => {
    // Twice as wide in the world: a world inset of 1 is 0.5 across and 1 down in the path's own space.
    expect(boundsOf(insetPathData(SQUARE, 1, { a: 2, b: 0, c: 0, d: 1 }), [2, 0, 0, 1])).toEqual([1, 1, 18, 8]);
  });

  it("gives the same inset whichever way the space is turned", () => {
    const turned = (deg: number) => {
      const r = (deg * Math.PI) / 180;
      return { a: 2 * Math.cos(r), b: 2 * Math.sin(r), c: -Math.sin(r), d: Math.cos(r) };
    };
    expect(stretchOf(turned(73))).toEqual(stretchOf(turned(0)));
    expect(insetPathData(SQUARE, 1, turned(30))).toBe(insetPathData(SQUARE, 1, turned(0)));
  });

  it("empties a shape the inset swallows", () => {
    expect(insetPathData(SQUARE, 6, IDENTITY)).toBe("");
  });

  it("leaves the path alone for no inset", () => {
    expect(insetPathData(SQUARE, 0, IDENTITY)).toBe(SQUARE);
  });
});

describe("linearOf", () => {
  it("reads a transform's linear part, without its translation", () => {
    expect(linearOf("translate(5 7) scale(2 3)")).toEqual({ a: 2, b: 0, c: 0, d: 3 });
  });
});

describe("insetPathData, negative", () => {
  it("grows a shape by the amount on every side", () => {
    expect(boundsOf(insetPathData(SQUARE, -1, IDENTITY))).toEqual([-1, -1, 12, 12]);
  });
});
