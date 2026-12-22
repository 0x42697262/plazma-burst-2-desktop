import { GROWTH_FACTOR, I16_MAX, I16_MIN, I8_MAX, I8_MIN, STRING_BYTES_MAX, U16_MAX, U32_MAX, U8_MAX, VARINT_BASE, WRITER_START_BYTES } from '../constants.ts';
import { DOMAIN_TEXT } from '../text.ts';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, Number.isFinite(value) ? Math.round(value) : 0));
export const clampU8 = (value: number): number => clamp(value, 0, U8_MAX);
export const clampU16 = (value: number): number => clamp(value, 0, U16_MAX);
export const clampU32 = (value: number): number => clamp(value, 0, U32_MAX);
export const clampI8 = (value: number): number => clamp(value, I8_MIN, I8_MAX);
export const clampI16 = (value: number): number => clamp(value, I16_MIN, I16_MAX);

export const utf8Of = (text: string): Uint8Array => encoder.encode(text).subarray(0, STRING_BYTES_MAX);

export function joinBytes(parts: readonly Uint8Array[]): Uint8Array {
  const joined = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    joined.set(part, offset);
    offset += part.length;
  }
  return joined;
}

export class ByteWriter {
  #buffer = new Uint8Array(WRITER_START_BYTES);
  #view = new DataView(this.#buffer.buffer);
  #length = 0;

  get length(): number { return this.#length; }

  #room(bytes: number): number {
    const at = this.#length;
    if (at + bytes > this.#buffer.length) {
      const grown = new Uint8Array(Math.max(this.#buffer.length * GROWTH_FACTOR, at + bytes));
      grown.set(this.#buffer.subarray(0, at));
      this.#buffer = grown;
      this.#view = new DataView(grown.buffer);
    }
    this.#length += bytes;
    return at;
  }

  u8(value: number): this { const at = this.#room(1); this.#view.setUint8(at, value); return this; }
  i8(value: number): this { const at = this.#room(1); this.#view.setInt8(at, value); return this; }
  u16(value: number): this { const at = this.#room(Uint16Array.BYTES_PER_ELEMENT); this.#view.setUint16(at, value, true); return this; }
  i16(value: number): this { const at = this.#room(Int16Array.BYTES_PER_ELEMENT); this.#view.setInt16(at, value, true); return this; }
  u32(value: number): this { const at = this.#room(Uint32Array.BYTES_PER_ELEMENT); this.#view.setUint32(at, value, true); return this; }
  i32(value: number): this { const at = this.#room(Int32Array.BYTES_PER_ELEMENT); this.#view.setInt32(at, value, true); return this; }
  f64(value: number): this { const at = this.#room(Float64Array.BYTES_PER_ELEMENT); this.#view.setFloat64(at, value, true); return this; }

  bytes(value: Uint8Array): this {
    const at = this.#room(value.length);
    this.#buffer.set(value, at);
    return this;
  }

  string(text: string): this {
    const bytes = utf8Of(text);
    return this.u16(bytes.length).bytes(bytes);
  }

  varint(value: number): this {
    let rest = Math.max(0, Math.floor(value));
    while (rest >= VARINT_BASE) {
      this.u8((rest % VARINT_BASE) + VARINT_BASE);
      rest = Math.floor(rest / VARINT_BASE);
    }
    return this.u8(rest);
  }

  setU32At(offset: number, value: number): void { this.#view.setUint32(offset, value, true); }

  slice(from: number, to: number = this.#length): Uint8Array { return this.#buffer.slice(from, Math.min(to, this.#length)); }

  reset(): void {
    this.#buffer = new Uint8Array(WRITER_START_BYTES);
    this.#view = new DataView(this.#buffer.buffer);
    this.#length = 0;
  }

  done(): Uint8Array { return this.#buffer.slice(0, this.#length); }
}

export class ByteReader {
  readonly #bytes: Uint8Array;
  readonly #view: DataView;
  #offset = 0;

  constructor(bytes: Uint8Array) {
    this.#bytes = bytes;
    this.#view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  get offset(): number { return this.#offset; }
  get left(): number { return this.#bytes.length - this.#offset; }

  #take(bytes: number): number {
    if (bytes > this.left) throw new RangeError(DOMAIN_TEXT.pastEnd(this.#offset, bytes, this.#bytes.length));
    const at = this.#offset;
    this.#offset += bytes;
    return at;
  }

  u8(): number { return this.#view.getUint8(this.#take(1)); }
  i8(): number { return this.#view.getInt8(this.#take(1)); }
  u16(): number { return this.#view.getUint16(this.#take(Uint16Array.BYTES_PER_ELEMENT), true); }
  i16(): number { return this.#view.getInt16(this.#take(Int16Array.BYTES_PER_ELEMENT), true); }
  u32(): number { return this.#view.getUint32(this.#take(Uint32Array.BYTES_PER_ELEMENT), true); }
  i32(): number { return this.#view.getInt32(this.#take(Int32Array.BYTES_PER_ELEMENT), true); }
  f64(): number { return this.#view.getFloat64(this.#take(Float64Array.BYTES_PER_ELEMENT), true); }

  bytes(count: number): Uint8Array {
    const at = this.#take(count);
    return this.#bytes.slice(at, at + count);
  }

  string(): string { return decoder.decode(this.bytes(this.u16())); }

  varint(): number {
    let value = 0;
    let scale = 1;
    for (;;) {
      const byte = this.u8();
      value += (byte % VARINT_BASE) * scale;
      if (byte < VARINT_BASE) return value;
      scale *= VARINT_BASE;
      if (scale > Number.MAX_SAFE_INTEGER) throw new RangeError(DOMAIN_TEXT.badVarint(this.#offset));
    }
  }
}
