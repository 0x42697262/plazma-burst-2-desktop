import { CHUNK, CHUNK_HEAD_BYTES, COUNT_OFFSET, FIELD_BIT, FIRST_RANDOMS, SHA256_BYTES, FORMAT_VERSION, LABEL_EVENT_TAGS, LOGIN_HASH_BYTES, RECORDS_PER_FRAME_CHUNK, SLOT_EVENT_TAGS } from '../constants.ts';
import { MAGIC, NUMBER_KIND, type NumberKind } from '../keys.ts';
import { ByteWriter, clampI16, clampI8, clampU16, clampU32, clampU8, joinBytes, utf8Of } from './bytes.ts';
import { CHANGE_LAYOUT, DELTA_KIND, SAMPLE_LAYOUT, hasBit, type EncodedRecord, type EventEntry, type FrameEntry, type Header, type PlayerEntry, type PageSession, type PageState, type ReplayHeader, type StartState, type StoredText, type StreamChunkEntry } from './format.ts';
import { NOT_FRESH } from './session.ts';

const WRITE_NUMBER: Readonly<Record<NumberKind, (writer: ByteWriter, value: number) => void>> = Object.freeze({
  [NUMBER_KIND.u8]: (writer: ByteWriter, value: number) => { writer.u8(clampU8(value)); },
  [NUMBER_KIND.u16]: (writer: ByteWriter, value: number) => { writer.u16(clampU16(value)); },
  [NUMBER_KIND.i16]: (writer: ByteWriter, value: number) => { writer.i16(clampI16(value)); },
  [NUMBER_KIND.i32]: (writer: ByteWriter, value: number) => { writer.i32(Math.round(value) | 0); },
});

function chunk(type: number, fill: (writer: ByteWriter) => void): Uint8Array {
  const writer = new ByteWriter();
  writer.u8(type).u32(0);
  fill(writer);
  writer.setU32At(1, writer.length - CHUNK_HEAD_BYTES);
  return writer.done();
}

export const fileStart = (): Uint8Array => joinBytes([utf8Of(MAGIC), Uint8Array.of(FORMAT_VERSION)]);

export const headerChunk = (header: Header): Uint8Array => chunk(CHUNK.header, (writer) => {
  writer.string(header.gameBuild).string(header.mapId).string(header.matchId)
    .u8(header.role).u8(header.ranked ? 1 : 0).f64(header.startTime).i8(clampI8(header.localSlot))
    .string(header.filter).u16(clampU16(header.presentFields));
});

export const stringChunk = (index: number, text: string): Uint8Array => chunk(CHUNK.string, (writer) => { writer.u16(clampU16(index)).string(text); });

export const playerChunk = (player: PlayerEntry): Uint8Array => chunk(CHUNK.player, (writer) => {
  const hash = new Uint8Array(LOGIN_HASH_BYTES);
  hash.set(player.loginHash.subarray(0, LOGIN_HASH_BYTES));
  writer.u8(clampU8(player.slot)).bytes(hash).i16(clampI16(player.team)).u8(player.isLocal ? 1 : 0);
});

function writeRecord(writer: ByteWriter, record: EncodedRecord): void {
  writer.u8(clampU8(record.slot)).u16(record.mask);
  const [position] = SAMPLE_LAYOUT;
  if (position && hasBit(record.mask, FIELD_BIT.position)) for (const key of position.keys) WRITE_NUMBER[position.kind](writer, record.sample[key]);
  if (hasBit(record.mask, FIELD_BIT.delta)) {
    WRITE_NUMBER[DELTA_KIND](writer, record.dx);
    WRITE_NUMBER[DELTA_KIND](writer, record.dy);
  }
  for (const field of CHANGE_LAYOUT) {
    if (!hasBit(record.mask, field.bit)) continue;
    for (const key of field.keys) WRITE_NUMBER[field.kind](writer, record.sample[key]);
  }
}

export function frameChunks(frame: FrameEntry): Uint8Array[] {
  const groups: (readonly EncodedRecord[])[] = [];
  for (let start = 0; start < frame.records.length; start += RECORDS_PER_FRAME_CHUNK) groups.push(frame.records.slice(start, start + RECORDS_PER_FRAME_CHUNK));
  if (!groups.length) groups.push([]);
  return groups.map((records) => chunk(CHUNK.frame, (writer) => {
    writer.u32(clampU32(frame.frame)).u32(clampU32(frame.time)).u16(clampU16(frame.step)).u8(clampU8(frame.fps)).u8(clampU8(frame.flags)).u8(records.length);
    for (const record of records) writeRecord(writer, record);
  }));
}

export const eventChunk = (event: EventEntry): Uint8Array => chunk(CHUNK.event, (writer) => {
  writer.u32(clampU32(event.frame)).u8(event.tag);
  if (SLOT_EVENT_TAGS.has(event.tag)) writer.u8(clampU8(event.slot ?? 0));
  if (LABEL_EVENT_TAGS.has(event.tag)) writer.string(event.label ?? '');
});

export const replayChunk = (replay: ReplayHeader): Uint8Array => chunk(CHUNK.replay, (writer) => {
  const randoms = replay.firstRandoms.slice(0, FIRST_RANDOMS);
  writer.u32(clampU32(replay.seed)).u8(randoms.length);
  for (const value of randoms) writer.f64(value);
  writer.f64(replay.randomCallsBefore).u8(replay.complete ? 1 : 0).u8(clampU8(replay.stock)).string(replay.settings);
  writer.longString(replay.features).longString(replay.capabilities).longString(replay.settingOwners).longString(replay.binds);
});

export const startChunk = (start: StartState): Uint8Array => chunk(CHUNK.start, (writer) => {
  const hash = new Uint8Array(SHA256_BYTES);
  hash.set(start.mapHash.subarray(0, SHA256_BYTES));
  writer.u8(clampU8(start.kind)).u32(clampU32(start.pageFrame)).f64(start.randomCalls).f64(start.dateReads).f64(start.performanceReads).f64(start.streamBytes)
    .u8(clampU8(start.difficulty)).u8(start.multiplayer ? 1 : 0).bytes(hash).u32(clampU32(start.mapBytes)).longString(start.gameSettings);
  const { view } = start;
  for (const value of [view.innerWidth, view.innerHeight, view.pixelRatio, view.canvasWidth, view.canvasHeight, view.canvasLeft, view.canvasTop, view.canvasScale]) writer.f64(value);
  writer.u8(clampU8(start.pointerLock)).f64(start.gamePointerX).f64(start.gamePointerY);
  writeStorage(writer, start.storage);
});

function writeStorage(writer: ByteWriter, storage: readonly StoredText[]): void {
  writer.u16(clampU16(storage.length));
  for (const stored of storage) writer.string(stored.name).u8(clampU8(stored.flags)).u32(clampU32(stored.bytes)).longString(stored.text);
}

export const pageChunk = (page: PageState): Uint8Array => chunk(CHUNK.page, (writer) => {
  writer.f64(page.timeOrigin).f64(page.dateNow).f64(page.performanceNow).string(page.path).u32(clampU32(page.observed));
  writeStorage(writer, page.storage);
  writeSession(writer, page.session ?? NOT_FRESH);
});

const countField = (count: number | null): number => (count === null ? 0 : count + COUNT_OFFSET);

function writeSession(writer: ByteWriter, session: PageSession): void {
  writer.u8(clampU8(session.flags)).varint(session.load).u16(clampU16(session.copied.length));
  for (const name of session.copied) writer.string(name);
  writer.varint(countField(session.databases)).varint(countField(session.caches)).varint(countField(session.workers));
}

export const streamChunk = (stream: StreamChunkEntry): Uint8Array => chunk(CHUNK.stream, (writer) => {
  writer.u32(clampU32(stream.frame)).u8(clampU8(stream.flags)).bytes(stream.bytes);
});
