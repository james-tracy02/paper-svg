import { useEffect, useState } from "react";

// Cells along the image's longer side. The hit area's edges land within one cell of the drawn ones.
const GRID = 128;
// Pixels fainter than this (out of 255) don't count as drawn, so soft shadows and antialiasing fringes stay unclickable.
const ALPHA_THRESHOLD = 32;

// By href: the hit path once traced (null when it can't be: the image failed to load or taints the canvas), or the
// trace under way.
const cache = new Map<string, string | null | Promise<string | null>>();

/**
 * The opaque pixels of `alpha` (a `cols` x `rows` grid) as rectangles in a `width` x `height` box. Each row's runs are
 * merged with the identical runs of the rows below, so a solid shape takes a few rectangles rather than one per row.
 */
const tracePath = (alpha: Uint8ClampedArray, cols: number, rows: number, width: number, height: number) => {
  const sx = width / cols;
  const sy = height / rows;
  const runsOf = (y: number) => {
    const runs: [number, number][] = [];
    let start = -1;
    for (let x = 0; x <= cols; x++) {
      const on = x < cols && alpha[(y * cols + x) * 4 + 3] >= ALPHA_THRESHOLD;
      if (on && start < 0) start = x;
      else if (!on && start >= 0) {
        runs.push([start, x]);
        start = -1;
      }
    }
    return runs;
  };
  const parts: string[] = [];
  // Open rectangles by run, with the row they started on.
  let open = new Map<string, number>();
  const close = (key: string, top: number, bottom: number) => {
    const [x0, x1] = key.split(",").map(Number);
    const r = (n: number) => Math.round(n * 100) / 100;
    parts.push(`M${r(x0 * sx)} ${r(top * sy)}H${r(x1 * sx)}V${r(bottom * sy)}H${r(x0 * sx)}Z`);
  };
  for (let y = 0; y <= rows; y++) {
    const next = new Map<string, number>();
    for (const [x0, x1] of y < rows ? runsOf(y) : []) {
      const key = `${x0},${x1}`;
      next.set(key, open.get(key) ?? y);
      open.delete(key);
    }
    open.forEach((top, key) => close(key, top, y));
    open = next;
  }
  return parts.join("");
};

const trace = (href: string, width: number, height: number): Promise<string | null> =>
  new Promise((resolve) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      try {
        const scale = GRID / Math.max(image.naturalWidth, image.naturalHeight, 1);
        const cols = Math.max(1, Math.round(image.naturalWidth * Math.min(scale, 1)));
        const rows = Math.max(1, Math.round(image.naturalHeight * Math.min(scale, 1)));
        const canvas = document.createElement("canvas");
        canvas.width = cols;
        canvas.height = rows;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return resolve(null);
        ctx.drawImage(image, 0, 0, cols, rows);
        resolve(tracePath(ctx.getImageData(0, 0, cols, rows).data, cols, rows, width, height));
      } catch {
        // A cross-origin image without CORS taints the canvas; it keeps its whole box as its hit area.
        resolve(null);
      }
    };
    image.onerror = () => resolve(null);
    image.src = href;
  });

/**
 * A path covering the drawn (non-transparent) pixels of the image at `href`, drawn in a `width` x `height` box, for
 * hit testing: browsers hit an <image> anywhere in its box, transparent pixels included. Null until traced, or when it
 * can't be.
 */
export const useImageHitPath = (href: string | undefined, width: number, height: number): string | null => {
  const key = href ? `${width}x${height} ${href}` : "";
  const cached = key ? cache.get(key) : undefined;
  const [path, setPath] = useState<{ key: string; path: string | null } | null>(null);

  useEffect(() => {
    if (!href) return;
    const current = cache.get(key);
    if (current === undefined || current instanceof Promise) {
      let cancelled = false;
      const pending = current ?? trace(href, width, height);
      if (!current) {
        cache.set(key, pending);
        pending.then((result) => cache.set(key, result));
      }
      pending.then((result) => {
        if (!cancelled) setPath({ key, path: result });
      });
      return () => {
        cancelled = true;
      };
    }
  }, [key, href, width, height]);

  if (!key) return null;
  if (cached !== undefined && !(cached instanceof Promise)) return cached;
  return path?.key === key ? path.path : null;
};
