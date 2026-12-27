import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { Resvg, type ResvgRenderOptions } from "@resvg/resvg-js";
import { readPngDimensions } from "./contrast.js";
import { renderChartSvg } from "./render.js";
import { CHART_DIMENSION_PX, type ChartSpec } from "./types.js";

const BUNDLED_FONT_FILES = [
  "Figtree-Regular.ttf",
  "Figtree-Italic.ttf",
  "Figtree-SemiBold.ttf",
  "Figtree-SemiBoldItalic.ttf",
  "Figtree-Bold.ttf",
  "Figtree-BoldItalic.ttf",
] as const;

export interface PngRenderOptions {
  /** Override target square output width in px (defaults to CHART_DIMENSION_PX = 2000). */
  readonly width?: number;
  /** Additional local TTF/OTF font files to register with @resvg/resvg-js. */
  readonly fontFiles?: readonly string[];
  /** Load host system fonts in addition to bundled Figtree fonts (default false for determinism). */
  readonly loadSystemFonts?: boolean;
}

export interface RenderedChartPng {
  readonly png: Uint8Array;
  readonly width: number;
  readonly height: number;
  readonly svg: string;
}

export function getBundledFontPaths(): readonly string[] {
  const currentDir = import.meta.dirname;
  const candidateDirs = [
    resolve(currentDir, "../assets/fonts"),
    resolve(currentDir, "../../assets/fonts"),
  ];

  for (const dir of candidateDirs) {
    const paths = BUNDLED_FONT_FILES.map((filename) => resolve(dir, filename));
    if (paths.every((fontPath) => existsSync(fontPath))) {
      return paths;
    }
  }

  return [];
}

function parseSvgWidthPx(svg: string): number {
  const match = /<svg[^>]*\bwidth="(\d+(?:\.\d+)?)"/u.exec(svg);
  if (match?.[1] === undefined) {
    return CHART_DIMENSION_PX;
  }
  const parsed = Math.round(Number(match[1]));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : CHART_DIMENSION_PX;
}

export function svgToPng(svg: string, options: PngRenderOptions = {}): Uint8Array {
  const targetWidth = options.width ?? parseSvgWidthPx(svg);
  const bundledFonts = getBundledFontPaths();
  const fontFiles = [...bundledFonts, ...(options.fontFiles ?? [])];
  const loadSystemFonts = options.loadSystemFonts ?? fontFiles.length === 0;

  const resvgOptions: ResvgRenderOptions = {
    fitTo: {
      mode: "width",
      value: targetWidth,
    },
    font: {
      fontFiles,
      loadSystemFonts,
      defaultFontFamily: "Figtree",
      sansSerifFamily: "Figtree",
    },
    shapeRendering: 2,
    textRendering: 2,
    logLevel: "error",
  };

  const resvg = new Resvg(svg, resvgOptions);
  return resvg.render().asPng();
}

export function renderChartPng(spec: ChartSpec, options: PngRenderOptions = {}): RenderedChartPng {
  const svg = renderChartSvg(spec);
  const png = svgToPng(svg, options);
  const { width, height } = readPngDimensions(png);
  return { png, width, height, svg };
}
