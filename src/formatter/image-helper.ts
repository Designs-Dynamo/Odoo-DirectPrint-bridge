import { logger } from '../utils/logger';

export interface ImagePayload {
  width: number;
  height: number;
  rgba: string; // base64 of RGBA byte array
}

export function rgbaToRaster(width: number, height: number, rgbaBuffer: Buffer): Buffer {
  const targetWidthBytes = Math.ceil(width / 8);
  const rasterBuffer = Buffer.alloc(targetWidthBytes * height);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const rgbaIdx = (y * width + x) * 4;
      if (rgbaIdx + 3 >= rgbaBuffer.length) continue;

      const r = rgbaBuffer[rgbaIdx];
      const g = rgbaBuffer[rgbaIdx + 1];
      const b = rgbaBuffer[rgbaIdx + 2];
      const a = rgbaBuffer[rgbaIdx + 3];

      let isBlack = false;
      if (a > 50) {
        const gray = 0.299 * r + 0.587 * g + 0.114 * b;
        isBlack = gray < 128;
      }

      if (isBlack) {
        const byteIdx = y * targetWidthBytes + Math.floor(x / 8);
        const bitIdx = 7 - (x % 8);
        rasterBuffer[byteIdx] |= (1 << bitIdx);
      }
    }
  }

  return rasterBuffer;
}

export function bmpToRaster(bmpBuffer: Buffer): { width: number; height: number; raster: Buffer } {
  if (bmpBuffer[0] !== 0x42 || bmpBuffer[1] !== 0x4D) {
    throw new Error('Invalid BMP file: Magic header mismatch');
  }

  const dataOffset = bmpBuffer.readUInt32LE(10);
  const width = bmpBuffer.readInt32LE(18);
  const height = Math.abs(bmpBuffer.readInt32LE(22));
  const bpp = bmpBuffer.readUInt16LE(28);

  logger.info(`Parsing BMP image: width=${width}, height=${height}, bpp=${bpp}`);

  if (bpp !== 24 && bpp !== 32) {
    throw new Error(`Unsupported BMP depth: ${bpp}bpp. Only 24-bit or 32-bit uncompressed BMP is supported.`);
  }

  const rgbaBuffer = Buffer.alloc(width * height * 4);
  const rowSize = Math.floor((bpp * width + 31) / 32) * 4;

  for (let y = 0; y < height; y++) {
    const rawHeight = bmpBuffer.readInt32LE(22);
    const targetY = rawHeight > 0 ? (height - 1 - y) : y;
    const rowOffset = dataOffset + y * rowSize;

    for (let x = 0; x < width; x++) {
      const targetIdx = (targetY * width + x) * 4;
      if (bpp === 24) {
        const b = bmpBuffer[rowOffset + x * 3];
        const g = bmpBuffer[rowOffset + x * 3 + 1];
        const r = bmpBuffer[rowOffset + x * 3 + 2];
        rgbaBuffer[targetIdx] = r;
        rgbaBuffer[targetIdx + 1] = g;
        rgbaBuffer[targetIdx + 2] = b;
        rgbaBuffer[targetIdx + 3] = 255;
      } else if (bpp === 32) {
        const b = bmpBuffer[rowOffset + x * 4];
        const g = bmpBuffer[rowOffset + x * 4 + 1];
        const r = bmpBuffer[rowOffset + x * 4 + 2];
        const a = bmpBuffer[rowOffset + x * 4 + 3];
        rgbaBuffer[targetIdx] = r;
        rgbaBuffer[targetIdx + 1] = g;
        rgbaBuffer[targetIdx + 2] = b;
        rgbaBuffer[targetIdx + 3] = a;
      }
    }
  }

  const raster = rgbaToRaster(width, height, rgbaBuffer);
  return { width, height, raster };
}
