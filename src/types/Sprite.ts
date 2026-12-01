import type { Color } from "./primitives";
import type { Transform } from "./Transform";

export type Shape = "ellipse" | "rect" | "fuzzy" | "soft" | "line" | "half_circle";
export type SpriteGradientStop = {
  offset: number;
  color: Color;
  opacity?: number;
};

export type SpriteLinearGradient = {
  type: "linear";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  stops: SpriteGradientStop[];
};

export type SpriteRadialGradient = {
  type: "radial";
  cx: number;
  cy: number;
  r: number;
  fx?: number;
  fy?: number;
  stops: SpriteGradientStop[];
};

export type SpriteGradient = SpriteLinearGradient | SpriteRadialGradient;

export type Sprite = Transform & {
  fill?: Color;
  fillGradient?: SpriteGradient;
  fillGradients?: Record<string, SpriteGradient>;
  /** SVG gradientTransform used instead of one built from the sprite's bounds (set for shared gradient spaces). */
  gradientTransform?: string;
  gradientOffset?: {
    x: number;
    y: number;
  };
  gradientScale?: {
    x: number;
    y: number;
  };
  stroke?: Color;
  strokeWidth?: number;
  shape?: Shape;
  customSprite?: CustomSprite;
  colors?: Record<string, Color>;
  /**
   * Slots painted as the shade of another (`setShadowColorOf`), as target key to source key (`color2: "color0"`).
   * `colors` holds the source color in each target, for wherever no shade is provided (see ShadeProvider).
   */
  shadowOf?: Record<string, string>;
  inheritStrokeColors?: Record<string, boolean>;
  strokeColors?: Record<string, Color>;
  opacity?: number;
  pattern?: Sprite;
  patternFills?: Record<number, Sprite>;
  /**
   * As a pattern tile: the distance between repeats, in the custom sprite's units. Smaller than the sprite's size,
   * neighboring repeats overlap instead of leaving gaps where the drawing doesn't fill its bounds. Defaults to the
   * custom sprite's size.
   */
  patternRepeat?: { width: number; height: number };
  dynamicPath?: string;
  href?: string;
  lineCap?: "butt" | "round" | "square";
  lineJoin?: "miter" | "round" | "bevel";
  /**
   * Gaussian blur, 0–5, relative to the sprite's size: 1 softens any sprite as much as a 1px blur softens a primitive
   * shape (whose box is 10 units), whatever units a custom sprite's SVG was drawn in (see spriteBlurRadius).
   */
  blur?: number;
  maskScale?: {
    x: number;
    y: number;
  };
  clipPathIndices?: number[];
};

export type CustomSprite = Transform & {
  id: string;
  colors: number;
  strokeColors: number;
  elements: CustomElement[];
  /** Raster upload: rendered as an <image> instead of elements. */
  image?: {
    href: string;
    width: number;
    height: number;
  };
  offsetX?: number;
  offsetY?: number;
  size?: {
    width: number;
    height: number;
  };
  bounds?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  /** Center of the drawn bounds, in element space. */
  origin?: {
    x: number;
    y: number;
  };
  /**
   * The point the sprite is placed, scaled and rotated about, in element space, when the SVG marks one with an
   * element whose id is `SPRITE_ORIGIN_ID`. Unset, the sprite pivots on `origin`.
   */
  pivot?: {
    x: number;
    y: number;
  };
};

export type CustomElement = {
  transform?: string;
  d?: string;
  colorKey?: string;
  strokeColorKey?: string;
  noStroke?: boolean;
  noFill?: boolean;
};
