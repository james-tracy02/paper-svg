import React, { useContext, useLayoutEffect, useRef, useState } from "react";
import { getSpriteTransform, matrixTransformToSvg, spriteUserSpace } from "./transform";
import { insetPathData, linearOf, multiplyLinear } from "./insetPath";
import type { Matrix2x2 } from "../types/Transform";
import type { Sprite } from "../types/Sprite";
import { outsetPathData } from "./outsetPath";
import { clipElements, uniteClipElements } from "./unitePaths";
import type { RegionDef } from "./layerPlan";
import { membership } from "./regions";
import type { RenderNode } from "./RenderTree";
import { bindPose, displayOf, joinRefs, PoseBindingsContext, prefixWriter, setAttr, type PoseBindings } from "./poseBindings";

const CLIP_PRECISION = 3;
const clipNodeTransform = (node: RenderNode) => matrixTransformToSvg(node.matrix, CLIP_PRECISION);

/** Ref callback factory for a clip shape of `node`: its transform as rendered, and its path if driven. */
type BindClip = (
  rendered: string,
  path?: (node: RenderNode) => string | undefined,
) => ((element: Element | null) => void) | undefined;

const clipBinder =
  (bindings: PoseBindings | null, node: RenderNode): BindClip =>
  (rendered, path) =>
    joinRefs<Element>(
      bindPose<Element>(bindings, node.id, (element) => {
        const writeTransform = prefixWriter(node.id, "transform", clipNodeTransform(node), rendered, clipNodeTransform)(element);
        return (get) => {
          writeTransform(get);
          const posed = path && get(node.id);
          if (posed) setAttr(element, "d", path(posed));
        };
      }),
      // A hidden member stays in the clip-path with display none, which leaves it out of the clip (see displayOf).
      (element) => element && setAttr(element, "display", displayOf(node)),
    );

/** The primitive shapes as path data, in the same box their elements draw (see Sprite). */
const PRIMITIVE_PATHS: Partial<Record<string, string>> = {
  rect: "M -5 -5 H 5 V 5 H -5 Z",
  ellipse: "M -5 0 A 5 5 0 1 0 5 0 A 5 5 0 1 0 -5 0 Z",
  half_circle: "M -5 0 A 5 5 0 0 0 5 0 L -5 0 Z",
};

/**
 * How far a stroked member joining with `inset` is inset, as a fraction of its outline width. Half would stop exactly
 * at the outline's inner edge; a little less tucks the clipped content under the outline, so no pixels show through
 * between the two antialiased edges.
 */
const CLIP_INSET = 0.45;

const isStroked = (node: RenderNode) => (node.sprite.strokeWidth ?? 0) > 0 && node.sprite.stroke !== "none";

/**
 * Render a bare shape element for use inside <clipPath>.
 * No <g> wrappers — browsers treat <g> inside <clipPath> as empty.
 * The node's world matrix and sprite transform are concatenated
 * into a single transform string applied directly on the shape.
 *
 * Custom sprites need an extra translate(-w/2, -h/2) to re-centre
 * the path geometry, which is authored with top-left at the origin.
 *
 * `outset` grows the shape by that much; otherwise `inset` (world units) shrinks it, so what the clip-path draws
 * stops at the inner edge of the member's outline, as an inset mask does. An inset shape is offset in the space of
 * its world stretch (see insetPathData), so a live pose rewrites its path only when the stretch changes.
 */
const renderClipElement = (
  node: RenderNode,
  sprite: Sprite,
  nodeTransform: string,
  spriteTransform: string,
  key: string,
  outset: number | undefined,
  inset: number,
  bind: BindClip,
) => {
  const combinedTransform = `${nodeTransform} ${spriteTransform}`;
  const shape = sprite.shape ?? "ellipse";
  const insetting = !outset && inset > 0;
  // The world's linear map of the space the sprite's paths are drawn in (node, sprite and custom sprite root).
  const spaceOf = (at: RenderNode): Matrix2x2 => spriteUserSpace(at.matrix, sprite).matrix;
  const shaped = (d: string, linear: Matrix2x2) =>
    outset ? outsetPathData(d, outset) : insetting ? insetPathData(d, inset, linear) : d;
  // Rewrites an inset path under a live pose; undefined when nothing needs rewriting.
  const insetWriter = (d: string, elementLinear?: Matrix2x2) =>
    insetting
      ? (at: RenderNode) => shaped(d, elementLinear ? multiplyLinear(spaceOf(at), elementLinear) : spaceOf(at))
      : undefined;

  if (sprite.customSprite) {
    const { elements } = sprite.customSprite;
    const rootTransform = [combinedTransform, getSpriteTransform(sprite.customSprite, 4)].join(" ");
    // Several filled elements draw as one path, merged once, so the browser never merges their shared edges.
    const united = uniteClipElements(elements, sprite.clipPathIndices);
    if (united)
      return (
        <path
          key={key}
          ref={bind(rootTransform, insetWriter(united))}
          d={shaped(united, spaceOf(node))}
          transform={rootTransform}
        />
      );
    return clipElements(elements, sprite.clipPathIndices).map(({ element, index }) => {
      const t = [rootTransform, element.transform].filter(Boolean).join(" ");
      const elementLinear = linearOf(element.transform);
      return (
        <path
          key={`${key}_${index}`}
          ref={bind(t, insetWriter(element.d!, elementLinear))}
          d={shaped(element.d!, multiplyLinear(spaceOf(node), elementLinear))}
          transform={t}
        />
      );
    });
  }
  if (sprite.dynamicPath) {
    const drivenPath = (at: RenderNode) => at.sprite.dynamicPath && shaped(at.sprite.dynamicPath, spaceOf(at));
    return (
      <path
        key={key}
        ref={bind(combinedTransform, drivenPath)}
        d={shaped(sprite.dynamicPath, spaceOf(node))}
        transform={combinedTransform}
      />
    );
  }
  if (!sprite.fill || sprite.fill === "none") return null;
  const primitive = PRIMITIVE_PATHS[shape];
  if (insetting && primitive)
    return (
      <path
        key={key}
        ref={bind(combinedTransform, insetWriter(primitive))}
        d={shaped(primitive, spaceOf(node))}
        transform={combinedTransform}
      />
    );
  if (shape === "rect") return <rect key={key} ref={bind(combinedTransform)} x={-5} y={-5} width={10} height={10} transform={combinedTransform} />;
  if (shape === "half_circle")
    return <path key={key} ref={bind(combinedTransform)} d={PRIMITIVE_PATHS.half_circle} transform={combinedTransform} />;
  if (shape === "line")
    return <line key={key} ref={bind(combinedTransform)} x1={0} y1={-5} x2={0} y2={5} strokeWidth={1} stroke="black" transform={combinedTransform} />;
  return <ellipse key={key} ref={bind(combinedTransform)} rx={5} ry={5} transform={combinedTransform} />;
};

/**
 * World units per pixel of stroke width: outlines are non-scaling strokes `width × --zoom` screen pixels wide, so
 * this is `--zoom` over the screen pixels per world unit where the clip-paths are used. It doesn't change with zoom
 * (both scale together). 1 until measured, and where there's no layout (server rendering, tests).
 */
const useStrokeUnit = (ref: React.RefObject<SVGDefsElement | null>) => {
  const [unit, setUnit] = useState(1);
  useLayoutEffect(() => {
    const el = ref.current;
    const host = el?.parentElement as unknown as SVGGraphicsElement | null;
    const ctm = typeof host?.getScreenCTM === "function" ? host.getScreenCTM() : null;
    if (!el || !ctm) return;
    const scale = Math.sqrt(Math.abs(ctm.a * ctm.d - ctm.b * ctm.c));
    if (!scale) return;
    const zoom = parseFloat(getComputedStyle(el).getPropertyValue("--zoom")) || 1;
    const next = Number((zoom / scale).toFixed(4));
    setUnit((prev) => (Math.abs(prev - next) < 1e-4 ? prev : next));
  });
  return unit;
};

type ClipPathDefsProps = {
  /** The regions to draw as clip-paths, with their members as they stand. */
  defs: RegionDef[];
};

/**
 * Region shapes as <clipPath>s: each member's shape, whatever its fill or colours (see regions.ts).
 *
 * An outline node shares its owner's shape and region joins, so both are members. A clip-path draws only shapes,
 * so the outline node is skipped when its owner is drawn too: Chromium unions a clip-path's children into one
 * path, and two exactly coincident copies of a shape make that union fail at some transforms, leaving the
 * clip-path dropping most of its area (a thigh's sock vanishing at one abdomen angle).
 */
const ClipPathDefs: React.FC<ClipPathDefsProps> = ({ defs }) => {
  const bindings = useContext(PoseBindingsContext);
  const ref = useRef<SVGDefsElement>(null);
  const strokeUnit = useStrokeUnit(ref);
  if (defs.length === 0) return null;

  return (
    <defs ref={ref}>
      {defs.map((def) => (
        <clipPath key={def.key} id={def.id} clipPathUnits="userSpaceOnUse">
          {def.nodes.map((node) => {
            // Hidden members stay under a Rig, so a pose can show them again without a render.
            if (node.noSprite || (node.hidden && !bindings)) return null;
            if (node.outlineOf !== undefined && def.nodes.some((owner) => owner.id === node.outlineOf)) return null;
            const nodeTransform = clipNodeTransform(node);
            const spriteTransform = getSpriteTransform(node.sprite, CLIP_PRECISION);
            const sprite = { ...node.sprite, fill: "white", colors: {} };
            const member = membership(node, def.region);
            // Half the outline is inside the shape: leaving (most of) it out stops what the clip-path draws at the outline.
            const inset = member?.inset && isStroked(node) ? (node.sprite.strokeWidth ?? 0) * CLIP_INSET * strokeUnit : 0;
            return renderClipElement(
              node,
              sprite,
              nodeTransform,
              spriteTransform,
              node.id,
              member?.outset,
              inset,
              clipBinder(bindings, node),
            );
          })}
        </clipPath>
      ))}
    </defs>
  );
};

export default React.memo(ClipPathDefs);
