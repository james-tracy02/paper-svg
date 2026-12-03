import svgpath from "svgpath";
import { describe, expect, it } from "vitest";
import paper from "paper";
import { insetPathData, linearOf, stretchOf } from "../src/render/insetPath";
import { closeExactly, ensureSetup, outsetPathData } from "../src/render/outsetPath";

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

describe("offset paths", () => {
  // A thigh (project-k's leg sprite) at the stretch it had in the pose where its grown clip lost most of its area.
  const THIGH =
    "M2.2736 9.0875c-4.283 14.7057-0.7398 30.0238 1.2973 44.7836 1.0394 8.4163 1.8015 16.8635 2.9393 25.2682 0.2916 2.1541 0.6668 5.8636 0.893 7.8001 0.0903 0.7728 0.7095 1.3293 1.6024 1.3949 1.0087 0.0742 2.4404 0.1493 3.9641 0.1325 2.9587-0.0326 6.2638-0.4116 7.4902-1.8159 3.593-4.1143 2.535-20.6929 9.1598-45.6007 3.5215-13.24 3.2001-27.3238 0.8531-40.7836-5.7265 0.4388-15.3428 0.837-19.6807 1.6963-5.12 1.0142-6.3582 3.071-8.5185 7.1246z";
  const STRETCH = { a: 1.2474, b: -0.1514, c: 0.213, d: 1.7552 };

  /** Distance from each closed subpath's last drawn point to its start. */
  const gapsOf = (d: string) => {
    const gaps: number[] = [];
    let start = [0, 0];
    svgpath(d)
      .abs()
      .iterate((segment, _, x, y) => {
        if (segment[0] === "M") start = [segment[1], segment[2]];
        if (segment[0] === "Z") gaps.push(Math.hypot(x - start[0], y - start[1]));
      });
    return gaps;
  };

  it("end exactly where they start, grown or shrunk", () => {
    for (const d of [insetPathData(THIGH, -0.03, STRETCH), insetPathData(THIGH, 0.3, STRETCH), outsetPathData(THIGH, 0.1)]) {
      expect(d).not.toBe(THIGH);
      expect(gapsOf(d).length).toBeGreaterThan(0);
      for (const gap of gapsOf(d)) expect(gap).toBeLessThan(1e-12);
    }
  });

  it("keep a closing edge that is really drawn, and open subpaths", () => {
    const absolute = (d: string) => svgpath(d).abs().toString();
    expect(closeExactly("M0 0L10 0L10 10z")).toBe(absolute("M0 0L10 0L10 10z"));
    expect(closeExactly("M0 0L10 0L0.00001 0.00001")).toBe(absolute("M0 0L10 0L0.00001 0.00001"));
    expect(closeExactly("M0 0h10v10h-10v-9.99999z")).toBe(absolute("M0 0H10V10H0L0 0Z"));
  });
});
