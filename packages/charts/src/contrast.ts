export const WCAG_AA_NORMAL_TEXT_RATIO = 4.5;
export const WCAG_AA_LARGE_TEXT_RATIO = 3;

export interface PngDimensions {
  readonly width: number;
  readonly height: number;
}

function parseHexChannel(hex: string, offset: number): number {
  const value = Number.parseInt(hex.slice(offset, offset + 2), 16);
  if (Number.isNaN(value)) {
    throw new TypeError(`Invalid hex color: ${hex}`);
  }
  return value / 255;
}

function linearizeChannel(channel: number): number {
  if (channel <= 0.03928) {
    return channel / 12.92;
  }
  return ((channel + 0.055) / 1.055) ** 2.4;
}

export function getRelativeLuminance(hexColor: string): number {
  const cleaned = hexColor.trim().replace(/^#/u, "");
  const expanded =
    cleaned.length === 3
      ? `${cleaned[0] ?? ""}${cleaned[0] ?? ""}${cleaned[1] ?? ""}${cleaned[1] ?? ""}${cleaned[2] ?? ""}${cleaned[2] ?? ""}`
      : cleaned;
  if (!/^[0-9a-fA-F]{6}$/u.test(expanded)) {
    throw new TypeError(`Invalid hex color: ${hexColor}`);
  }
  const r = linearizeChannel(parseHexChannel(expanded, 0));
  const g = linearizeChannel(parseHexChannel(expanded, 2));
  const b = linearizeChannel(parseHexChannel(expanded, 4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function getContrastRatio(foregroundHex: string, backgroundHex: string): number {
  const lumA = getRelativeLuminance(foregroundHex);
  const lumB = getRelativeLuminance(backgroundHex);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return Math.round(((lighter + 0.05) / (darker + 0.05)) * 100) / 100;
}

export function checkWcagAaContrast(
  foregroundHex: string,
  backgroundHex: string,
  largeText = false,
): { readonly ratio: number; readonly passes: boolean; readonly requiredRatio: number } {
  const ratio = getContrastRatio(foregroundHex, backgroundHex);
  const requiredRatio = largeText ? WCAG_AA_LARGE_TEXT_RATIO : WCAG_AA_NORMAL_TEXT_RATIO;
  return {
    ratio,
    passes: ratio >= requiredRatio,
    requiredRatio,
  };
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;

export function readPngDimensions(bytes: Uint8Array): PngDimensions {
  if (bytes.length < 24) {
    throw new Error("PNG buffer is too short to contain an IHDR header.");
  }
  for (const [idx, expected] of PNG_SIGNATURE.entries()) {
    if (bytes[idx] !== expected) {
      throw new Error("Buffer does not start with a valid PNG signature.");
    }
  }
  const ihdrType = String.fromCodePoint(
    bytes[12] ?? 0,
    bytes[13] ?? 0,
    bytes[14] ?? 0,
    bytes[15] ?? 0,
  );
  if (ihdrType !== "IHDR") {
    throw new Error(`Expected PNG IHDR chunk, found "${ihdrType}".`);
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return {
    width: view.getUint32(16, false),
    height: view.getUint32(20, false),
  };
}
