import { describe, expect, it } from "vitest";
import SpriteBuilder from "../src/types/SpriteBuilder";
import type { CustomSprite } from "../src/types/Sprite";
import { measureSpriteColumn } from "../src/render/spriteColumn";

const custom = (...ds: string[]): CustomSprite => ({
  id: "test",
  colors: 0,
  strokeColors: 0,
  elements: ds.map((d) => ({ d })),
  translate: { x: 0, y: 0 },
  scale: { x: 1, y: 1 },
  rotate: 0,
});

// A smile in SVG space: the ends at y 0, dipping to y 5 in the middle.
const SMILE = "M -10 0 Q 0 10 10 0";
const BOX = "M -4 -2 L 4 -2 L 4 2 L -4 2 Z";

const close = (v: number | undefined) => Number(v?.toFixed(3));

describe("measureSpriteColumn", () => {
  it("measures the middle of a curve, not its bounds, in y-up node space", () => {
    const sprite = new SpriteBuilder().setCustomSprite(custom(SMILE)).build();
    const column = measureSpriteColumn(sprite)!;
    expect(close(column.x)).toBe(0);
    expect(close(column.top)).toBe(-5);
    expect(close(column.bottom)).toBe(-5);
  });

  it("applies the sprite's scale and offset", () => {
    const sprite = new SpriteBuilder().setOffset(0, 3).scaleBy(2).setCustomSprite(custom(SMILE)).build();
    const column = measureSpriteColumn(sprite)!;
    expect(close(column.top)).toBe(-7);
  });

  it("finds both edges of a closed shape, flipped with the sprite", () => {
    const sprite = new SpriteBuilder().scaleBy(1, -1).setCustomSprite(custom(SMILE, BOX)).build();
    expect(close(measureSpriteColumn(sprite)!.top)).toBe(5);
    const box = measureSpriteColumn(sprite, { elementIndex: 1 })!;
    expect([close(box.top), close(box.bottom)]).toEqual([2, -2]);
  });

  it("measures a chosen column", () => {
    const sprite = new SpriteBuilder().setCustomSprite(custom(SMILE)).build();
    // y = 5·(1 − (x/10)²) at x 5.
    expect(close(measureSpriteColumn(sprite, { x: 5 })!.top)).toBe(-3.75);
  });

  it("closes an outline that stops just short of its start, so the middle column doesn't slip through the gap", () => {
    // A box drawn from the bottom middle round to just left of where it began.
    const gapped = "M 0.05 2 L 4 2 L 4 -2 L -4 -2 L -4 2 L -0.05 2";
    const sprite = new SpriteBuilder().setCustomSprite(custom(gapped)).build();
    const column = measureSpriteColumn(sprite)!;
    expect([close(column.top), close(column.bottom)]).toEqual([2, -2]);
  });

  it("is undefined when the line misses or there's no element", () => {
    const sprite = new SpriteBuilder().setCustomSprite(custom(SMILE)).build();
    expect(measureSpriteColumn(sprite, { x: 20 })).toBeUndefined();
    expect(measureSpriteColumn(sprite, { elementIndex: 3 })).toBeUndefined();
  });
});
