import { EVENT_TAG, FRAME_FLAG_BIT, MILLISECONDS_PER_SECOND, NO_GUN, NO_SLOT, PENDING_BYTES_MAX, ROLE, STEP_SCALE, type Role } from '../constants.ts';
import { RECORDING_STATE, type RecordingState } from '../keys.ts';
import { RECORDER_TEXT } from '../text.ts';
import { clampU16, joinBytes } from '../domain/bytes.ts';
import { createRecordEncoder, type RecordEncoder } from '../domain/encoder.ts';
import { bitOf, type EncodedRecord, type EventEntry } from '../domain/format.ts';
import { EVERYONE, describeFilter, passesFilter, type Filter } from '../domain/filter.ts';
import { loginHash } from '../domain/login-hash.ts';
import { isDeadReading, sampleOf, type CharacterReading } from '../domain/sample.ts';
import { recordingIdOf, scopeKeyOf } from '../domain/scope.ts';
import { eventChunk, fileStart, frameChunks, headerChunk, playerChunk, stringChunk } from '../domain/writer.ts';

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

export type RecorderDeps = Readonly<{
  game: MovelogGame;
  sink: ChunkSink;
  settings: RecorderSettings;
  now(): number;
  onPageHide(handler: () => void): void;
}>;

export type StartOptions = Readonly<{ keep: boolean; filter: Filter }>;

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
}>;

export type StopResult = Readonly<{ file: string | null; made: number }>;

const samePlayer = (first: PlayerKey, second: PlayerKey): boolean => first.login === second.login && first.nickname === second.nickname && first.team === second.team && first.isLocal === second.isLocal;

export function createRecorder({ game, sink, settings, now, onPageHide }: RecorderDeps) {
  let session: Session | null = null;
  let armed: StartOptions | null = null;
  let lastAutoScope: string | null = null;
  let lastClosed: Outbox | null = null;
  let started = 0;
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

  function open(options: StartOptions): Session {
    const startMs = now();
    const mapId = game.mapId() ?? '';
    const role = roleNow();
    const outbox: Outbox = { id: recordingIdOf(startMs, ++started), mapId, pending: [], pendingBytes: 0, inFlight: false, file: null, made: 0, written: 0, closed: false, error: null };
    const presentFields = game.presentFields();
    const opened: Session = {
      outbox, options, startMs, frame: -1, encoder: createRecordEncoder(presentFields), strings: new Map(), stringsWritten: new Set(), players: new Map(), dead: new Map(),
      scopeKey: scopeKey(), levelToken: game.levelToken(), paused: false, role, dropped: 0, rateStart: startMs, rateCount: 0, rate: 0,
    };
    push(outbox, [fileStart(), headerChunk({
      gameBuild: game.gameBuild(), mapId, matchId: game.multiplayer() ? game.matchId() : '', role, ranked: game.ranked(), startTime: startMs,
      localSlot: role === ROLE.spectator ? NO_SLOT : game.localSlot(), filter: describeFilter(options.filter), presentFields,
    })]);
    outboxes.add(outbox);
    session = opened;
    return opened;
  }

  function close(closing: Session): void {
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
    if (current.outbox.pendingBytes > PENDING_BYTES_MAX) {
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

  function frame(): void {
    const inLevel = game.inLevel();
    const loading = game.loading();
    if (session && !inLevel && !loading) close(session);
    else if (session && inLevel && scopeKey() !== session.scopeKey) close(session);
    if (!session && inLevel) {
      if (armed) open(armed);
      else if (wantsAuto()) {
        lastAutoScope = scopeKey();
        open({ keep: false, filter: EVERYONE });
      }
    }
    const current = session;
    if (!current) return;
    current.frame++;
    if (!inLevel || !game.running()) {
      current.paused = true;
      return;
    }
    const token = game.levelToken();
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
    if (!game.inLevel()) {
      if (!options.keep) throw new Error(RECORDER_TEXT.notInLevel);
      armed = options;
      return RECORDING_STATE.waiting;
    }
    armed = options.keep ? options : null;
    open(options);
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

  function send(outbox: Outbox): void {
    if (outbox.inFlight || !outbox.pending.length) return;
    const body = joinBytes(outbox.pending);
    outbox.pending = [];
    outbox.pendingBytes = 0;
    outbox.inFlight = true;
    sink.send(outbox.id, outbox.mapId, body).then(({ file }) => {
      outbox.file = file;
      outbox.written += body.length;
      outbox.error = null;
    }, (error: unknown) => {
      outbox.pending.unshift(body);
      outbox.pendingBytes += body.length;
      outbox.error = (error as Error).message;
    }).finally(() => {
      outbox.inFlight = false;
      if (outbox.closed && !outbox.pending.length) outboxes.delete(outbox);
    });
  }

  function flush(): void {
    for (const outbox of outboxes) send(outbox);
  }

  function pageHidden(): void {
    if (session) {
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
    };
  }

  return Object.freeze({ start, stop, mark, frame, flush, status, isRecording: () => session !== null });
}

export type Recorder = ReturnType<typeof createRecorder>;
