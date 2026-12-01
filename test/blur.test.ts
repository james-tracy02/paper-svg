import { describe, expect, it } from "vitest";
import { spriteBlurRadius } from "../src/render/hooks/useSpriteVisuals";
import type { CustomSprite } from "../src";

const custom = (width: number, height: number) => ({ size: { width, height } }) as CustomSprite;

describe("sprite blur", () => {
  it("keeps a primitive shape's blur as its radius", () => {
    expect(spriteBlurRadius({ blur: 1 })).toBe(1);
    expect(spriteBlurRadius({ blur: 2.5 })).toBe(2.5);
  });

  it("measures a custom sprite's blur against its smaller side, as if it were a 10-unit primitive", () => {
    // Drawn in 200-unit SVG space: blur 1 is 20 units there, a tenth of the sprite, like 1 unit of a 10-unit box.
    expect(spriteBlurRadius({ blur: 1, customSprite: custom(300, 200) })).toBe(20);
    // The same look for a sprite drawn ten times smaller.
    expect(spriteBlurRadius({ blur: 1, customSprite: custom(30, 20) })).toBe(2);
  });

  it("falls back to the longer side for a sprite with no height", () => {
    expect(spriteBlurRadius({ blur: 1, customSprite: custom(40, 0) })).toBe(4);
  });

  it("clamps the amount to 0–5 and draws none at 0", () => {
    expect(spriteBlurRadius({ blur: 0 })).toBe(0);
    expect(spriteBlurRadius({ blur: -1 })).toBe(0);
    expect(spriteBlurRadius({ blur: 9 })).toBe(5);
    expect(spriteBlurRadius({})).toBe(0);
  });
});
