import {
  BINARY_BASE, COARSE_STEPS_PER_MS, DOUBLE_EXPONENT_BIAS, DOUBLE_EXPONENT_MASK, DOUBLE_EXPONENT_SHIFT, DOUBLE_MANTISSA_BITS, MICROSECONDS_PER_MS, PERFORMANCE_FORM, STREAM_KIND, STREAM_KIND_BITS, STREAM_KIND_MASK, STREAM_SMALL_MAX, STREAM_TAG, STREAM_VALUE_FOLLOWS,
  type StreamKind,
} from '../constants.ts';
import { DOMAIN_TEXT } from '../text.ts';
import { ByteReader, ByteWriter, unzigzag, zigzag } from './bytes.ts';
import { freshInputState, readInput, writeInput, type InputEntry, type InputState, type InputTag } from './input.ts';
import { TASK_TAGS, freshTaskState, readTask, writeTask, type TaskEntry, type TaskState, type TaskTag } from './task.ts';

export { unzigzag, zigzag };

export type CommandEntry = Readonly<{ kind: typeof STREAM_KIND.tagged; tag: typeof STREAM_TAG.command; text: string }>;
export type InputStreamEntry = Readonly<{ kind: typeof STREAM_KIND.tagged; tag: InputTag; input: InputEntry }>;
export type TaskStreamEntry = Readonly<{ kind: typeof STREAM_KIND.tagged; tag: TaskTag; task: TaskEntry }>;

export type StreamEntry =
  | Readonly<{ kind: typeof STREAM_KIND.date; value: number }>
  | Readonly<{ kind: typeof STREAM_KIND.performance; value: number }>
  | Readonly<{ kind: typeof STREAM_KIND.random; count: number }>
  | Readonly<{ kind: typeof STREAM_KIND.toolRandom; count: number }>
  | Readonly<{ kind: typeof STREAM_KIND.message; connection: number; text: string }>
  | CommandEntry
  | InputStreamEntry
  | TaskStreamEntry;

export const isTaskEntry = (entry: StreamEntry): entry is TaskStreamEntry => entry.kind === STREAM_KIND.tagged && TASK_TAGS.has(entry.tag);

export type StreamState = InputState & TaskState & { lastDate: number; lastMicros: number; lastTenths: number; lastPerformance: number | null };

export const freshStreamState = (): StreamState => ({ lastDate: 0, lastMicros: 0, lastTenths: 0, lastPerformance: null, ...freshInputState(), ...freshTaskState() });

type CoarseForm = Readonly<{ tenths: number; steps: number }>;

const exponentView = new DataView(new ArrayBuffer(Float64Array.BYTES_PER_ELEMENT));

function ulpOf(value: number): number {
  exponentView.setFloat64(0, value);
  const exponent = ((exponentView.getUint16(0) >>> DOUBLE_EXPONENT_SHIFT) & DOUBLE_EXPONENT_MASK) - DOUBLE_EXPONENT_BIAS;
  return BINARY_BASE ** (exponent - DOUBLE_MANTISSA_BITS);
}

export function coarseFormOf(value: number): CoarseForm | null {
  const tenths = Math.round(value * COARSE_STEPS_PER_MS);
  const coarse = tenths / COARSE_STEPS_PER_MS;
  if (!Number.isSafeInteger(tenths) || coarse === 0) return null;
  const unit = ulpOf(coarse);
  const steps = (value - coarse) / unit;
  const isExact = Number.isSafeInteger(steps) && coarse + steps * unit === value;
  return isExact ? { tenths, steps } : null;
}

const coarseValueOf = (tenths: number, steps: number): number => {
  const coarse = tenths / COARSE_STEPS_PER_MS;
  return coarse + steps * ulpOf(coarse);
};

function writeHead(writer: ByteWriter, kind: StreamKind, value: number): void {
  const fitsInHead = value <= STREAM_SMALL_MAX;
  writer.u8(kind | ((fitsInHead ? value : STREAM_VALUE_FOLLOWS) << STREAM_KIND_BITS));
  if (!fitsInHead) writer.varint(value);
}

function readHeadValue(reader: ByteReader, head: number): number {
  const small = head >> STREAM_KIND_BITS;
  return small === STREAM_VALUE_FOLLOWS ? reader.varint() : small;
}

const RUN_HEAD_OFFSET: Readonly<Partial<Record<StreamKind, number>>> = Object.freeze({ [STREAM_KIND.performance]: PERFORMANCE_FORM.repeatOffset });

export class StreamWriter {
  readonly #writer = new ByteWriter();
  #state: StreamState = freshStreamState();
  #runKind: StreamKind = STREAM_KIND.sameDate;
  #runCount = 0;

  get length(): number {
    return this.#writer.length;
  }

  #flushRuns(): void {
    if (this.#runCount) writeHead(this.#writer, this.#runKind, this.#runCount + (RUN_HEAD_OFFSET[this.#runKind] ?? 0));
    this.#runCount = 0;
  }

  #extendRun(kind: StreamKind): void {
    if (this.#runCount && this.#runKind !== kind) this.#flushRuns();
    this.#runKind = kind;
    this.#runCount++;
  }

  date(value: number): void {
    if (value === this.#state.lastDate) {
      this.#extendRun(STREAM_KIND.sameDate);
      return;
    }
    this.#flushRuns();
    writeHead(this.#writer, STREAM_KIND.date, zigzag(value - this.#state.lastDate));
    this.#state.lastDate = value;
  }

  performance(value: number): void {
    const state = this.#state;
    if (state.lastPerformance !== null && Object.is(value, state.lastPerformance)) {
      this.#extendRun(STREAM_KIND.performance);
      return;
    }
    this.#flushRuns();
    state.lastPerformance = value;
    const micros = Math.round(value * MICROSECONDS_PER_MS);
    const isWholeMicroseconds = Number.isSafeInteger(micros) && micros / MICROSECONDS_PER_MS === value && !Object.is(value, -0);
    if (isWholeMicroseconds) {
      writeHead(this.#writer, STREAM_KIND.performanceMicros, zigzag(micros - state.lastMicros));
      state.lastMicros = micros;
      return;
    }
    const coarse = coarseFormOf(value);
    if (coarse) {
      writeHead(this.#writer, STREAM_KIND.performance, PERFORMANCE_FORM.coarse);
      this.#writer.varint(zigzag(coarse.tenths - state.lastTenths)).varint(zigzag(coarse.steps));
      state.lastTenths = coarse.tenths;
      return;
    }
    writeHead(this.#writer, STREAM_KIND.performance, PERFORMANCE_FORM.raw);
    this.#writer.f64(value);
  }

  random(isTool: boolean): void {
    this.#extendRun(isTool ? STREAM_KIND.toolRandom : STREAM_KIND.random);
  }

  message(connection: number, text: string): void {
    this.#flushRuns();
    writeHead(this.#writer, STREAM_KIND.message, connection);
    this.#writer.text(text);
  }

  command(line: string): void {
    this.#flushRuns();
    writeHead(this.#writer, STREAM_KIND.tagged, STREAM_TAG.command);
    this.#writer.text(line);
  }

  input(entry: InputEntry): number {
    this.#flushRuns();
    writeHead(this.#writer, STREAM_KIND.tagged, entry.tag);
    const flagsAt = this.#writer.length;
    writeInput(this.#writer, this.#state, entry);
    return flagsAt;
  }

  task(entry: TaskEntry): void {
    this.#flushRuns();
    writeHead(this.#writer, STREAM_KIND.tagged, entry.tag);
    writeTask(this.#writer, this.#state, entry);
  }

  clearFlag(flagsAt: number, mask: number): void {
    if (flagsAt < 0 || flagsAt >= this.#writer.length) return;
    this.#writer.setU8At(flagsAt, this.#writer.u8At(flagsAt) & ~mask);
  }

  take(from: number): Uint8Array {
    this.#flushRuns();
    return this.#writer.slice(from);
  }

  reset(): void {
    this.#writer.reset();
    this.#state = freshStreamState();
    this.#runCount = 0;
  }
}

function readPerformance(reader: ByteReader, state: StreamState, form: number): StreamEntry[] {
  if (form === PERFORMANCE_FORM.raw) {
    state.lastPerformance = reader.f64();
    return [{ kind: STREAM_KIND.performance, value: state.lastPerformance }];
  }
  if (form === PERFORMANCE_FORM.coarse) {
    state.lastTenths += unzigzag(reader.varint());
    state.lastPerformance = coarseValueOf(state.lastTenths, unzigzag(reader.varint()));
    return [{ kind: STREAM_KIND.performance, value: state.lastPerformance }];
  }
  const value = state.lastPerformance ?? 0;
  return Array.from({ length: form - PERFORMANCE_FORM.repeatOffset }, () => ({ kind: STREAM_KIND.performance, value }));
}

function readTagged(reader: ByteReader, state: StreamState, tag: number): StreamEntry {
  if (tag === STREAM_TAG.command) return { kind: STREAM_KIND.tagged, tag, text: reader.text() };
  if (TASK_TAGS.has(tag)) {
    const task = readTask(reader, state, tag);
    return { kind: STREAM_KIND.tagged, tag: task.tag, task };
  }
  const input = readInput(reader, state, tag);
  return { kind: STREAM_KIND.tagged, tag: input.tag, input };
}

function readEntries(reader: ByteReader, state: StreamState): StreamEntry[] {
  const head = reader.u8();
  const kind = head & STREAM_KIND_MASK;
  const value = readHeadValue(reader, head);
  switch (kind) {
    case STREAM_KIND.sameDate:
      return Array.from({ length: value }, () => ({ kind: STREAM_KIND.date, value: state.lastDate }));
    case STREAM_KIND.date:
      state.lastDate += unzigzag(value);
      return [{ kind, value: state.lastDate }];
    case STREAM_KIND.performance:
      return readPerformance(reader, state, value);
    case STREAM_KIND.performanceMicros:
      state.lastMicros += unzigzag(value);
      state.lastPerformance = state.lastMicros / MICROSECONDS_PER_MS;
      return [{ kind: STREAM_KIND.performance, value: state.lastPerformance }];
    case STREAM_KIND.random:
    case STREAM_KIND.toolRandom:
      return [{ kind, count: value }];
    case STREAM_KIND.message:
      return [{ kind, connection: value, text: reader.text() }];
    case STREAM_KIND.tagged:
      return [readTagged(reader, state, value)];
    default:
      throw new RangeError(DOMAIN_TEXT.unknownStreamKind(kind));
  }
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
