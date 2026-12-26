import { deflateSync } from "node:zlib";

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function buildCrcTable(): Uint32Array {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) === 1 ? 0xed_b8_83_20 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
}

const CRC_TABLE = buildCrcTable();

function crc32(buffer: Buffer): number {
  let crc = 0xff_ff_ff_ff;
  for (const byte of buffer) {
    const entry = CRC_TABLE[(crc ^ byte) & 0xff] ?? 0;
    crc = entry ^ (crc >>> 8);
  }
  return (crc ^ 0xff_ff_ff_ff) >>> 0;
}

function makePngChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, "ascii");
  const lengthBuf = Buffer.alloc(4);
  lengthBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lengthBuf, typeBuf, data, crcBuf]);
}

function isTrayGlyphPixel(x: number, y: number, size: number): boolean {
  const cx = (size - 1) / 2;
  const cy = (size - 1) / 2;
  const dx = x - cx;
  const dy = y - cy;
  const dist = Math.hypot(dx, dy);
  const outerRadius = size * 0.44;
  const innerRadius = size * 0.3;

  // Transit interchange ring around an interior diagonal X mark.
  if (dist >= innerRadius && dist <= outerRadius) {
    return true;
  }
  const bound = size * 0.19;
  if (Math.abs(dx) <= bound && Math.abs(dy) <= bound) {
    return Math.abs(Math.abs(dx) - Math.abs(dy)) <= Math.max(1, size * 0.08);
  }
  return false;
}

/**
 * Generates a monochrome RGBA PNG buffer suitable for macOS `Tray` template images
 * (`nativeImage.setTemplateImage(true)`), adapting automatically to Light and Dark menu bars.
 */
export function createTrayIconPngBuffer(size = 18): Buffer {
  const clampedSize = Math.max(16, Math.min(64, Math.round(size)));
  const stride = 1 + clampedSize * 4;
  const raw = Buffer.alloc(stride * clampedSize);

  for (let y = 0; y < clampedSize; y += 1) {
    const rowOffset = y * stride;
    // PNG filter type: None
    raw[rowOffset] = 0;
    for (let x = 0; x < clampedSize; x += 1) {
      const px = rowOffset + 1 + x * 4;
      if (isTrayGlyphPixel(x, y, clampedSize)) {
        raw[px] = 0;
        raw[px + 1] = 0;
        raw[px + 2] = 0;
        raw[px + 3] = 255;
      }
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(clampedSize, 0);
  ihdr.writeUInt32BE(clampedSize, 4);
  // 8-bit RGBA PNG header fields
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = deflateSync(raw);
  return Buffer.concat([
    PNG_SIGNATURE,
    makePngChunk("IHDR", ihdr),
    makePngChunk("IDAT", compressed),
    makePngChunk("IEND", Buffer.alloc(0)),
  ]);
}

export function createTrayIconDataUrl(size = 18): string {
  return `data:image/png;base64,${createTrayIconPngBuffer(size).toString("base64")}`;
}
