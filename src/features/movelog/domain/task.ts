import { APP_FLAG_FACTOR, EVENT_TARGET_KIND, RESOURCE, SIZE_OFFSET, STREAM_TAG } from '../constants.ts';
import { DOMAIN_TEXT } from '../text.ts';
import { clampU8, unzigzag, zigzag } from './bytes.ts';
import type { ByteReader, ByteWriter } from './bytes.ts';

type Tag<Name extends keyof typeof STREAM_TAG> = typeof STREAM_TAG[Name];

export type TimerTag = Tag<'timeout'> | Tag<'interval'>;
export type TaskTag = Tag<'animationFrame'> | TimerTag | Tag<'continuation'> | Tag<'script'> | Tag<'resource'> | Tag<'event'>;

export type FrameTask = Readonly<{ tag: Tag<'animationFrame'>; id: number; app: boolean }>;
export type TimerTask = Readonly<{ tag: TimerTag; id: number; delay: number; app: boolean }>;
export type ContinuationTask = Readonly<{ tag: Tag<'continuation'> }>;
export type ScriptTask = Readonly<{ tag: Tag<'script'>; index: number; src: string }>;
export type ResourceTask = Readonly<{
  tag: Tag<'resource'>; resource: number; flags: number; path: string; size: number | null; arrival: number; width: number; height: number; detail: string;
}>;
export type EventTask = Readonly<{ tag: Tag<'event'>; target: number; flags: number; type: string; stored: number; size: number | null }>;

export type TaskEntry = FrameTask | TimerTask | ContinuationTask | ScriptTask | ResourceTask | EventTask;

export type TaskState = { lastFrameId: number; lastTimerId: number };

export const TASK_TAGS: ReadonlySet<number> = new Set([
  STREAM_TAG.animationFrame, STREAM_TAG.timeout, STREAM_TAG.interval, STREAM_TAG.continuation, STREAM_TAG.script, STREAM_TAG.resource, STREAM_TAG.event,
]);

export const CONTINUATION: ContinuationTask = Object.freeze({ tag: STREAM_TAG.continuation });

export const freshTaskState = (): TaskState => ({ lastFrameId: 0, lastTimerId: 0 });

const withApp = (change: number, app: boolean): number => zigzag(change) * APP_FLAG_FACTOR + (app ? 1 : 0);
const sizeCode = (size: number | null): number => (size === null ? 0 : Math.max(0, Math.round(size)) + SIZE_OFFSET);
const sizeOf = (code: number): number | null => (code === 0 ? null : code - SIZE_OFFSET);

export function writeTask(writer: ByteWriter, state: TaskState, entry: TaskEntry): void {
  switch (entry.tag) {
    case STREAM_TAG.animationFrame:
      writer.varint(withApp(entry.id - state.lastFrameId, entry.app));
      state.lastFrameId = entry.id;
      return;
    case STREAM_TAG.timeout:
    case STREAM_TAG.interval:
      writer.varint(withApp(entry.id - state.lastTimerId, entry.app)).varint(entry.delay);
      state.lastTimerId = entry.id;
      return;
    case STREAM_TAG.continuation:
      return;
    case STREAM_TAG.script:
      writer.varint(entry.index + 1).text(entry.src);
      return;
    case STREAM_TAG.resource:
      writer.u8(clampU8(entry.resource)).u8(clampU8(entry.flags)).text(entry.path).varint(sizeCode(entry.size)).f64(entry.arrival).text(entry.detail);
      if (entry.resource === RESOURCE.imageLoad) writer.varint(entry.width).varint(entry.height);
      return;
    default:
      writer.u8(clampU8(entry.target)).u8(clampU8(entry.flags)).text(entry.type);
      if (entry.target === EVENT_TARGET_KIND.storageRequest) writer.u8(clampU8(entry.stored)).varint(sizeCode(entry.size));
  }
}

function readIdWithApp(reader: ByteReader, last: number): Readonly<{ id: number; app: boolean }> {
  const code = reader.varint();
  return { id: last + unzigzag(Math.floor(code / APP_FLAG_FACTOR)), app: code % APP_FLAG_FACTOR === 1 };
}

function readResource(reader: ByteReader): ResourceTask {
  const resource = reader.u8();
  const flags = reader.u8();
  const path = reader.text();
  const size = sizeOf(reader.varint());
  const arrival = reader.f64();
  const detail = reader.text();
  const isImage = resource === RESOURCE.imageLoad;
  const width = isImage ? reader.varint() : 0;
  const height = isImage ? reader.varint() : 0;
  return { tag: STREAM_TAG.resource, resource, flags, path, size, arrival, width, height, detail };
}

function readEvent(reader: ByteReader): EventTask {
  const target = reader.u8();
  const flags = reader.u8();
  const type = reader.text();
  const isStorage = target === EVENT_TARGET_KIND.storageRequest;
  const stored = isStorage ? reader.u8() : 0;
  return { tag: STREAM_TAG.event, target, flags, type, stored, size: isStorage ? sizeOf(reader.varint()) : null };
}

export function readTask(reader: ByteReader, state: TaskState, tag: number): TaskEntry {
  switch (tag) {
    case STREAM_TAG.animationFrame: {
      const { id, app } = readIdWithApp(reader, state.lastFrameId);
      state.lastFrameId = id;
      return { tag, id, app };
    }
    case STREAM_TAG.timeout:
    case STREAM_TAG.interval: {
      const { id, app } = readIdWithApp(reader, state.lastTimerId);
      state.lastTimerId = id;
      return { tag, id, app, delay: reader.varint() };
    }
    case STREAM_TAG.continuation:
      return CONTINUATION;
    case STREAM_TAG.script:
      return { tag, index: reader.varint() - 1, src: reader.text() };
    case STREAM_TAG.resource:
      return readResource(reader);
    case STREAM_TAG.event:
      return readEvent(reader);
    default:
      throw new RangeError(DOMAIN_TEXT.unknownStreamTag(tag));
  }
}
