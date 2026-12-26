import { clamp } from "../text-utils.js";
import type { QuadrantPoint } from "../types.js";

export interface PlacedBox {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export interface PlotBounds {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
  readonly width: number;
  readonly height: number;
  readonly centerX: number;
  readonly centerY: number;
}

export interface MappedPoint {
  readonly point: QuadrantPoint;
  readonly px: number;
  readonly py: number;
}

const LABEL_OFFSETS: readonly (readonly [number, number])[] = [
  [0, 0],
  [0, 74],
  [0, -74],
  [136, 0],
  [-136, 0],
  [0, 148],
  [0, -148],
  [136, 74],
  [-136, -74],
];

function boxesOverlap(a: PlacedBox, b: PlacedBox): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

export function mapQuadrantPoints(
  points: readonly QuadrantPoint[],
  bounds: PlotBounds,
): { readonly mapped: readonly MappedPoint[]; readonly initialBoxes: PlacedBox[] } {
  const mapped: MappedPoint[] = points.map((point) => ({
    point,
    px: bounds.left + 110 + ((clamp(point.x, -100, 100) + 100) / 200) * (bounds.width - 220),
    py: bounds.top + 104 + ((100 - clamp(point.y, -100, 100)) / 200) * (bounds.height - 208),
  }));
  const initialBoxes: PlacedBox[] = mapped.map(({ px, py }) => ({
    left: px - 30,
    top: py - 30,
    right: px + 30,
    bottom: py + 30,
  }));
  return { mapped, initialBoxes };
}

export function chooseLabelPosition(
  mapped: MappedPoint,
  pillW: number,
  pillH: number,
  bounds: PlotBounds,
  placedBoxes: PlacedBox[],
): { readonly boxX: number; readonly boxY: number } {
  const baseX = clamp(mapped.px - pillW / 2, bounds.left + 18, bounds.right - 18 - pillW);
  const baseY = clamp(
    clamp(mapped.point.y, -100, 100) > 72 ? mapped.py + 34 : mapped.py - 34 - pillH,
    bounds.top + 68,
    bounds.bottom - 68 - pillH,
  );
  for (const [dx, dy] of LABEL_OFFSETS) {
    const cx = clamp(baseX + dx, bounds.left + 18, bounds.right - 18 - pillW);
    const cy = clamp(baseY + dy, bounds.top + 68, bounds.bottom - 68 - pillH);
    const box: PlacedBox = {
      left: cx - 8,
      top: cy - 8,
      right: cx + pillW + 8,
      bottom: cy + pillH + 8,
    };
    if (!placedBoxes.some((existing) => boxesOverlap(existing, box))) {
      placedBoxes.push(box);
      return { boxX: cx, boxY: cy };
    }
  }
  placedBoxes.push({
    left: baseX - 8,
    top: baseY - 8,
    right: baseX + pillW + 8,
    bottom: baseY + pillH + 8,
  });
  return { boxX: baseX, boxY: baseY };
}
