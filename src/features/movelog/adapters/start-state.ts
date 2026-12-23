import { read } from '#console/kernel/game/names.ts';
import type { NameKey } from '#console/kernel/game/keys.ts';
import { readGlobal } from '#console/kernel/game/globals.ts';
import { GAME_GLOBAL } from '#console/kernel/game/keys.ts';
import { REDACTED } from '#console/kernel/net/text.ts';
import { SAVE_KEY, SAVE_STORAGE_KEY } from '#kernel/game-save/keys.ts';
import { TARGET } from '../constants.ts';
import { GAME_SETTING_GLOBALS, GAME_SETTING_NAMES, IMPOSSIBLE_GLOBAL } from '../keys.ts';
import type { StartState, StoredText } from '../domain/format.ts';
import { difficultyOf, notKeptText, savedText, scaleOf, settingsText } from '../domain/start.ts';
import { sha256 } from '../domain/sha256.ts';
import { targetKindOf } from '../domain/input.ts';

export type StartCounters = Readonly<{ kind: number; pageFrame: number; randomCalls: number; dateReads: number; performanceReads: number; streamBytes: number }>;

type CanvasView = Readonly<{ width?: unknown; height?: unknown; style?: Readonly<{ left?: unknown; top?: unknown; transform?: unknown }> }>;
type ElementView = Readonly<{ tagName?: unknown; isContentEditable?: unknown }>;

const utf8 = new TextEncoder();
const SECRET_SAVE_KEYS: readonly string[] = Object.freeze([SAVE_KEY.proof]);

function safely<Value>(readValue: () => Value, fallback: Value): Value {
  try {
    return readValue();
  } catch {
    return fallback;
  }
}

const numberOf = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? value : 0);
const pixelsOf = (value: unknown): number => (typeof value === 'string' ? Number.parseFloat(value) || 0 : 0);
const named = (key: NameKey): unknown => safely(() => read(key), undefined);

function storage(): StoredText[] {
  const stored: StoredText[] = [];
  safely(() => {
    const local = globalThis.localStorage;
    const save = local.getItem(SAVE_STORAGE_KEY);
    if (save !== null) stored.push(savedText(SAVE_STORAGE_KEY, save, SECRET_SAVE_KEYS, REDACTED));
    for (let index = 0; index < local.length; index++) {
      const name = local.key(index);
      if (name !== null && name !== SAVE_STORAGE_KEY) stored.push(notKeptText(name, local.getItem(name) ?? ''));
    }
    return true;
  }, false);
  return stored;
}

function gameSettings(): string {
  const values: Record<string, unknown> = {};
  for (const name of GAME_SETTING_GLOBALS) values[name] = safely(() => readGlobal(name), undefined);
  for (const key of GAME_SETTING_NAMES) values[key] = named(key);
  return safely(() => settingsText(values), '');
}

function pointerLockKind(): number {
  const locked = safely(() => document.pointerLockElement, null) as ElementView | null;
  if (!locked) return TARGET.none;
  return targetKindOf({ isWindow: false, isDocument: false, isBody: (locked as unknown) === document.body, tagName: typeof locked.tagName === 'string' ? locked.tagName : '', isEditable: locked.isContentEditable === true, isApp: false });
}

export function startStateOf(counters: StartCounters): StartState {
  const mapText = safely(() => named('mapText'), undefined);
  const mapBytes = typeof mapText === 'string' ? utf8.encode(mapText) : new Uint8Array(0);
  const canvas = (safely(() => readGlobal(GAME_GLOBAL.canvas), null) ?? {}) as CanvasView;
  return {
    ...counters,
    difficulty: difficultyOf({ impossible: safely(() => readGlobal(IMPOSSIBLE_GLOBAL), undefined), easy: named('difficultyEasy'), hard: named('difficultyHard') }),
    multiplayer: named('mp') === true,
    mapHash: sha256(mapBytes),
    mapBytes: mapBytes.length,
    gameSettings: gameSettings(),
    view: {
      innerWidth: numberOf(globalThis.innerWidth), innerHeight: numberOf(globalThis.innerHeight), pixelRatio: numberOf(globalThis.devicePixelRatio),
      canvasWidth: numberOf(canvas.width), canvasHeight: numberOf(canvas.height), canvasLeft: pixelsOf(canvas.style?.left), canvasTop: pixelsOf(canvas.style?.top),
      canvasScale: scaleOf(canvas.style?.transform),
    },
    pointerLock: pointerLockKind(),
    gamePointerX: numberOf(safely(() => readGlobal(GAME_GLOBAL.mouseX), 0)),
    gamePointerY: numberOf(safely(() => readGlobal(GAME_GLOBAL.mouseY), 0)),
    storage: storage(),
  };
}

export function gamePointer(): Readonly<{ x: number; y: number }> | null {
  const pointerX = safely(() => readGlobal(GAME_GLOBAL.mouseX), undefined);
  const pointerY = safely(() => readGlobal(GAME_GLOBAL.mouseY), undefined);
  return typeof pointerX === 'number' && typeof pointerY === 'number' ? { x: pointerX, y: pointerY } : null;
}
