import { FIELD_BIT, type Role } from '../constants.ts';
import { NUMBER_KIND, type NumberKind } from '../keys.ts';

export type Header = Readonly<{
  gameBuild: string;
  mapId: string;
  matchId: string;
  role: Role;
  ranked: boolean;
  startTime: number;
  localSlot: number;
  filter: string;
  presentFields: number;
}>;

export type ReplayHeader = Readonly<{
  seed: number;
  firstRandoms: readonly number[];
  randomCallsBefore: number;
  complete: boolean;
  stock: number;
  settings: string;
  features: string;
  capabilities: string;
  settingOwners: string;
  binds: string;
}>;

export type StoredText = Readonly<{ name: string; flags: number; bytes: number; text: string }>;

export type StartView = Readonly<{
  innerWidth: number; innerHeight: number; pixelRatio: number; canvasWidth: number; canvasHeight: number; canvasLeft: number; canvasTop: number; canvasScale: number;
}>;

export type StartState = Readonly<{
  kind: number;
  pageFrame: number;
  randomCalls: number;
  dateReads: number;
  performanceReads: number;
  streamBytes: number;
  difficulty: number;
  multiplayer: boolean;
  mapHash: Uint8Array;
  mapBytes: number;
  gameSettings: string;
  view: StartView;
  pointerLock: number;
  gamePointerX: number;
  gamePointerY: number;
  storage: readonly StoredText[];
}>;

export type StoredData = Readonly<{ databases: number | null; caches: number | null; workers: number | null }>;

export type PageSession = StoredData & Readonly<{ flags: number; load: number; copied: readonly string[] }>;

export type PageState = Readonly<{
  timeOrigin: number;
  dateNow: number;
  performanceNow: number;
  path: string;
  observed: number;
  storage: readonly StoredText[];
  session: PageSession | null;
}>;

export type StreamChunkEntry = Readonly<{ frame: number; flags: number; bytes: Uint8Array }>;

export type PlayerEntry = Readonly<{ slot: number; loginHash: Uint8Array; team: number; isLocal: boolean }>;

export type Sample = Readonly<{
  x: number; y: number; vx: number; vy: number; aimX: number; aimY: number;
  keys: number; state: number; hp: number; gun: number; control: number; crouch: number;
}>;
export type SampleKey = keyof Sample;

export type EncodedRecord = Readonly<{ slot: number; mask: number; sample: Sample; dx: number; dy: number }>;

export type FrameEntry = Readonly<{ frame: number; time: number; step: number; fps: number; flags: number; records: readonly EncodedRecord[] }>;

export type EventEntry = Readonly<{ frame: number; tag: number; slot?: number; label?: string }>;

export type FieldLayout = Readonly<{ bit: number; keys: readonly SampleKey[]; kind: NumberKind }>;

export const SAMPLE_LAYOUT: readonly FieldLayout[] = Object.freeze([
  { bit: FIELD_BIT.position, keys: ['x', 'y'], kind: NUMBER_KIND.i32 },
  { bit: FIELD_BIT.velocity, keys: ['vx', 'vy'], kind: NUMBER_KIND.i16 },
  { bit: FIELD_BIT.aim, keys: ['aimX', 'aimY'], kind: NUMBER_KIND.i16 },
  { bit: FIELD_BIT.keys, keys: ['keys'], kind: NUMBER_KIND.u16 },
  { bit: FIELD_BIT.state, keys: ['state'], kind: NUMBER_KIND.u8 },
  { bit: FIELD_BIT.hp, keys: ['hp'], kind: NUMBER_KIND.u8 },
  { bit: FIELD_BIT.gun, keys: ['gun'], kind: NUMBER_KIND.u16 },
  { bit: FIELD_BIT.control, keys: ['control'], kind: NUMBER_KIND.i16 },
  { bit: FIELD_BIT.crouch, keys: ['crouch'], kind: NUMBER_KIND.u8 },
]);

export const CHANGE_LAYOUT: readonly FieldLayout[] = Object.freeze(SAMPLE_LAYOUT.filter((field) => field.bit !== FIELD_BIT.position));

export const DELTA_KIND = NUMBER_KIND.i16;

export const bitOf = (bit: number): number => 1 << bit;
export const hasBit = (mask: number, bit: number): boolean => (mask & bitOf(bit)) !== 0;
export const maskOf = (bits: readonly number[]): number => bits.reduce((mask, bit) => mask | bitOf(bit), 0);

export const EMPTY_SAMPLE: Sample = Object.freeze({ x: 0, y: 0, vx: 0, vy: 0, aimX: 0, aimY: 0, keys: 0, state: 0, hp: 0, gun: 0, control: 0, crouch: 0 });
