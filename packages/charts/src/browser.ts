export * from "./svg.js";
export type { PngRenderOptions, RenderedChartPng } from "./png.js";

const BROWSER_PNG_ERROR =
  "PNG export via @resvg/resvg-js requires a Node or Bun runtime. Use renderChartSvg in the browser.";

export function getBundledFontPaths(): readonly string[] {
  return [];
}

export function svgToPng(): never {
  throw new Error(BROWSER_PNG_ERROR);
}

export function renderChartPng(): never {
  throw new Error(BROWSER_PNG_ERROR);
}
