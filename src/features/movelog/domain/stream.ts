import {
  MICROSECONDS_PER_MS, STREAM_KIND, STREAM_KIND_BITS, STREAM_KIND_MASK, STREAM_SMALL_MAX, STREAM_VALUE_FOLLOWS, ZIGZAG_FACTOR, type StreamKind,
} from '../constants.ts';
import { DOMAIN_TEXT } from '../text.ts';
import { ByteReader, ByteWriter } from './bytes.ts';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export type StreamEntry =
  | Readonly<{ kind: typeof STREAM_KIND.date; value: number }>
  | Readonly<{ kind: typeof STREAM_KIND.performance; value: number }>
  | Readonly<{ kind: typeof STREAM_KIND.random; count: number }>
  | Readonly<{ kind: typeof STREAM_KIND.toolRandom; count: number }>
  | Readonly<{ kind: typeof STREAM_KIND.message; connection: number; text: string }>
  | Readonly<{ kind: typeof STREAM_KIND.command; text: string }>;

export type StreamState = { lastDate: number; lastMicros: number };

export const freshStreamState = (): StreamState => ({ lastDate: 0, lastMicros: 0 });

export const zigzag = (value: number): number => (value >= 0 ? value * ZIGZAG_FACTOR : -value * ZIGZAG_FACTOR - 1);
export const unzigzag = (value: number): number => (value % ZIGZAG_FACTOR === 0 ? value / ZIGZAG_FACTOR : -(value + 1) / ZIGZAG_FACTOR);

function writeHead(writer: ByteWriter, kind: StreamKind, value: number): void {
  const fitsInHead = value <= STREAM_SMALL_MAX;
  writer.u8(kind | ((fitsInHead ? value : STREAM_VALUE_FOLLOWS) << STREAM_KIND_BITS));
  if (!fitsInHead) writer.varint(value);
}

function readHeadValue(reader: ByteReader, head: number): number {
  const small = head >> STREAM_KIND_BITS;
  return small === STREAM_VALUE_FOLLOWS ? reader.varint() : small;
}

export class StreamWriter {
  readonly #writer = new ByteWriter();
  #lastDate = 0;
  #lastMicros = 0;
  #runKind: StreamKind = STREAM_KIND.sameDate;
  #runCount = 0;

  get length(): number {
    return this.#writer.length;
  }

  #flushRuns(): void {
    if (this.#runCount) writeHead(this.#writer, this.#runKind, this.#runCount);
    this.#runCount = 0;
  }

  #extendRun(kind: StreamKind): void {
    if (this.#runCount && this.#runKind !== kind) this.#flushRuns();
    this.#runKind = kind;
    this.#runCount++;
  }

  date(value: number): void {
    if (value === this.#lastDate) {
      this.#extendRun(STREAM_KIND.sameDate);
      return;
    }
    this.#flushRuns();
    writeHead(this.#writer, STREAM_KIND.date, zigzag(value - this.#lastDate));
    this.#lastDate = value;
  }

  performance(value: number): void {
    this.#flushRuns();
    const micros = Math.round(value * MICROSECONDS_PER_MS);
    const isWholeMicroseconds = Number.isSafeInteger(micros) && micros / MICROSECONDS_PER_MS === value;
    if (!isWholeMicroseconds) {
      writeHead(this.#writer, STREAM_KIND.performance, 0);
      this.#writer.f64(value);
      return;
    }
    writeHead(this.#writer, STREAM_KIND.performanceMicros, zigzag(micros - this.#lastMicros));
    this.#lastMicros = micros;
  }

  random(isTool: boolean): void {
    this.#extendRun(isTool ? STREAM_KIND.toolRandom : STREAM_KIND.random);
  }

  #text(kind: StreamKind, headValue: number, text: string): void {
    this.#flushRuns();
    const bytes = encoder.encode(text);
    writeHead(this.#writer, kind, headValue);
    this.#writer.varint(bytes.length).bytes(bytes);
  }

  message(connection: number, text: string): void {
    this.#text(STREAM_KIND.message, connection, text);
  }

  command(line: string): void {
    this.#text(STREAM_KIND.command, 0, line);
  }

  take(from: number): Uint8Array {
    this.#flushRuns();
    return this.#writer.slice(from);
  }

  reset(): void {
    this.#writer.reset();
    this.#lastDate = 0;
    this.#lastMicros = 0;
    this.#runCount = 0;
  }
}

function readEntries(reader: ByteReader, state: StreamState): StreamEntry[] {
  const head = reader.u8();
  const kind = head & STREAM_KIND_MASK;
  if (kind !== STREAM_KIND.sameDate) return [readEntry(reader, state, head)];
  const count = readHeadValue(reader, head);
  return Array.from({ length: count }, () => ({ kind: STREAM_KIND.date, value: state.lastDate }));
}

function readEntry(reader: ByteReader, state: StreamState, head: number): StreamEntry {
  const kind = head & STREAM_KIND_MASK;
  const value = readHeadValue(reader, head);
  if (kind === STREAM_KIND.date) {
    state.lastDate += unzigzag(value);
    return { kind, value: state.lastDate };
  }
  if (kind === STREAM_KIND.performance) return { kind, value: reader.f64() };
  if (kind === STREAM_KIND.performanceMicros) {
    state.lastMicros += unzigzag(value);
    return { kind: STREAM_KIND.performance, value: state.lastMicros / MICROSECONDS_PER_MS };
  }
  if (kind === STREAM_KIND.command) return { kind, text: decoder.decode(reader.bytes(reader.varint())) };
  if (kind === STREAM_KIND.random || kind === STREAM_KIND.toolRandom) return { kind, count: value };
  if (kind === STREAM_KIND.message) return { kind, connection: value, text: decoder.decode(reader.bytes(reader.varint())) };
  throw new RangeError(DOMAIN_TEXT.unknownStreamKind(kind));
}

export function readStream(bytes: Uint8Array, state: StreamState): StreamEntry[] {
  const reader = new ByteReader(bytes);
  const entries: StreamEntry[] = [];
  while (reader.left > 0) for (const entry of readEntries(reader, state)) entries.push(entry);
  return entries;
}

export function splitAtEntries(bytes: Uint8Array, maxBytes: number): Uint8Array[] {
  if (bytes.length <= maxBytes) return [bytes];
  const reader = new ByteReader(bytes);
  const state = freshStreamState();
  const parts: Uint8Array[] = [];
  let start = 0;
  let lastEnd = 0;
  while (reader.left > 0) {
    readEntries(reader, state);
    const end = reader.offset;
    if (end - start > maxBytes && lastEnd > start) {
      parts.push(bytes.subarray(start, lastEnd));
      start = lastEnd;
    }
    lastEnd = end;
  }
  if (start < bytes.length) parts.push(bytes.subarray(start));
  return parts;
}
