import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { imageSizeOf, readImageSize } from './adapters/image-size.ts';
import { PNG_SIGNATURE } from './constants.ts';

const pngHeader = (width: number, height: number): Buffer => {
  const header = Buffer.alloc(24);
  Buffer.from(PNG_SIGNATURE).copy(header);
  header.writeUInt32BE(width, 16);
  header.writeUInt32BE(height, 20);
  return header;
};

test('stock asset dimensions are read from PNG and JPEG headers; bad paths and missing images return null', () => {
  assert.deepEqual(imageSizeOf(pngHeader(4068, 3713)), [4068, 3713]);
  assert.deepEqual(imageSizeOf(Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 7, 8, 0x01, 0x90, 0x03, 0x20, 0xff, 0xd9])), [800, 400]);
  assert.equal(imageSizeOf(Buffer.from('bad')), null);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb2-stock-image-'));
  try {
    fs.writeFileSync(path.join(dir, 'stock.png'), pngHeader(100, 80));
    assert.deepEqual(readImageSize(dir, './stock.png?v=2'), [100, 80]);
    assert.equal(readImageSize(dir, '../stock.png'), null);
    assert.equal(readImageSize(dir, 'missing.jpg'), null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
