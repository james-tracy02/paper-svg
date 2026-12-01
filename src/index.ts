/* ------------------------------------------------------------------ *
 * paper-svg — skeletal node-tree engine for articulated SVG rigs.
 * ------------------------------------------------------------------ */

export type { Color, Vector2 } from "./types/primitives";

/* ---- core types ---- */
export type { Node, NodeOutline, NodeRegions, RegionJoin } from "./types/Node";
export type { DriverOutput, NodeDriver } from "./types/Driver";
export type { Pose } from "./types/Pose";
export type {
  Sprite,
  Shape,
  CustomSprite,
  CustomElement,
  SpriteGradient,
  SpriteLinearGradient,
  SpriteRadialGradient,
  SpriteGradientStop,
} from "./types/Sprite";
export type { Transform, Matrix2x2, MatrixTransform } from "./types/Transform";
export { mirrorTransform } from "./types/Transform";
export type { RenderGroup, RenderGroupOptions } from "./types/RenderGroup";
export { renderGroupPath } from "./types/RenderGroup";
export type { TransformState } from "./types/TransformState";
export type { ColorSlot, ColorDerive, ColorTone } from "./types/ColorSlot";
export { BASE_SLOT } from "./types/ColorSlot";

/* ---- builders ---- */
export { default as NodeBuilder } from "./types/NodeBuilder";
export { default as SpriteBuilder } from "./types/SpriteBuilder";

/* ---- render tree (headless) ---- */
export {
  flattenRenderTree,
  getRenderNodes,
  buildMaskSignature,
  measureGroupBounds,
} from "./render/RenderTree";
export type { RenderNode, RenderTree, GroupBounds, MeasureGroupBoundsOptions } from "./render/RenderTree";

/* ---- transform and drag math ---- */
export * from "./render/transform";
export * from "./render/utils/dragMath";
export * from "./render/utils/dragTransforms";
export * from "./render/utils/screenToSvg";
export { measureSpriteColumn } from "./render/spriteColumn";
export type { SpriteColumn, SpriteColumnOptions } from "./render/spriteColumn";

/* ---- sprite loader ---- */
export {
  makeSprite,
  makeImageSprite,
  makeSpriteFromFile,
  registerCustomSprite,
  unregisterCustomSprite,
  getSprite,
  withPlacement,
  SPRITE_ORIGIN_ID,
  isSvgFile,
} from "./sprites/loader";
export type { SpritePlacement } from "./sprites/loader";

/* ---- React renderer ---- */
export { default as Rig } from "./render/Rig";
export type { RigProps, RigHandle, RigEffects, GlowConfig, TintConfig } from "./render/Rig";
export { default as RigLayers } from "./render/RigLayers";
export type { RigLayersProps, RigNodeInteraction } from "./render/RigLayers";
export { createLivePoser } from "./render/livePose";
export type { LivePoser } from "./render/livePose";
export { useRenderNodes } from "./render/useRenderNodes";
export { bakePose } from "./render/pose";
export { resolveRotationPivot } from "./render/rotationPivot";
export type { RotationPivotOptions } from "./render/rotationPivot";

/* ---- animation ---- */
export type { Animation, PoseLayer, ValueCombine, ValueRules, WeightedLayer } from "./types/Animation";
export { layerPose } from "./animation/layerPose";
export { createAnimator } from "./animation/animator";
export type { Animator, AnimatorOptions, AddOptions, FadeOptions } from "./animation/animator";
export { runAnimator } from "./animation/runAnimator";
export type { FrameScheduler, RunAnimatorOptions } from "./animation/runAnimator";
export { useAnimator } from "./animation/useAnimator";
export type { UseAnimatorOptions } from "./animation/useAnimator";
export {
  linear,
  easeIn,
  easeOut,
  easeInOut,
  wave,
  oscillate,
  damp,
  keyframes,
  oneShot,
  continuous,
} from "./animation/helpers";
export type { Easing, Keyframe, Track } from "./animation/helpers";

/* ---- color transform (e.g. lighting) ---- */
export { ColorTransformProvider, useColorTransform } from "./render/context/ColorTransformContext";
export type { ColorTransform } from "./render/context/ColorTransformContext";

/* ---- shade (slots set with setShadowColorOf) ---- */
export { ShadeProvider, useShade } from "./render/context/ShadeContext";
export type { Shade } from "./render/context/ShadeContext";

/* ---- low-level React primitives (advanced) ---- */
export { default as SvgGroup } from "./render/Group";
export { default as SvgGroupOutline } from "./render/GroupOutline";
export { default as SvgSprite } from "./render/Sprite";
export { default as SvgMask } from "./render/Mask";
export { default as SpriteDefs } from "./render/SpriteDefs";
export { default as ClipPathDefs } from "./render/ClipPathDefs";
export { getRegions } from "./render/layerPlan";
export { getRenderGroupBounds } from "./render/spriteBounds";
export type { Bounds } from "./render/spriteBounds";
export { default as Pivots } from "./render/overlays/Pivots";
export { default as GlowFilter } from "./render/filters/GlowFilter";
export { default as TintFilter } from "./render/filters/TintFilter";
export { default as BlurFilter } from "./render/filters/BlurFilter";
export { SPRITE_ROOT_STYLE, getZoomVars } from "./render/hooks/useSpriteVisuals";
export { getPatternTile } from "./render/Pattern";
