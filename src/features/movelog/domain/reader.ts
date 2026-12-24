import {
  CHUNK, CHUNK_HEAD_BYTES, COUNT_OFFSET, FIELD_BIT, FILE_START_BYTES, FORMAT_VERSION, LABEL_EVENT_TAGS, LOGIN_HASH_BYTES, MAGIC_BYTES, SHA256_BYTES, SLOT_EVENT_TAGS, STREAM_FLAG_BIT, type Role,
} from '../constants.ts';
import { MAGIC, NUMBER_KIND, type NumberKind } from '../keys.ts';
import { DOMAIN_TEXT } from '../text.ts';
import { ByteReader } from './bytes.ts';
import { CHANGE_LAYOUT, DELTA_KIND, EMPTY_SAMPLE, SAMPLE_LAYOUT, hasBit, type EventEntry, type Header, type PageSession, type PageState, type PlayerEntry, type ReplayHeader, type Sample, type StartState, type StoredText } from './format.ts';
import { freshStreamState, readStream, type StreamEntry, type StreamState } from './stream.ts';

export type DecodedRecord = Readonly<{ slot: number; mask: number; sample: Sample }>;
export type DecodedFrame = { frame: number; time: number; step: number; fps: number; flags: number; records: DecodedRecord[] };
export type PlacedPlayer = PlayerEntry & Readonly<{ afterFrame: number }>;
export type DecodedStream = Readonly<{ frame: number; flags: number; entries: readonly StreamEntry[] }>;
export type ParsedLog = Readonly<{
  version: number;
  header: Header | null;
  replay: ReplayHeader | null;
  page: PageState | null;
  start: StartState | null;
  streams: readonly DecodedStream[];
  strings: readonly string[];
  players: readonly PlacedPlayer[];
  frames: readonly DecodedFrame[];
  events: readonly EventEntry[];
  truncated: boolean;
  bytes: number;
}>;

const READ_NUMBER: Readonly<Record<NumberKind, (reader: ByteReader) => number>> = Object.freeze({
  [NUMBER_KIND.u8]: (reader: ByteReader) => reader.u8(),
  [NUMBER_KIND.u16]: (reader: ByteReader) => reader.u16(),
  [NUMBER_KIND.i16]: (reader: ByteReader) => reader.i16(),
  [NUMBER_KIND.i32]: (reader: ByteReader) => reader.i32(),
});

const decoder = new TextDecoder();

export function checkFileStart(bytes: Uint8Array): number {
  if (bytes.length < FILE_START_BYTES || decoder.decode(bytes.subarray(0, MAGIC_BYTES)) !== MAGIC) throw new Error(DOMAIN_TEXT.notALog);
  const version = bytes[MAGIC_BYTES] ?? 0;
  if (version > FORMAT_VERSION) throw new Error(DOMAIN_TEXT.newerVersion(version, FORMAT_VERSION));
  return version;
}

const readHeader = (reader: ByteReader): Header => ({
  gameBuild: reader.string(),
  mapId: reader.string(),
  matchId: reader.string(),
  role: reader.u8() as Role,
  ranked: reader.u8() === 1,
  startTime: reader.f64(),
  localSlot: reader.i8(),
  filter: reader.string(),
  presentFields: reader.u16(),
});

function readReplay(reader: ByteReader): ReplayHeader {
  const seed = reader.u32();
  const count = reader.u8();
  const firstRandoms: number[] = [];
  for (let index = 0; index < count; index++) firstRandoms.push(reader.f64());
  const before = { seed, firstRandoms, randomCallsBefore: reader.f64(), complete: reader.u8() === 1, stock: reader.u8(), settings: reader.string() };
  if (!reader.left) return { ...before, features: '', capabilities: '', settingOwners: '', binds: '' };
  return { ...before, features: reader.longString(), capabilities: reader.longString(), settingOwners: reader.longString(), binds: reader.longString() };
}

const readStored = (reader: ByteReader): StoredText => ({ name: reader.string(), flags: reader.u8(), bytes: reader.u32(), text: reader.longString() });

const readStorage = (reader: ByteReader): StoredText[] => Array.from({ length: reader.u16() }, () => readStored(reader));

function readStart(reader: ByteReader): StartState {
  const counts = {
    kind: reader.u8(), pageFrame: reader.u32(), randomCalls: reader.f64(), dateReads: reader.f64(), performanceReads: reader.f64(), streamBytes: reader.f64(),
    difficulty: reader.u8(), multiplayer: reader.u8() === 1, mapHash: reader.bytes(SHA256_BYTES), mapBytes: reader.u32(), gameSettings: reader.longString(),
  };
  const view = {
    innerWidth: reader.f64(), innerHeight: reader.f64(), pixelRatio: reader.f64(), canvasWidth: reader.f64(), canvasHeight: reader.f64(),
    canvasLeft: reader.f64(), canvasTop: reader.f64(), canvasScale: reader.f64(),
  };
  const pointer = { pointerLock: reader.u8(), gamePointerX: reader.f64(), gamePointerY: reader.f64() };
  return { ...counts, view, ...pointer, storage: readStorage(reader) };
}

const countOf = (field: number): number | null => (field === 0 ? null : field - COUNT_OFFSET);

function readSession(reader: ByteReader): PageSession {
  const flags = reader.u8();
  const load = reader.varint();
  const copied = Array.from({ length: reader.u16() }, () => reader.string());
  return { flags, load, copied, databases: countOf(reader.varint()), caches: countOf(reader.varint()), workers: countOf(reader.varint()) };
}

function readPage(reader: ByteReader): PageState {
  const page = { timeOrigin: reader.f64(), dateNow: reader.f64(), performanceNow: reader.f64(), path: reader.string(), observed: reader.u32(), storage: readStorage(reader) };
  return { ...page, session: reader.left ? readSession(reader) : null };
}

function readStreamChunk(reader: ByteReader, state: StreamState): DecodedStream {
  const frame = reader.u32();
  const flags = reader.u8();
  if (hasBit(flags, STREAM_FLAG_BIT.restart)) Object.assign(state, freshStreamState());
  return { frame, flags, entries: readStream(reader.bytes(reader.left), state) };
}

function readRecord(reader: ByteReader, states: Map<number, Sample>): DecodedRecord {
  const slot = reader.u8();
  const mask = reader.u16();
  const values: Record<string, number> = { ...(states.get(slot) ?? EMPTY_SAMPLE) };
  const [position] = SAMPLE_LAYOUT;
  if (position && hasBit(mask, FIELD_BIT.position)) for (const key of position.keys) values[key] = READ_NUMBER[position.kind](reader);
  if (hasBit(mask, FIELD_BIT.delta)) {
    values.x = (values.x ?? 0) + READ_NUMBER[DELTA_KIND](reader);
    values.y = (values.y ?? 0) + READ_NUMBER[DELTA_KIND](reader);
  }
  for (const field of CHANGE_LAYOUT) {
    if (!hasBit(mask, field.bit)) continue;
    for (const key of field.keys) values[key] = READ_NUMBER[field.kind](reader);
  }
  const sample = values as unknown as Sample;
  states.set(slot, sample);
  return { slot, mask, sample };
}

function readEvent(reader: ByteReader): EventEntry {
  const frame = reader.u32();
  const tag = reader.u8();
  if (SLOT_EVENT_TAGS.has(tag)) return { frame, tag, slot: reader.u8() };
  if (LABEL_EVENT_TAGS.has(tag)) return { frame, tag, label: reader.string() };
  return { frame, tag };
}

export function readLog(bytes: Uint8Array): ParsedLog {
  const version = checkFileStart(bytes);
  let header: Header | null = null;
  let replay: ReplayHeader | null = null;
  let start: StartState | null = null;
  let page: PageState | null = null;
  const streams: DecodedStream[] = [];
  const streamState = freshStreamState();
  const strings: string[] = [];
  const players: PlacedPlayer[] = [];
  const frames: DecodedFrame[] = [];
  const events: EventEntry[] = [];
  const states = new Map<number, Sample>();
  let truncated = false;
  let offset = FILE_START_BYTES;
  const lastFrame = (): number => frames.at(-1)?.frame ?? -1;
  while (offset < bytes.length) {
    if (offset + CHUNK_HEAD_BYTES > bytes.length) {
      truncated = true;
      break;
    }
    const head = new ByteReader(bytes.subarray(offset, offset + CHUNK_HEAD_BYTES));
    const type = head.u8();
    const length = head.u32();
    const end = offset + CHUNK_HEAD_BYTES + length;
    if (end > bytes.length) {
      truncated = true;
      break;
    }
    const reader = new ByteReader(bytes.subarray(offset + CHUNK_HEAD_BYTES, end));
    try {
      if (type === CHUNK.header) header = readHeader(reader);
      else if (type === CHUNK.string) strings[reader.u16()] = reader.string();
      else if (type === CHUNK.player) players.push({ slot: reader.u8(), loginHash: reader.bytes(LOGIN_HASH_BYTES), team: reader.i16(), isLocal: reader.u8() === 1, afterFrame: lastFrame() });
      else if (type === CHUNK.event) events.push(readEvent(reader));
      else if (type === CHUNK.replay) replay = readReplay(reader);
      else if (type === CHUNK.start) start = readStart(reader);
      else if (type === CHUNK.page) page = readPage(reader);
      else if (type === CHUNK.stream) streams.push(readStreamChunk(reader, streamState));
      else if (type === CHUNK.frame) {
        const frame = reader.u32();
        const time = reader.u32();
        const step = reader.u16();
        const fps = reader.u8();
        const flags = reader.u8();
        const count = reader.u8();
        const previous = frames.at(-1);
        const target = previous && previous.frame === frame ? previous : { frame, time, step, fps, flags, records: [] };
        if (target !== previous) frames.push(target);
        for (let index = 0; index < count; index++) target.records.push(readRecord(reader, states));
      }
    } catch {
      truncated = true;
      break;
    }
    offset = end;
  }
  return { version, header, replay, page, start, streams, strings, players, frames, events, truncated, bytes: bytes.length };
}
