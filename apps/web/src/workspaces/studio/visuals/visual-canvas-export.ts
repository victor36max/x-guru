import { CHART_DIMENSION_PX, readPngDimensions } from "@x-guru/charts";

export interface ExportedPngResult {
  readonly blob: Blob;
  readonly width: number;
  readonly height: number;
  readonly byteLength: number;
  readonly filename: string;
}

function loadSvgImage(svg: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.width = CHART_DIMENSION_PX;
    img.height = CHART_DIMENSION_PX;
    img.addEventListener(
      "load",
      () => {
        resolve(img);
      },
      { once: true },
    );
    img.addEventListener(
      "error",
      () => {
        reject(new Error("Could not rasterize SVG into an image element."));
      },
      { once: true },
    );
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob === null) {
        reject(new Error("Browser canvas could not encode a PNG blob."));
        return;
      }
      resolve(blob);
    }, "image/png");
  });
}

export async function rasterizeSvgToVerifiedPng(
  svg: string,
  filename: string,
): Promise<ExportedPngResult> {
  const img = await loadSvgImage(svg);
  const canvas = document.createElement("canvas");
  canvas.width = CHART_DIMENSION_PX;
  canvas.height = CHART_DIMENSION_PX;
  const ctx = canvas.getContext("2d");
  if (ctx === null) {
    throw new Error("2D canvas context is unavailable in this browser.");
  }
  ctx.drawImage(img, 0, 0, CHART_DIMENSION_PX, CHART_DIMENSION_PX);
  const blob = await canvasToPngBlob(canvas);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const dims = readPngDimensions(bytes);
  if (dims.width !== CHART_DIMENSION_PX || dims.height !== CHART_DIMENSION_PX) {
    throw new Error(
      `Expected ${String(CHART_DIMENSION_PX)}x${String(CHART_DIMENSION_PX)} PNG, got ${String(dims.width)}x${String(dims.height)}.`,
    );
  }
  return {
    blob,
    width: dims.width,
    height: dims.height,
    byteLength: bytes.byteLength,
    filename,
  };
}

export function triggerPngDownload(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.style.display = "none";
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 1500);
}
