import { describe, expect, it } from "vitest";
import { getPatternTile, getSprite, NodeBuilder, registerCustomSprite, SpriteBuilder, unregisterCustomSprite, type CustomSprite } from "../src";

const customSprite = (id: string, colors: number): CustomSprite => ({
  id,
  colors,
  strokeColors: 0,
  elements: [{ d: "M 0 0 L 1 1 Z", colorKey: "color0" }],
  translate: { x: 0, y: 0 },
  scale: { x: 1, y: 1 },
  rotate: 0,
});

describe("NodeBuilder", () => {
  it("returns a new builder from every call, so a base can be branched", () => {
    const base = new NodeBuilder("part").moveBy(1, 2);
    const moved = base.moveBy(10, 20);

    expect(base.build().transform.translate).toEqual({ x: 1, y: 2 });
    expect(moved.build().transform.translate).toEqual({ x: 11, y: 22 });
  });

  it("sets on set*, and adds or multiplies on *By", () => {
    const set = new NodeBuilder("part").moveBy(1, 2).setPosition(5, 6).scaleBy(3).setScale(2, 4).rotateBy(9).setRotation(10).build();
    expect(set.transform.translate).toEqual({ x: 5, y: 6 });
    expect(set.transform.scale).toEqual({ x: 2, y: 4 });
    expect(set.transform.rotate).toBe(10);
    expect(new NodeBuilder("part").setScale(3).build().transform.scale).toEqual({ x: 3, y: 3 });
    expect(new NodeBuilder("part").setSkew(5, 1).skewBy(2).build().transform.skew).toEqual({ x: 7, y: 1 });
  });

  it("scales about a point with scaleBy's `from`, keeping that point in place", () => {
    const node = new NodeBuilder("part").moveBy(10, 0).scaleBy(2, 3, { from: { x: 4, y: 5 } }).build();
    expect(node.transform.scale).toEqual({ x: 2, y: 3 });
    // The joint moves by (1 - n) * from, so `from` lands where it was.
    expect(node.transform.translate).toEqual({ x: 10 - 4, y: -10 });
  });

  it("applies a transform on top with transformBy, and ignores undefined", () => {
    const node = new NodeBuilder("part")
      .moveBy(1, 1)
      .setScale(2)
      .transformBy({ translate: { x: 2, y: 3 }, scale: { x: 3, y: 1 }, rotate: 15 })
      .transformBy(undefined)
      .build();
    expect(node.transform.translate).toEqual({ x: 3, y: 4 });
    expect(node.transform.scale).toEqual({ x: 6, y: 2 });
    expect(node.transform.rotate).toBe(15);
  });

  it("adds positions, multiplies scales and adds rotations on *By", () => {
    const node = new NodeBuilder("part")
      .moveBy(1, 2)
      .moveBy(3, 4)
      .scaleBy(2, 3)
      .scaleBy(2)
      .rotateBy(10)
      .rotateBy(5)
      .build();

    expect(node.transform.translate).toEqual({ x: 4, y: 6 });
    expect(node.transform.scale).toEqual({ x: 4, y: 6 });
    expect(node.transform.rotate).toBe(15);
  });

  it("replaces the rotation on setRotation", () => {
    expect(new NodeBuilder("part").setRotation(10).setRotation(20).build().transform.rotate).toBe(20);
  });

  it("names nodes by side", () => {
    const part = new NodeBuilder("part");

    expect(part.build().id).toBe("part");
    expect(part.build("a").id).toBe("part_a");
    expect(part.buildRight().id).toBe("part_right");
    expect(part.buildLeft().id).toBe("part_left");
    expect(part.buildSide("left", "a").id).toBe("part_a_left");
  });

  it("mirrors x, rotation and the sprite on the left side only", () => {
    const sprite = new SpriteBuilder().setOffset(5, 6).setScale(2, 3).build();
    const part = new NodeBuilder("part").moveBy(10, 20).setRotation(30).setSprite(sprite);

    const right = part.buildRight();
    expect(right.transform.translate).toEqual({ x: 10, y: 20 });
    expect(right.transform.rotate).toBe(30);

    const left = part.buildLeft();
    expect(left.transform.translate).toEqual({ x: -10, y: 20 });
    expect(left.transform.rotate).toBe(-30);
    expect(left.sprite.translate).toEqual({ x: -5, y: 6 });
    expect(left.sprite.scale).toEqual({ x: -2, y: 3 });
  });

  it("skips undefined children and region names", () => {
    const child = new NodeBuilder("child").build();
    const node = new NodeBuilder("part").addJoints(undefined, child).addAttachments(undefined).clippedBy([undefined, "", "m"]).maskedBy("n").build();

    expect(node.joints).toEqual([child]);
    expect(node.attachments).toEqual([]);
    expect(node.regions?.cuts).toEqual([
      { region: "m", mode: "clip" },
      { region: "n", mode: "mask" },
    ]);
  });
});

describe("SpriteBuilder", () => {
  it("assigns custom colors to numbered slots", () => {
    expect(new SpriteBuilder().setCustomColors("#111", "#222").build().colors).toEqual({ color0: "#111", color1: "#222" });
  });

  it("remaps a color to another slot", () => {
    expect(new SpriteBuilder().setCustomColors("#111").remapColor(0, 3).build().colors).toEqual({ color3: "#111" });
  });

  it("repeats the last color to fill every slot of a custom sprite", () => {
    const sprite = new SpriteBuilder().setCustomSprite(customSprite("three", 3)).setCustomColors("#111", "#222").build();

    expect(sprite.colors).toEqual({ color0: "#111", color1: "#222", color2: "#222" });
  });

  it("paints a shadow-of slot with its source's color and skips it in the given colors", () => {
    const sprite = new SpriteBuilder()
      .setCustomSprite(customSprite("three", 3))
      .setShadowColorOf(1, 0)
      .setCustomColors("#111", "#333")
      .build();

    expect(sprite.colors).toEqual({ color0: "#111", color1: "#111", color2: "#333" });
    expect(sprite.shadowOf).toEqual({ color1: "color0" });
  });

  it("places a shadow-of slot by the sprite's own slots, after remapping", () => {
    // Slots 0 and 1 swapped: the first given color goes to slot 1, so slot 0 is the one left to shade.
    const sprite = new SpriteBuilder()
      .setCustomSprite(customSprite("three", 3))
      .remapColor(0, 1)
      .remapColor(1, 0)
      .setShadowColorOf(0, 2)
      .setCustomColors("#111", "#333")
      .build();

    expect(sprite.colors).toEqual({ color0: "#333", color1: "#111", color2: "#333" });
    expect(sprite.shadowOf).toEqual({ color0: "color2" });
  });

  it("resolves a registered sprite id when setCustomSprite is called", () => {
    const sprite = customSprite("registered", 1);
    registerCustomSprite(sprite);
    const builder = new SpriteBuilder().setCustomSprite("registered");
    unregisterCustomSprite("registered");

    expect(getSprite("registered")).toBeUndefined();
    expect(builder.build().customSprite?.id).toBe("registered");
  });

  it("clamps blur to 5 and treats 0 as no blur", () => {
    expect(new SpriteBuilder().setBlur(9).build().blur).toBe(5);
    expect(new SpriteBuilder().setBlur(0).build().blur).toBeUndefined();
  });

  it("does not change the builder it branched from", () => {
    const base = new SpriteBuilder().setFill("#111");
    base.setFill("#222");

    expect(base.build().fill).toBe("#111");
  });
});

describe("pattern repeat", () => {
  const tile = (repeat?: [number, number]) => {
    const base = new SpriteBuilder();
    const sprite = (repeat ? base.setPatternRepeat(...repeat) : base).build();
    return getPatternTile({ ...sprite, customSprite: { ...customSprite("tile", 1), size: { width: 50, height: 60 } } });
  };

  it("tiles every sprite size, once, without a repeat", () => {
    expect(tile()).toEqual({ width: 50, height: 60, offsets: [{ x: 0, y: 0 }] });
  });

  it("tiles every repeat and draws the neighbors that reach into the tile, top row first, left to right", () => {
    const { width, height, offsets } = tile([40, 50]);
    expect({ width, height }).toEqual({ width: 40, height: 50 });
    expect(offsets).toEqual([
      { x: -40, y: -50 }, { x: 0, y: -50 }, { x: 40, y: -50 },
      { x: -40, y: 0 }, { x: 0, y: 0 }, { x: 40, y: 0 },
      { x: -40, y: 50 }, { x: 0, y: 50 }, { x: 40, y: 50 },
    ]);
  });

  it("ignores a repeat that isn't positive", () => {
    expect(new SpriteBuilder().setPatternRepeat(0, 10).build().patternRepeat).toBeUndefined();
  });
});

describe("uniteElements", () => {
  const square = (x: number) => `M${x},0 L${x + 10},0 L${x + 10},10 L${x},10 Z`;
  const sprite: CustomSprite = {
    ...customSprite("overlapping", 2),
    elements: [
      { d: square(0), colorKey: "color0" },
      { d: square(5), colorKey: "color1" },
    ],
  };

  it("draws overlapping elements as one uncolored path under its own id", () => {
    const built = new SpriteBuilder().setCustomSprite(sprite).uniteElements().build();
    expect(built.customSprite?.id).toBe("overlapping#united");
    expect(built.customSprite?.elements).toHaveLength(1);
    expect(built.customSprite?.elements[0].colorKey).toBeUndefined();
  });

  it("keeps the separate elements otherwise", () => {
    const built = new SpriteBuilder().setCustomSprite(sprite).build();
    expect(built.customSprite?.id).toBe("overlapping");
    expect(built.customSprite?.elements).toHaveLength(2);
  });
});
