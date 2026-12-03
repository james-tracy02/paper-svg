import { insetPathData } from "../src/render/insetPath";
import { OUTLINE_OVERLAP } from "../src/render/layerPlan";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NodeBuilder, Rig, ShadeProvider, SpriteBuilder, type CustomSprite, type RigProps } from "../src";
import { getSpriteTransform } from "../src/render/transform";

const render = (props: RigProps) =>
  renderToStaticMarkup(
    <svg>
      <Rig {...props} />
    </svg>,
  );

const shape = (fill: string) => new SpriteBuilder().setShape("rect").setFill(fill).setStrokeWidth(0).build();
const part = (name: string, fill = "#abcdef") => new NodeBuilder(name).setSprite(shape(fill));
const count = (text: string, search: string) => text.split(search).length - 1;
const drawn = (id: string) => `data-render-id="${id}"`;

describe("Rig", () => {
  it("draws every node with a sprite and skips noSprite nodes", () => {
    const body = part("root")
      .noSprite()
      .addJoints(part("joint").build())
      .addAttachments(part("attachment").build())
      .build();
    const svg = render({ body });

    expect(svg).toContain(drawn("joint"));
    expect(svg).toContain(drawn("attachment"));
    expect(svg).not.toContain(drawn("root"));
  });

  it("paints lower z-index first", () => {
    const body = part("root")
      .noSprite()
      .addJoints(part("top").setZIndex(5).build(), part("bottom").setZIndex(1).build())
      .build();
    const svg = render({ body });

    expect(svg.indexOf(drawn("bottom"))).toBeLessThan(svg.indexOf(drawn("top")));
  });

  it("generates region masks and clips under idPrefix and applies them", () => {
    const body = part("root")
      // An outset keeps it a <mask> rather than a clip-path.
      .addToRegion("soft")
      .setRegionOutset("soft", 1)
      .addToRegion("hard")
      .addJoints(part("masked").maskedBy("soft").build(), part("clipped").clippedBy("hard").build())
      .build();
    const svg = render({ body, idPrefix: "demo" });

    expect(svg).toContain('<mask id="demo_soft_region"');
    expect(svg).toContain('mask="url(#demo_soft_region)"');
    expect(svg).toContain('<clipPath id="demo_hard_region"');
    expect(svg).toContain('clip-path="url(#demo_hard_region)"');
  });

  it("draws a hard sprite mask as a <clipPath> and a soft one as a <mask>", () => {
    const hard = new SpriteBuilder().setShape("rect").setMaskScale(0.5).build();
    const soft = new SpriteBuilder().setShape("rect").setOpacity(0.5).build();
    const body = part("root").addJoints(part("cut").setCut(hard).build(), part("faded").setCut(soft).build()).build();
    const svg = render({ body, idPrefix: "demo" });

    expect(svg).toMatch(/<clipPath id="demo_cut_mask"[^>]*><rect [^>]*transform="[^"]*0\.5/);
    expect(svg).toContain('clip-path="url(#demo_cut_mask)"');
    expect(svg).toContain('<mask id="demo_faded_mask"');
    expect(svg).toContain('mask="url(#demo_faded_mask)"');
  });

  it("places a hard custom sprite mask's shapes where the sprite draws them, custom sprite transform included", () => {
    // A drawing authored away from the origin, which its own transform brings into the sprite's box.
    const drawing: CustomSprite = {
      id: "offcenter",
      colors: 1,
      strokeColors: 0,
      elements: [{ d: "M 100 200 L 110 200 L 110 260 Z", colorKey: "color0" }],
      translate: { x: -105, y: -230 },
      scale: { x: 1, y: 1 },
      rotate: 0,
    };
    const mask = new SpriteBuilder().setCustomSprite(drawing).setOffset(0, -20).build();
    const svg = render({ body: part("root").addJoints(part("cut").setCut(mask).build()).build(), idPrefix: "demo" });

    const clip = svg.match(/<clipPath id="demo_cut_mask"[^>]*><path [^>]*transform="([^"]*)"/);
    expect(clip).not.toBeNull();
    expect(clip![1]).toContain(getSpriteTransform(drawing));
    expect(clip![1]).toContain(getSpriteTransform(mask));
  });

  it("cuts a member adding only where it's cut by its cutting region's <clipPath>, inside the other region's mask", () => {
    const body = part("root")
      .addToRegion("hard")
      .addJoints(
        part("member").addToRegion("soft").clippedBy("hard").onlyWhereCut().build(),
        part("masked").maskedBy("soft").build(),
      )
      .build();
    const svg = render({ body, idPrefix: "demo" });

    expect(svg).toMatch(/<mask id="demo_soft_region"[^]*?clip-path="url\(#demo_hard_region\)"[^]*?<\/mask>/);
    expect(svg).not.toContain('<mask id="demo_hard');
  });

  it("draws a clip member's path as is when its outset is 0, the addClippingGroup default", () => {
    const d = "M 0 0 L 10 0 L 10 10 Z";
    const body = part("root")
      .setSprite(new SpriteBuilder().setPath(d).build())
      .addToRegion("hard")
      .addJoints(part("clipped").clippedBy("hard").build())
      .build();
    const clipPath = render({ body, idPrefix: "demo" }).match(/<clipPath id="demo_hard_region"[^>]*>(.*?)<\/clipPath>/)?.[1];

    expect(clipPath).toContain(`d="${d}"`);
  });

  it("places a clip member exactly where the member is drawn", () => {
    const svg = render({
      body: part("root")
        .setSprite(new SpriteBuilder().setPath("M 0 0 L 10 0 L 10 10 Z").setScale(0.71234, 1.23456).build())
        .rotateBy(12.3456)
        .addToRegion("hard")
        .addJoints(part("clipped").clippedBy("hard").build())
        .build(),
      idPrefix: "demo",
    });
    const clip = svg.match(/<clipPath id="demo_hard_region"[^>]*><path[^>]*transform="([^"]*)"/)?.[1];
    const drawn = svg.match(/<g transform="([^"]*)"[^>]*data-render-id="root"[^>]*><path transform="([^"]*)"/);

    expect(clip).toBeDefined();
    expect(clip).toBe(`${drawn?.[1]} ${drawn?.[2]}`);
  });

  describe("a clip member's shape and its outline", () => {
    const D = "M 0 0 L 10 0 L 10 10 L 0 10 Z";
    type Join = Parameters<NodeBuilder["addToRegion"]>[1];
    const clipPathOf = (join: Join, { sprite = new SpriteBuilder().setPath(D), outlineZ }: { sprite?: SpriteBuilder; outlineZ?: number } = {}) => {
      const member = part("root").setSprite(sprite.setStrokeWidth(2).build()).addToRegion("hard", join);
      return render({
        body: (outlineZ === undefined ? member : member.setOutlineZIndex(outlineZ))
          .addJoints(part("clipped").setZIndex(1, "absolute").clippedBy("hard").build())
          .build(),
        idPrefix: "demo",
      }).match(/<clipPath id="demo_hard_region"[^>]*>(.*?)<\/clipPath>/)?.[1];
    };

    it("shrinks to just short of the inner edge of an outline the clipped nodes paint over", () => {
      // Half of the 2-wide outline is inside; the clipped nodes reach over OUTLINE_OVERLAP of it.
      const shrunk = insetPathData(D, 2 * (0.5 - OUTLINE_OVERLAP), { a: 1, b: 0, c: 0, d: 1 });
      expect(shrunk).not.toBe(D);
      expect(clipPathOf({ hoist: false })).toContain(`d="${shrunk}"`);
      // So does an outline drawn apart from the fill, over it.
      expect(clipPathOf({ hoist: false }, { outlineZ: 0.5 })).toContain(`d="${shrunk}"`);
      // A primitive becomes a path so it can be inset.
      expect(clipPathOf({ hoist: false }, { sprite: new SpriteBuilder().setShape("rect").setFill("#fff") })).toMatch(/^<path d="/);
    });

    it("grows slightly onto an outline drawn below the fill", () => {
      // The outline is drawn 4 wide, so 2 show: OUTLINE_OVERLAP of that.
      const grown = insetPathData(D, -2 * OUTLINE_OVERLAP, { a: 1, b: 0, c: 0, d: 1 });
      expect(clipPathOf({ hoist: false }, { outlineZ: -1 })).toContain(`d="${grown}"`);
    });

    it("stays as is under an outline drawn above the clipped nodes, or when told to", () => {
      expect(clipPathOf({})).toContain(`d="${D}"`);
      expect(clipPathOf({ hoist: false }, { outlineZ: 2 })).toContain(`d="${D}"`);
      expect(clipPathOf({ hoist: false, inset: false })).toContain(`d="${D}"`);
    });
  });

  it("paints a shadow-of slot as the provided shade of its source, and its source color without one", () => {
    const drawing: CustomSprite = {
      id: "shaded",
      colors: 2,
      strokeColors: 0,
      elements: [
        { d: "M 0 0 L 1 0 L 1 1 Z", colorKey: "color0" },
        { d: "M 0 0 L 0 1 L 1 1 Z", colorKey: "color1" },
      ],
      translate: { x: 0, y: 0 },
      scale: { x: 1, y: 1 },
      rotate: 0,
    };
    const body = part("root")
      .setSprite(new SpriteBuilder().setCustomSprite(drawing).setShadowColorOf(1, 0).setCustomColors("#ff0000").build())
      .build();

    const shaded = renderToStaticMarkup(
      <svg>
        <ShadeProvider value={(color) => `shade(${color})`}>
          <Rig body={body} />
        </ShadeProvider>
      </svg>,
    );
    expect(shaded).toContain('fill="#ff0000"');
    expect(shaded).toContain('fill="shade(#ff0000)"');
    expect(count(render({ body }), 'fill="#ff0000"')).toBe(2);
  });

  it("does not draw a node restricted to a group nobody defines", () => {
    const body = part("root")
      .addJoints(part("masked").maskedBy("missing").build(), part("clipped").clippedBy("missing").build())
      .build();
    const svg = render({ body });

    expect(svg).toContain(drawn("root"));
    expect(svg).not.toContain(drawn("masked"));
    expect(svg).not.toContain(drawn("clipped"));
  });

  it("runs paint colors through colorTransform", () => {
    const svg = render({ body: part("root").build(), colorTransform: () => "#000001" });

    expect(svg).toContain('fill="#000001"');
    expect(svg).not.toContain("#abcdef");
  });

  it("paints hidden nodes at zero opacity", () => {
    const svg = render({ body: part("root").build(), effects: { isHidden: () => true } });

    expect(svg).toContain('opacity="0"');
  });

  it("applies rig scale and mirror", () => {
    expect(render({ body: part("root").build(), scale: 2, mirror: true })).toContain('transform="scale(2, 2) scale(-1, 1)"');
  });

  it("draws one fixed-size pivot per node, ignoring pointer events", () => {
    const body = part("root").scaleBy(40, 0.1).addJoints(part("joint").build()).build();
    const svg = render({ body, showPivots: true });
    const pivots = svg.slice(svg.indexOf('<g pointer-events="none">'));

    expect(count(pivots, "<path")).toBe(2);
    expect(count(pivots, 'stroke-width="8"')).toBe(2);
    expect(count(pivots, 'vector-effect="non-scaling-stroke"')).toBe(2);
  });
});

describe("outlines", () => {
  const stroked = (fill: string) =>
    new SpriteBuilder().setShape("rect").setFill(fill).setStroke("#000").setStrokeWidth(2);

  it("does not repaint the owner's pattern in a setOutlineZIndex outline", () => {
    const pattern = new SpriteBuilder().setShape("ellipse").setFill("#ff0000").setScale(0.2, 0.2).build();
    const body = new NodeBuilder("part").setSprite(stroked("#00ff00").setPattern(pattern).build()).setOutlineZIndex(5).build();
    const svg = render({ body });

    expect(svg).toContain("url(#rig_part_pattern)");
    expect(svg).not.toContain("part_outline_pattern");
  });

  it("hoists a clip group owner's outline above its dependents, cut by the owner's own sprite mask", () => {
    const body = new NodeBuilder("owner")
      .setSprite(stroked("#00ff00").build())
      .setCut(new SpriteBuilder().setShape("rect").setScale(2, 2).build())
      .addToRegion("hard")
      .addJoints(part("dependent").setZIndex(3).clippedBy("hard").build())
      .build();
    const svg = render({ body });

    expect(svg.indexOf(drawn("owner_outline"))).toBeGreaterThan(svg.indexOf(drawn("dependent")));
    const outlineMask = svg.slice(svg.indexOf('id="rig_owner_outline_mask"'));
    expect(outlineMask.slice(0, outlineMask.indexOf("</clipPath>"))).toContain("matrix(2, 0, 0, 2, 0, 0)");
  });

  it("adds only a setOutlineZIndex outline's stroke to a region mask, so it can't fill over a subtracted shape", () => {
    const body = new NodeBuilder("owner")
      .setSprite(stroked("#00ff00").build())
      .setOutlineZIndex(10)
      .addToRegion("cut")
      .addAttachments(
        new NodeBuilder("hole").setZIndex(5).addToRegion("cut", { subtract: true }).setSprite(shape("none")).build(),
        part("masked").setZIndex(3).maskedBy("cut").build(),
      )
      .build();
    const svg = render({ body, idPrefix: "demo" });
    const mask = svg.slice(svg.indexOf('<mask id="demo_cut_region'), svg.indexOf("</mask>"));
    const shapes = mask.match(/<rect[^>]*>/g) ?? [];

    // owner, then the hole, then the owner's outline: only a stroke, not a fill over the hole
    expect(shapes).toHaveLength(3);
    expect(shapes[0]).toContain('fill="white"');
    expect(shapes[1]).toContain('fill="black"');
    expect(shapes[2]).toContain('fill="none"');
  });
});
