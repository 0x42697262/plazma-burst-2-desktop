import { KILOBYTE, SIZE_DECIMALS } from './constants.ts';

export const DOMAIN_TEXT = Object.freeze({
  pastEnd: (offset: number, wanted: number, length: number) => `read past the end: ${wanted} bytes at ${offset} of ${length}`,
  notALog: 'not a movement log: the file does not start with PB2ML',
  newerVersion: (version: number, known: number) => `format version ${version} is newer than this reader (${known})`,
  badVarint: (offset: number) => `a number at ${offset} is too long`,
  unknownStreamKind: (kind: number) => `unknown stream entry kind ${kind}`,
  unknownStreamTag: (tag: number) => `unknown stream entry tag ${tag}`,
  unknownNumberForm: (form: number) => `unknown number form ${form}`,
  noSelectors: 'no players given: write me, a slot number, or a login or nickname, separated by commas',
});

export const RECORDER_TEXT = Object.freeze({
  alreadyRecording: 'already recording: stop the recording first',
  notInLevel: 'not in a match or level: start one, or use "movelog start --keep" to start with the next one',
  notRecording: 'not recording: "movelog start" first',
  noReplayTap: 'replay recording is off: start the app with PB2_FEATURES=+movelog.replay (docs/features/movelog.md, "Replay recordings")',
});

const signed = (value: number) => (value >= 0 ? `+${value}` : String(value));

export const NAMES_TEXT = Object.freeze({
  keys: Object.freeze(['left', 'right', 'up', 'down', 'fire', 'limp']),
  states: Object.freeze(['dead', 'down', 'ground', 'crouching', 'vehicle']),
  roles: Object.freeze(['player', 'spectator', 'singleplayer']),
  fields: Object.freeze(['position', 'position change', 'velocity', 'aim', 'keys', 'state', 'HP', 'gun', 'body control', 'crouch', 'fire key', 'limp key', 'on the ground']),
  events: Object.freeze({ 1: 'round restart', 2: 'death', 3: 'respawn', 4: 'player left', 5: 'mark', 6: 'teleport', 7: 'end of recording', 8: 'command' } as Readonly<Record<number, string>>),
  stock: Object.freeze(['hooks on', 'mods on', 'console settings changed', 'lobby task guard on', 'key binds set']),
  difficulties: Object.freeze(['unknown', 'easy', 'normal', 'hard', 'impossible']),
  startKinds: Object.freeze(['at a level start', 'mid-level (--now): not replayable from its start']),
  inputs: Object.freeze({
    1: 'key down', 2: 'key up', 3: 'pointer move', 4: 'mouse down', 5: 'mouse up', 6: 'click', 7: 'context menu', 8: 'wheel', 9: 'focus', 10: 'blur',
    11: 'visibility', 12: 'pointer lock', 13: 'view', 14: 'game pointer', 15: 'mouse over', 16: 'mouse out', 17: 'text input',
  } as Readonly<Record<number, string>>),
  tasks: Object.freeze({
    18: 'animation frames', 19: 'timeouts', 20: 'interval ticks', 21: 'continuations', 22: 'scripts', 23: 'asset loads', 24: 'other events',
  } as Readonly<Record<number, string>>),
  observed: Object.freeze([
    'animation frames', 'timeouts', 'intervals', 'event listeners', 'on… handlers', 'fetch', 'response bodies', 'audio decoding', 'scripts', 'app callers', 'storage',
    'crypto digests', 'clipboard', 'blob reads', 'peer connection steps',
  ]),
  unknown: (value: number) => `#${value}`,
  none: 'none',
  joiner: '+',
  listJoiner: ', ',
});

const countText = (count: number | null): string => (count === null ? '?' : String(count));

export type SessionFacts = Readonly<{ fresh: boolean; load: number; copied: readonly string[]; cookies: number; databases: number | null; caches: number | null; workers: number | null }>;

export const SESSION_TEXT = Object.freeze({
  describe: (facts: SessionFacts) => `${facts.fresh ? `fresh, in memory, page load ${facts.load}, copied in: ${facts.copied.join(', ') || 'nothing'}` : 'the app\'s normal session, not fresh'}; at page load ${facts.cookies} cookie${facts.cookies === 1 ? '' : 's'}, IndexedDB databases ${countText(facts.databases)}, Cache Storage caches ${countText(facts.caches)}, service workers ${countText(facts.workers)}`,
});

export const DUMP_TEXT = Object.freeze({
  header: (file: string, version: number, build: string, mapId: string, role: string, started: string, filter: string) => `${file}: format ${version}, game ${build || '?'}, map ${mapId || '?'}, ${role}, started ${started}, filter ${filter}`,
  match: (matchId: string, ranked: boolean, localSlot: number) => `  match ${matchId || '-'}${ranked ? ', ranked' : ''}, your slot ${localSlot < 0 ? 'none' : localSlot}`,
  present: (present: string, missing: string) => `  fields: ${present}${missing ? ` (not readable: ${missing})` : ''}`,
  noHeader: '(no header)',
  player: (slot: number, hash: string, team: number, isLocal: boolean) => `player: slot ${slot}, login #${hash}, team ${team}${isLocal ? ' (you)' : ''}`,
  frame: (frame: number, seconds: string, step: string, fps: number, isLow: boolean, records: number) => `frame ${frame}  +${seconds} s  step ${step}  ${fps || '?'} fps  ${isLow ? 'LOW' : 'HIGH'}  ${records} record${records === 1 ? '' : 's'}`,
  record: (slot: number, absolute: boolean, parts: readonly string[]) => `  slot ${slot}${absolute ? ' abs' : ''} ${parts.join(' ')}`,
  position: (positionX: string, positionY: string) => `pos ${positionX},${positionY}`,
  velocity: (velocityX: string, velocityY: string) => `vel ${velocityX},${velocityY}`,
  aim: (aimX: number, aimY: number) => `aim ${signed(aimX)},${signed(aimY)}`,
  keys: (keys: string) => `keys ${keys}`,
  state: (state: string) => `state ${state}`,
  hp: (hp: number) => `hp ${hp}%`,
  gun: (gun: string) => `gun ${gun}`,
  noGun: 'none',
  control: (control: string) => `control ${control}`,
  crouch: (crouch: string) => `crouch ${crouch}`,
  slotEvent: (name: string, slot: number) => `  event: ${name}, slot ${slot}`,
  markEvent: (label: string) => `  event: mark "${label}"`,
  commandEvent: (line: string) => `  event: command "${line}"`,
  replay: (seed: number, randoms: number, complete: boolean, stock: string, settings: string) => `  replay: seed ${seed}, ${randoms} first random values, stream ${complete ? 'from page load' : 'cut (not from page load)'}, ${stock || 'stock game'}${settings ? `, settings ${settings}` : ''}`,
  start: (kind: string, pageFrame: number, difficulty: string, storage: string, mapHash: string, mapBytes: number) => `  start: ${kind}, page frame ${pageFrame}, difficulty ${difficulty}, map ${mapBytes} bytes sha256 ${mapHash}, storage ${storage || 'none'}`,
  storedText: (name: string, bytes: number, note: string) => `${name} ${bytes} bytes${note}`,
  storedRedacted: ' (secrets hidden)',
  storedNotKept: ' (not kept)',
  flagsOn: (features: string, capabilities: string) => `  on: features ${features || 'none'}; capabilities ${capabilities || 'none'}`,
  inert: (settings: string) => `  settings of features that were off (inert): ${settings}`,
  inertSetting: (key: string, owner: string) => `${key} (${owner})`,
  inputCounts: (counts: string) => `  inputs: ${counts || 'none'}`,
  taskCounts: (counts: string, bodyBytes: number) => `  tasks: ${counts || 'none'}; bodies read ${bodyBytes} bytes`,
  page: (path: string, timeOrigin: number, observed: string, storage: string) => `  page load: ${path || '?'}, time origin ${timeOrigin}, observed ${observed || 'nothing'}, storage ${storage || 'none'}`,
  session: (described: string) => `  session: ${described}`,
  inputCount: (name: string, count: number) => `${name} ${count}`,
  plainEvent: (name: string) => `  event: ${name}`,
  limited: (limit: number) => `(stopped after ${limit} records: --limit N shows more)`,
  truncated: '(the file ends inside a chunk: the app stopped while writing; everything before it is above)',
});

export const FILE_TEXT = Object.freeze({
  fileName: (stamp: string, map: string, attempt: number) => `${stamp}_${map}${attempt > 1 ? `-${attempt}` : ''}`,
  badRecording: 'bad recording id',
  badFile: 'not a recording file name (<date>_<time>_<map>.pb2ml)',
  noSuchFile: (file: string) => `no recording ${file}`,
  tooLarge: (max: number) => `too large: at most ${max} bytes at once`,
  stillWriting: (file: string) => `${file} is still being recorded: stop the recording first`,
  writeFailed: (message: string) => `Movement log not written: ${message}`,
});

export const WRAPPER_TEXT = Object.freeze({
  seeded: (seed: number) => `Replay recording (movelog.replay): the game starts with random seed ${seed}, chosen for this run`,
  freshSession: (load: number, copied: string) => `Replay recording: the game page runs in a fresh in-memory session (page load ${load}); copied in from the normal session: ${copied || 'nothing (it has no save)'}`,
  copiedItem: (name: string, size: string, hidden: boolean) => `${name} (${size}${hidden ? ', login proof hidden' : ''})`,
  copyFailed: (message: string) => `Replay recording: the save could not be read from the normal session (${message}); the page starts with no save`,
  readTimedOut: (milliseconds: number) => `no answer in ${milliseconds} ms`,
});

export const ROUTE_TEXT = Object.freeze({
  notAvailable: 'not available in remote play',
});

export const SIZE_TEXT = Object.freeze({
  size: (bytes: number) => (bytes < KILOBYTE ? `${bytes} B` : `${(bytes / KILOBYTE).toFixed(SIZE_DECIMALS)} KB`),
  usage: (usage: string) => `usage: ${usage}`,
});

export const HOOK_NAME = Object.freeze({ frame: 'Movement log', flush: 'Movement log writing' });
