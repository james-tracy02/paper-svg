import { describe, expect, it } from "vitest";
import {
  applyInverseMatrixToPoint,
  applyMatrixToPoint,
  combineMatrixTransforms,
  getRenderNodes,
  invertMatrixTransform,
  NodeBuilder,
  renderGroupPath,
  SpriteBuilder,
  transformToMatrix,
  type Node,
  type RenderNode,
  type Vector2,
} from "../src";
import { fillCuts } from "../src/render/regions";

const byId = (root: Node) => new Map(getRenderNodes(root).map((node) => [node.id, node]));

const world = (nodes: Map<string, RenderNode>, id: string, point: Vector2 = { x: 0, y: 0 }) =>
  applyMatrixToPoint(nodes.get(id)!.matrix, point);

const expectPoint = (actual: Vector2, expected: Vector2) => {
  expect(actual.x).toBeCloseTo(expected.x, 3);
  expect(actual.y).toBeCloseTo(expected.y, 3);
};

const stroked = new SpriteBuilder().setStroke("#000").setStrokeWidth(2).build();

describe("transforms", () => {
  it("rotates clockwise with y pointing up", () => {
    const nodes = byId(new NodeBuilder("root").setRotation(90).build());

    expectPoint(world(nodes, "root", { x: 0, y: 10 }), { x: 10, y: 0 });
  });

  it("carries a joint through its parent's rotation", () => {
    const child = new NodeBuilder("child").moveBy(0, 10).build();
    const nodes = byId(new NodeBuilder("root").moveBy(5, 5).setRotation(90).addJoints(child).build());

    expectPoint(world(nodes, "child"), { x: 15, y: 5 });
  });

  it("scales a joint's position but not its size", () => {
    const child = new NodeBuilder("child").moveBy(10, 10).build();
    const nodes = byId(new NodeBuilder("root").scaleBy(2, 3).addJoints(child).build());

    expectPoint(world(nodes, "child"), { x: 20, y: 30 });
    expectPoint(world(nodes, "child", { x: 1, y: 1 }), { x: 21, y: 31 });
  });

  it("scales an attachment's position and size", () => {
    const child = new NodeBuilder("child").moveBy(10, 10).build();
    const nodes = byId(new NodeBuilder("root").scaleBy(2, 3).addAttachments(child).build());

    expectPoint(world(nodes, "child"), { x: 20, y: 30 });
    expectPoint(world(nodes, "child", { x: 1, y: 1 }), { x: 22, y: 33 });
  });

  it("inverts a matrix transform", () => {
    const matrix = transformToMatrix({ translate: { x: 3, y: -4 }, scale: { x: 2, y: 0.5 }, rotate: 37 });
    const point = { x: 7, y: 11 };

    expectPoint(applyInverseMatrixToPoint(matrix, applyMatrixToPoint(matrix, point))!, point);
    const identity = combineMatrixTransforms(matrix, invertMatrixTransform(matrix)!);
    expectPoint(applyMatrixToPoint(identity, point), point);
  });
});

describe("hierarchy", () => {
  it("adds z-index to the parent's unless absolute", () => {
    const relative = new NodeBuilder("relative").setZIndex(2).build();
    const absolute = new NodeBuilder("absolute").setZIndex(2, "absolute").build();
    const nodes = byId(new NodeBuilder("root").setZIndex(10).addJoints(relative, absolute).build());

    expect(nodes.get("relative")!.zIndex).toBe(12);
    expect(nodes.get("absolute")!.zIndex).toBe(2);
  });

  it("makes joints articulated and forwards attachments to the nearest articulated ancestor", () => {
    const attachment = new NodeBuilder("attachment").build();
    const joint = new NodeBuilder("joint").addAttachments(attachment).build();
    const nodes = byId(new NodeBuilder("root").setArticulated(false).addJoints(joint).build());

    expect(nodes.get("joint")!.articulated).toBe(true);
    expect(nodes.get("attachment")!.articulated).toBe(false);
    expect(nodes.get("attachment")!.parent?.id).toBe("joint");
    expect(nodes.get("root")!.parent).toBeUndefined();
  });

  it("draws a separate outline node when setOutlineZIndex is used", () => {
    const nodes = byId(new NodeBuilder("root").setSprite(stroked).setZIndex(5, "absolute").setOutlineZIndex(1).build());

    expect(nodes.get("root_outline")!.zIndex).toBe(1);
    expect(nodes.get("root_outline")!.sprite.fill).toBe("none");
    expect(nodes.get("root")!.sprite.strokeWidth).toBe(0);
  });

  it("places a relative outline z-index from the node's own resolved z-index", () => {
    const child = new NodeBuilder("child").setSprite(stroked).setZIndex(2).setOutlineZIndex(-0.5, "relative").build();
    const nodes = byId(new NodeBuilder("root").setZIndex(10, "absolute").addAttachments(child).build());

    expect(nodes.get("child")!.zIndex).toBe(12);
    expect(nodes.get("child_outline")!.zIndex).toBe(11.5);
  });
});

describe("mask inheritance", () => {
  it("passes masks to descendants until stopped", () => {
    const grandchild = new NodeBuilder("grandchild").build();
    const child = new NodeBuilder("child").addJoints(grandchild).build();
    const stopped = new NodeBuilder("stopped").stopInheritedCuts().build();
    const nodes = byId(new NodeBuilder("root").maskedBy("m").cutsForChildren().addJoints(child, stopped).build());

    expect(fillCuts(nodes.get("child")!)).toEqual(["m"]);
    expect(fillCuts(nodes.get("grandchild")!)).toEqual(["m"]);
    expect(nodes.get("stopped")!.cuts).toBeUndefined();
  });

  it("adds descendants to their ancestor's groups", () => {
    const child = new NodeBuilder("child").build();
    const nodes = byId(new NodeBuilder("root").addToRegion("m").addToRegion("c").regionsForChildren().addJoints(child).build());

    expect(nodes.get("child")!.regions).toEqual([
      { region: "m", subtract: undefined, outset: undefined, onlyWhereCut: undefined },
      { region: "c", outset: undefined },
    ]);
  });
});

describe("render group inheritance", () => {
  const path = (nodes: Map<string, RenderNode>, id: string) => renderGroupPath(nodes.get(id)!.renderGroup).map((g) => g.id);

  it("passes a group to descendants, nesting their own groups in it, until stopped", () => {
    const grandchild = new NodeBuilder("grandchild").build();
    const child = new NodeBuilder("child").addAttachments(grandchild).build();
    const own = new NodeBuilder("own").setRenderGroup("inner").build();
    const stopped = new NodeBuilder("stopped").stopInheritedRenderGroup().addJoints(new NodeBuilder("below").build()).build();
    const nodes = byId(
      new NodeBuilder("root").setRenderGroup("outer").renderGroupForChildren().addJoints(child, own, stopped).build(),
    );

    expect(path(nodes, "root")).toEqual(["outer"]);
    expect(path(nodes, "child")).toEqual(["outer"]);
    expect(path(nodes, "grandchild")).toEqual(["outer"]);
    expect(path(nodes, "own")).toEqual(["outer", "inner"]);
    expect(nodes.get("stopped")!.renderGroup).toBeUndefined();
    expect(nodes.get("below")!.renderGroup).toBeUndefined();
  });

  it("keeps a group to the node that set it without renderGroupForChildren", () => {
    const nodes = byId(new NodeBuilder("root").setRenderGroup("outer").addJoints(new NodeBuilder("child").build()).build());

    expect(nodes.get("child")!.renderGroup).toBeUndefined();
  });
});

describe("constraints", () => {
  const target = new NodeBuilder("target").moveBy(30, 40).setRotation(45).build();

  it("aims a node's local down axis at the target", () => {
    const aimed = new NodeBuilder("aimed").setAimAt("target", { x: 0, y: 0 }).build();
    const nodes = byId(new NodeBuilder("root").addJoints(target, aimed).build());
    const tip = world(nodes, "aimed", { x: 0, y: -1 });

    expectPoint(tip, { x: 30 / 50, y: 40 / 50 });
  });

  it("stretches an aimed node to reach the target", () => {
    const aimed = new NodeBuilder("aimed").setAimAt("target", { x: 0, y: 0 }, undefined, true).build();
    const nodes = byId(new NodeBuilder("root").addJoints(target, aimed).build());

    expectPoint(world(nodes, "aimed", { x: 0, y: -1 }), { x: 30, y: 40 });
  });

  it("pins a joint to a point in the target's local space", () => {
    const pinned = new NodeBuilder("pinned").setPinTo("target", { x: 0, y: 10 }).build();
    const nodes = byId(new NodeBuilder("root").addJoints(target, pinned).build());

    expectPoint(world(nodes, "pinned"), world(nodes, "target", { x: 0, y: 10 }));
  });

  it("keeps a pin on a target under a different parent", () => {
    const parent = new NodeBuilder("parent").moveBy(-50, 7).setRotation(20).scaleBy(2, 2);
    const pinned = new NodeBuilder("pinned").setPinTo("target").build();
    const nodes = byId(new NodeBuilder("root").addJoints(target, parent.addJoints(pinned).build()).build());

    expectPoint(world(nodes, "pinned"), { x: 30, y: 40 });
  });
});
