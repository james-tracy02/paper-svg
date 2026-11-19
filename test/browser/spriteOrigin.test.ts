/**
 * An SVG element with id `origin` marks the point a sprite is placed, scaled and rotated about.
 * The loader measures with getBBox, so this runs in the browser project.
 */
import { describe, expect, it } from "vitest";
import { makeSprite, withPlacement } from "../../src";

const svg = (marker = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50">` +
  `<path d="M0 0 H100 V50 H0 Z" fill="#f00"/>${marker}</svg>`;

describe("sprite origin marker", () => {
  it("defaults to the center of the drawn bounds", () => {
    const sprite = makeSprite("plain", svg());
    expect(sprite.origin).toEqual({ x: 50, y: 25 });
    expect(sprite.pivot).toBeUndefined();
    expect(sprite.translate).toEqual({ x: -50, y: 25 });
  });

  it("uses the marker's center and doesn't draw or measure it", () => {
    const sprite = makeSprite("marked", svg(`<circle id="origin" cx="10" cy="40" r="200"/>`));
    expect(sprite.pivot).toEqual({ x: 10, y: 40 });
    expect(sprite.origin).toEqual({ x: 50, y: 25 });
    expect(sprite.translate).toEqual({ x: -10, y: 40 });
    expect(sprite.elements).toHaveLength(1);
    expect(sprite.bounds).toEqual({ x: 0, y: 0, width: 100, height: 50 });
    expect(sprite.colors).toBe(1);
  });

  it("applies the transforms of the groups around the marker", () => {
    const sprite = makeSprite(
      "grouped",
      svg(`<g transform="translate(20 5)"><path id="origin" d="M0 0 h2 v2 h-2 Z" transform="translate(4 4)"/></g>`),
    );
    expect(sprite.pivot).toEqual({ x: 25, y: 10 });
    expect(sprite.elements).toHaveLength(1);
  });

  it("keeps the marked origin when placement is reapplied", () => {
    const sprite = makeSprite("replaced", svg(`<circle id="origin" cx="10" cy="40" r="1"/>`));
    const placed = withPlacement(sprite, { scale: 2 });
    expect(placed.pivot).toEqual({ x: 10, y: 40 });
    expect(placed.bounds).toEqual(sprite.bounds);
    expect(placed.translate).toEqual({ x: -20, y: 80 });
  });
});
