import {
  EVENT_TAG, FRAME_FLAG_BIT, MILLISECONDS_PER_SECOND, NO_GUN, NO_SLOT, PENDING_BYTES_MAX, POINTER_CHECK_FRAMES, PREAMBLE_FRAME, ROLE, SEND_BYTES_MAX, START_KIND, STEP_SCALE, STREAM_CHUNK_BYTES_MAX, STREAM_FLAG_BIT, STREAM_TAG, type Role,
} from '../constants.ts';
import { RECORDING_STATE, type RecordingState } from '../keys.ts';
import { RECORDER_TEXT } from '../text.ts';
import { clampU16, joinBytes } from '../domain/bytes.ts';
import { createRecordEncoder, type RecordEncoder } from '../domain/encoder.ts';
import { bitOf, type EncodedRecord, type EventEntry } from '../domain/format.ts';
import { EVERYONE, describeFilter, passesFilter, type Filter } from '../domain/filter.ts';
import { loginHash } from '../domain/login-hash.ts';
import { isDeadReading, sampleOf, type CharacterReading } from '../domain/sample.ts';
import { recordingIdOf, scopeKeyOf } from '../domain/scope.ts';
import { eventChunk, fileStart, frameChunks, headerChunk, pageChunk, playerChunk, replayChunk, startChunk, streamChunk, stringChunk } from '../domain/writer.ts';
import type { StartState } from '../domain/format.ts';
import type { StartCounters } from '../adapters/start-state.ts';
import { splitAtEntries } from '../domain/stream.ts';
import type { ReplayTap } from '../adapters/replay-tap.ts';
import type { StockState } from '../domain/stock.ts';

export type MovelogGame = Readonly<{
  inLevel(): boolean;
  loading(): boolean;
  running(): boolean;
  multiplayer(): boolean;
  spectating(): boolean;
  ranked(): boolean;
  matchId(): string;
  mapId(): string | null;
  gameBuild(): string;
  levelToken(): unknown;
  localSlot(): number;
  characters(): readonly CharacterReading[];
  step(): number;
  fps(): number;
  lowPhysics(): boolean;
  presentFields(): number;
}>;

export type ChunkSink = Readonly<{
  send(recording: string, mapId: string, body: Uint8Array): Promise<{ file: string }>;
  beacon(recording: string, mapId: string, body: Uint8Array): boolean;
}>;

export type RecorderSettings = Readonly<{ auto(): boolean; maps(): readonly string[] }>;

export type ReplaySource = Readonly<{
  tap(): ReplayTap | null;
  stock(): StockState;
  startState?(counters: StartCounters): StartState;
  gamePointer?(): Readonly<{ x: number; y: number }> | null;
}>;

export type RecorderDeps = Readonly<{
  game: MovelogGame;
  sink: ChunkSink;
  settings: RecorderSettings;
  now(): number;
  onPageHide(handler: () => void): void;
  replay?: ReplaySource | null;
}>;

export type StartOptions = Readonly<{ keep: boolean; filter: Filter; replay?: boolean; now?: boolean }>;

type StreamCursor = { tap: ReplayTap; epoch: number; offset: number };

type Outbox = { id: string; mapId: string; pending: Uint8Array[]; pendingBytes: number; inFlight: boolean; file: string | null; made: number; written: number; closed: boolean; error: string | null };

type PlayerKey = Readonly<{ login: string; nickname: string; team: number; isLocal: boolean }>;

type Session = {
  outbox: Outbox;
  options: StartOptions;
  startMs: number;
  frame: number;
  encoder: RecordEncoder;
  strings: Map<string, number>;
  stringsWritten: Set<number>;
  players: Map<number, PlayerKey>;
  dead: Map<number, boolean>;
  scopeKey: string;
  levelToken: unknown;
  paused: boolean;
  role: Role;
  dropped: number;
  rateStart: number;
  rateCount: number;
  rate: number;
  stream: StreamCursor | null;
  startKind: number | null;
  pointer: Readonly<{ x: number; y: number }> | null;
};

export type RecorderStatus = Readonly<{
  state: RecordingState;
  file: string | null;
  mapId: string | null;
  made: number;
  written: number;
  players: number;
  recordsPerSecond: number;
  role: Role | null;
  keep: boolean;
  filter: Filter;
  frames: number;
  dropped: number;
  error: string | null;
  replay: boolean;
  replayStart: number | null;
}>;

export type StopResult = Readonly<{ file: string | null; made: number }>;

const samePlayer = (first: PlayerKey, second: PlayerKey): boolean => first.login === second.login && first.nickname === second.nickname && first.team === second.team && first.isLocal === second.isLocal;

export function createRecorder({ game, sink, settings, now, onPageHide, replay = null }: RecorderDeps) {
  let session: Session | null = null;
  let armed: StartOptions | null = null;
  let lastAutoScope: string | null = null;
  let lastClosed: Outbox | null = null;
  let started = 0;
  let pageFrame = 0;
  let wasInLevel = false;
  let lastLevelToken: unknown;
  const outboxes = new Set<Outbox>();

  const scopeKey = (): string => scopeKeyOf({ multiplayer: game.multiplayer(), matchId: game.matchId(), mapId: game.mapId() });
  const roleNow = (): Role => {
    if (!game.multiplayer()) return ROLE.singleplayer;
    return game.spectating() ? ROLE.spectator : ROLE.player;
  };

  function push(outbox: Outbox, chunks: readonly Uint8Array[]): void {
    for (const chunk of chunks) {
      outbox.pending.push(chunk);
      outbox.pendingBytes += chunk.length;
      outbox.made += chunk.length;
    }
  }

  const waitsForLevelStart = (options: StartOptions): boolean => !!options.replay && !options.now;

  function open(options: StartOptions, kind: number = START_KIND.levelStart): Session {
    const startMs = now();
    const mapId = game.mapId() ?? '';
    const role = roleNow();
    const outbox: Outbox = { id: recordingIdOf(startMs, ++started), mapId, pending: [], pendingBytes: 0, inFlight: false, file: null, made: 0, written: 0, closed: false, error: null };
    const presentFields = game.presentFields();
    const opened: Session = {
      outbox, options, startMs, frame: -1, encoder: createRecordEncoder(presentFields), strings: new Map(), stringsWritten: new Set(), players: new Map(), dead: new Map(),
      scopeKey: scopeKey(), levelToken: game.levelToken(), paused: false, role, dropped: 0, rateStart: startMs, rateCount: 0, rate: 0, stream: null, startKind: null, pointer: null,
    };
    push(outbox, [fileStart(), headerChunk({
      gameBuild: game.gameBuild(), mapId, matchId: game.multiplayer() ? game.matchId() : '', role, ranked: game.ranked(), startTime: startMs,
      localSlot: role === ROLE.spectator ? NO_SLOT : game.localSlot(), filter: describeFilter(options.filter), presentFields,
    })]);
    const tap = options.replay ? replay?.tap() ?? null : null;
    if (tap && replay) {
      opened.stream = openStream(outbox, tap, replay.stock());
      opened.startKind = kind;
      if (replay.startState) {
        push(outbox, [startChunk(replay.startState({
          kind, pageFrame, randomCalls: tap.randomCalls(), dateReads: tap.dateReads(), performanceReads: tap.performanceReads(), streamBytes: opened.stream.offset,
        }))]);
      }
    }
    outboxes.add(outbox);
    session = opened;
    return opened;
  }

  function streamChunks(frame: number, flags: number, bytes: Uint8Array): Uint8Array[] {
    return splitAtEntries(bytes, STREAM_CHUNK_BYTES_MAX).map((part, index) => streamChunk({ frame, flags: index === 0 ? flags : 0, bytes: part }));
  }

  function openStream(outbox: Outbox, tap: ReplayTap, stock: StockState): StreamCursor {
    const epoch = tap.epoch();
    const preamble = tap.take(0);
    const page = tap.pageState();
    push(outbox, [
      replayChunk({
        seed: tap.seed, firstRandoms: tap.firstRandoms(), randomCallsBefore: tap.randomCallsAtEpoch(), complete: epoch === 0, stock: stock.stock, settings: stock.settings,
        features: stock.features, capabilities: stock.capabilities, settingOwners: stock.settingOwners, binds: stock.binds,
      }),
      ...(page ? [pageChunk(page)] : []),
      ...streamChunks(PREAMBLE_FRAME, 0, preamble),
    ]);
    return { tap, epoch, offset: preamble.length };
  }

  function writeStream(current: Session, frame: number): void {
    const cursor = current.stream;
    if (!cursor) return;
    let flags = 0;
    if (cursor.tap.epoch() !== cursor.epoch) {
      cursor.epoch = cursor.tap.epoch();
      cursor.offset = 0;
      flags = bitOf(STREAM_FLAG_BIT.restart);
    }
    const bytes = cursor.tap.take(cursor.offset);
    cursor.offset += bytes.length;
    if (!bytes.length && !flags) return;
    push(current.outbox, streamChunks(frame, flags, bytes));
    if (current.outbox.pendingBytes > PENDING_BYTES_MAX) send(current.outbox);
  }

  function close(closing: Session): void {
    writeStream(closing, Math.max(0, closing.frame));
    push(closing.outbox, [eventChunk({ frame: Math.max(0, closing.frame), tag: EVENT_TAG.end })]);
    closing.outbox.closed = true;
    lastClosed = closing.outbox;
    session = null;
    flush();
  }

  function forgetSlots(current: Session): void {
    current.encoder.forgetAll();
    current.players.clear();
    current.stringsWritten.clear();
    current.dead.clear();
  }

  function gunIndex(current: Session, model: string | null, before: Uint8Array[]): number {
    if (!model) return NO_GUN;
    let index = current.strings.get(model);
    if (index === undefined) {
      index = current.strings.size;
      current.strings.set(model, index);
    }
    if (!current.stringsWritten.has(index)) {
      before.push(stringChunk(index, model));
      current.stringsWritten.add(index);
    }
    return index;
  }

  function sample(current: Session, time: number): void {
    const before: Uint8Array[] = [];
    const records: EncodedRecord[] = [];
    const events: EventEntry[] = [];
    const seen = new Set<number>();
    const forceKeyframes = current.paused;
    current.paused = false;
    for (const reading of game.characters()) {
      if (!passesFilter(current.options.filter, reading)) continue;
      seen.add(reading.slot);
      const key: PlayerKey = { login: reading.login, nickname: reading.nickname, team: reading.team, isLocal: reading.isLocal };
      const known = current.players.get(reading.slot);
      if (!known || !samePlayer(known, key)) {
        before.push(playerChunk({ slot: reading.slot, loginHash: loginHash(reading.login), team: reading.team, isLocal: reading.isLocal }));
        current.players.set(reading.slot, key);
        current.encoder.forget(reading.slot);
        current.dead.delete(reading.slot);
      }
      const isDead = isDeadReading(reading);
      const wasDead = current.dead.get(reading.slot);
      if (wasDead !== undefined && wasDead !== isDead) events.push({ frame: current.frame, tag: isDead ? EVENT_TAG.death : EVENT_TAG.respawn, slot: reading.slot });
      current.dead.set(reading.slot, isDead);
      const encoded = current.encoder.encode(reading.slot, sampleOf(reading, gunIndex(current, reading.gunModel, before)), forceKeyframes);
      if (encoded.record) records.push(encoded.record);
      if (encoded.teleported) events.push({ frame: current.frame, tag: EVENT_TAG.teleport, slot: reading.slot });
    }
    for (const slot of [...current.players.keys()]) {
      if (seen.has(slot)) continue;
      events.push({ frame: current.frame, tag: EVENT_TAG.playerLeft, slot });
      current.players.delete(slot);
      current.encoder.forget(slot);
      current.dead.delete(slot);
    }
    if (current.outbox.pendingBytes > PENDING_BYTES_MAX && !current.stream) {
      current.dropped++;
      forgetSlots(current);
      current.paused = true;
      return;
    }
    const flags = game.lowPhysics() ? bitOf(FRAME_FLAG_BIT.lowPhysics) : 0;
    const frame = { frame: current.frame, time: time - current.startMs, step: clampU16(game.step() * STEP_SCALE), fps: game.fps(), flags, records };
    push(current.outbox, [...before, ...frameChunks(frame), ...events.map(eventChunk)]);
    countRate(current, time, records.length);
  }

  function countRate(current: Session, time: number, records: number): void {
    current.rateCount += records;
    const elapsed = time - current.rateStart;
    if (elapsed < MILLISECONDS_PER_SECOND) return;
    current.rate = (current.rateCount * MILLISECONDS_PER_SECOND) / elapsed;
    current.rateStart = time;
    current.rateCount = 0;
  }

  function wantsAuto(): boolean {
    if (!settings.auto()) return false;
    const mapId = (game.mapId() ?? '').toLowerCase();
    return !!mapId && settings.maps().includes(mapId) && scopeKey() !== lastAutoScope;
  }

  function notePointer(current: Session): void {
    const tap = current.stream?.tap;
    const isCheckFrame = current.frame % POINTER_CHECK_FRAMES === 0;
    const pointer = tap && isCheckFrame ? replay?.gamePointer?.() ?? null : null;
    if (!tap || !pointer) return;
    const last = current.pointer;
    const isSame = last !== null && Object.is(last.x, pointer.x) && Object.is(last.y, pointer.y);
    if (isSame) return;
    current.pointer = pointer;
    tap.input({ tag: STREAM_TAG.gamePointer, x: pointer.x, y: pointer.y });
  }

  function openArmed(options: StartOptions, levelStarted: boolean): void {
    if (waitsForLevelStart(options) && !levelStarted) return;
    if (!options.keep) armed = null;
    open(options, levelStarted ? START_KIND.levelStart : START_KIND.midLevel);
  }

  function frame(): void {
    pageFrame++;
    const inLevel = game.inLevel();
    const loading = game.loading();
    const token = inLevel ? game.levelToken() : undefined;
    const levelStarted = inLevel && (!wasInLevel || token !== lastLevelToken);
    wasInLevel = inLevel;
    if (inLevel) lastLevelToken = token;
    if (session && !inLevel && !loading) close(session);
    else if (session && inLevel && scopeKey() !== session.scopeKey) close(session);
    if (!session && inLevel) {
      if (armed) openArmed(armed, levelStarted);
      else if (wantsAuto()) {
        lastAutoScope = scopeKey();
        open({ keep: false, filter: EVERYONE });
      }
    }
    const current = session;
    if (!current) return;
    current.frame++;
    notePointer(current);
    writeStream(current, current.frame);
    if (!inLevel || !game.running()) {
      current.paused = true;
      return;
    }
    if (token !== current.levelToken) {
      current.levelToken = token;
      push(current.outbox, [eventChunk({ frame: current.frame, tag: EVENT_TAG.roundRestart })]);
      current.encoder.forgetAll();
      current.dead.clear();
    }
    sample(current, now());
  }

  function start(options: StartOptions): RecordingState {
    if (session) throw new Error(RECORDER_TEXT.alreadyRecording);
    if (options.replay && !replay?.tap()) throw new Error(RECORDER_TEXT.noReplayTap);
    const startsNow = game.inLevel() && !waitsForLevelStart(options);
    if (!startsNow) {
      if (!options.keep && !waitsForLevelStart(options)) throw new Error(RECORDER_TEXT.notInLevel);
      armed = options;
      return RECORDING_STATE.waiting;
    }
    armed = options.keep ? options : null;
    open(options, options.replay ? START_KIND.midLevel : START_KIND.levelStart);
    return RECORDING_STATE.recording;
  }

  function stop(): StopResult | null {
    const wasArmed = armed !== null;
    armed = null;
    if (!session) return wasArmed ? { file: null, made: 0 } : null;
    const { outbox } = session;
    close(session);
    return { file: outbox.file, made: outbox.made };
  }

  function mark(label: string): number {
    if (!session) throw new Error(RECORDER_TEXT.notRecording);
    const at = Math.max(0, session.frame);
    push(session.outbox, [eventChunk({ frame: at, tag: EVENT_TAG.mark, label })]);
    return at;
  }

  function command(line: string): void {
    if (!session?.stream) return;
    push(session.outbox, [eventChunk({ frame: Math.max(0, session.frame), tag: EVENT_TAG.command, label: line })]);
  }

  function nextBody(outbox: Outbox): Uint8Array {
    let count = 0;
    let size = 0;
    for (const part of outbox.pending) {
      if (count && size + part.length > SEND_BYTES_MAX) break;
      size += part.length;
      count++;
    }
    const body = joinBytes(outbox.pending.splice(0, count));
    outbox.pendingBytes -= body.length;
    return body;
  }

  function send(outbox: Outbox): void {
    if (outbox.inFlight || !outbox.pending.length) return;
    const body = nextBody(outbox);
    outbox.inFlight = true;
    let sent = false;
    sink.send(outbox.id, outbox.mapId, body).then(({ file }) => {
      outbox.file = file;
      outbox.written += body.length;
      outbox.error = null;
      sent = true;
    }, (error: unknown) => {
      outbox.pending.unshift(body);
      outbox.pendingBytes += body.length;
      outbox.error = (error as Error).message;
    }).finally(() => {
      outbox.inFlight = false;
      if (outbox.closed && !outbox.pending.length) outboxes.delete(outbox);
      else if (sent && outbox.pendingBytes > SEND_BYTES_MAX) send(outbox);
    });
  }

  function flush(): void {
    for (const outbox of outboxes) send(outbox);
  }

  function pageHidden(): void {
    if (session) {
      writeStream(session, Math.max(0, session.frame));
      push(session.outbox, [eventChunk({ frame: Math.max(0, session.frame), tag: EVENT_TAG.end })]);
      session.outbox.closed = true;
      session = null;
    }
    for (const outbox of outboxes) {
      if (!outbox.pending.length) continue;
      if (sink.beacon(outbox.id, outbox.mapId, joinBytes(outbox.pending))) {
        outbox.pending = [];
        outbox.pendingBytes = 0;
      }
    }
  }

  onPageHide(pageHidden);

  function status(): RecorderStatus {
    const shown = session?.outbox ?? lastClosed;
    return {
      state: session ? RECORDING_STATE.recording : armed ? RECORDING_STATE.waiting : RECORDING_STATE.off,
      file: shown?.file ?? null,
      mapId: shown?.mapId ?? null,
      made: shown?.made ?? 0,
      written: shown?.written ?? 0,
      players: session?.players.size ?? 0,
      recordsPerSecond: session?.rate ?? 0,
      role: session?.role ?? null,
      keep: (session?.options.keep ?? false) || (armed?.keep ?? false),
      filter: session?.options.filter ?? armed?.filter ?? EVERYONE,
      frames: session ? session.frame + 1 : 0,
      dropped: session?.dropped ?? 0,
      error: shown?.error ?? null,
      replay: (session?.stream ?? null) !== null || (armed?.replay ?? false),
      replayStart: session?.startKind ?? null,
    };
  }

  return Object.freeze({ start, stop, mark, command, frame, flush, status, isRecording: () => session !== null, inLevel: () => game.inLevel() });
}

export type Recorder = ReturnType<typeof createRecorder>;
