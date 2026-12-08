import fs from 'node:fs';
import { IMAGE_FILE_READ_MODE, IMAGE_HEADER_BYTES, JPEG_END, JPEG_MARKER, JPEG_SCAN, JPEG_SEGMENT_LENGTH_BYTES, JPEG_SOF_HEIGHT_OFFSET, JPEG_SOF_MARKERS, JPEG_SOF_MIN_LENGTH, JPEG_SOF_WIDTH_OFFSET, JPEG_START, PNG_HEADER_SIZE, PNG_SIGNATURE, PNG_SIZE_OFFSET } from '../constants.ts';
import { IMAGE_EXTENSION } from '../keys.ts';
import { localPath } from '../domain/scripts.ts';
import { localFile } from './scripts.ts';

export type ImageSize = readonly [number, number];
const validSize = (width: number, height: number): ImageSize | null => width > 0 && height > 0 ? [width, height] : null;

export function imageSizeOf(header: Buffer): ImageSize | null {
  if (header.length >= PNG_HEADER_SIZE && header.subarray(0, PNG_SIGNATURE.length).equals(Buffer.from(PNG_SIGNATURE))) {
    return validSize(header.readUInt32BE(PNG_SIZE_OFFSET), header.readUInt32BE(PNG_SIZE_OFFSET + Int32Array.BYTES_PER_ELEMENT));
  }
  if (header[0] !== JPEG_MARKER || header[1] !== JPEG_START) return null;
  let offset = JPEG_SEGMENT_LENGTH_BYTES;
  while (offset + JPEG_SEGMENT_LENGTH_BYTES <= header.length) {
    if (header[offset++] !== JPEG_MARKER) return null;
    while (header[offset] === JPEG_MARKER) offset++;
    const marker = header[offset++];
    if (marker === undefined || marker === JPEG_END || marker === JPEG_SCAN || offset + JPEG_SEGMENT_LENGTH_BYTES > header.length) return null;
    const length = header.readUInt16BE(offset);
    if (length < JPEG_SEGMENT_LENGTH_BYTES || offset + length > header.length) return null;
    if (JPEG_SOF_MARKERS.includes(marker) && length >= JPEG_SOF_MIN_LENGTH) {
      return validSize(header.readUInt16BE(offset + JPEG_SOF_WIDTH_OFFSET), header.readUInt16BE(offset + JPEG_SOF_HEIGHT_OFFSET));
    }
    offset += length;
  }
  return null;
}

export function readImageSize(gameDir: string, reference: string): ImageSize | null {
  const relative = localPath(reference);
  if (!relative || !IMAGE_EXTENSION.test(relative)) return null;
  try {
    const file = localFile(fs.realpathSync(gameDir), relative);
    if (!file) return null;
    const descriptor = fs.openSync(file, IMAGE_FILE_READ_MODE);
    try {
      const header = Buffer.alloc(IMAGE_HEADER_BYTES);
      const bytes = fs.readSync(descriptor, header, 0, header.length, 0);
      return imageSizeOf(header.subarray(0, bytes));
    } finally {
      fs.closeSync(descriptor);
    }
  } catch {
    return null;
  }
}
