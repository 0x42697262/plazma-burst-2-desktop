import { game } from '#console/kernel/game/bindings.ts';
import { nameOf } from '#console/kernel/game/names.ts';
import { SWEEP_NAME_KEYS, SWEEP_NATIVE_INPUT_KEYS } from '#shared/clients/keys.ts';
import { releaseNativeAim, usesNativeSweep } from './native-input.ts';

type AimHolder = Record<string, unknown> & { x: number; y: number };
type HeldAim = { character: AimHolder; fieldX: string; fieldY: string; gameAim: { x: unknown; y: unknown } };

export type SwingAim = Readonly<{ axisX: number; axisY: number; along: number; across: number }>;

export const LEVEL_SWING: SwingAim = Object.freeze({ axisX: 0, axisY: 1, along: 0, across: 1 });

export type SweepState = {
  active: boolean; direction: number; range: number; inverse: boolean; upOnly: boolean; swing: SwingAim | null; atCursor: boolean; sideCarry: number; ragdollCarry: number;
  held: HeldAim | null; holdsKeys: boolean;
};

export const sweep: SweepState = { active: false, direction: 1, range: 0, inverse: false, upOnly: false, swing: null, atCursor: false, sideCarry: 0, ragdollCarry: 0, held: null, holdsKeys: false };

export function requireSweepNames(): void {
  for (const key of SWEEP_NAME_KEYS) nameOf(key);
  if (usesNativeSweep) for (const key of SWEEP_NATIVE_INPUT_KEYS) nameOf(key);
}

type KeyName = 'ragdoll' | 'mouse' | 'left' | 'right';
type HeldKeys = Partial<Record<KeyName, boolean>>;
const keysHeld = new Set<KeyName>();

export function holdKeys(wanted: Readonly<{ ragdoll: boolean | null; mouse: boolean; side: number | null }>): void {
  const held: HeldKeys = {};
  if (wanted.ragdoll !== null) held.ragdoll = wanted.ragdoll;
  if (wanted.mouse) held.mouse = true;
  if (wanted.side !== null) {
    held.left = wanted.side < 0;
    held.right = wanted.side > 0;
  }
  for (const name of Object.keys(held) as KeyName[]) keysHeld.add(name);
  sweep.holdsKeys = keysHeld.size > 0;
  game.holdKeys(held);
}

function releaseKeys(): void {
  if (!keysHeld.size) return;
  const released: HeldKeys = {};
  for (const name of keysHeld) released[name] = false;
  keysHeld.clear();
  sweep.holdsKeys = false;
  game.holdKeys(released);
}

export function cursorSide(character: AimHolder, cursorX: unknown, deadZone: number): number {
  if (typeof cursorX !== 'number' || Math.abs(cursorX - character.x) <= deadZone) return 0;
  return Math.sign(cursorX - character.x);
}

export function releaseAim(): void {
  releaseKeys();
  releaseNativeAim();
  const { held } = sweep;
  if (!held) return;
  sweep.held = null;
  Reflect.deleteProperty(held.character, held.fieldX);
  Reflect.deleteProperty(held.character, held.fieldY);
  held.character[held.fieldX] = held.gameAim.x;
  held.character[held.fieldY] = held.gameAim.y;
}

function swingOffset(swing: SwingAim): { x: number; y: number } {
  const across = sweep.direction * swing.across;
  return {
    x: sweep.range * (swing.along * swing.axisX + across * swing.axisY),
    y: sweep.range * (swing.along * swing.axisY - across * swing.axisX),
  };
}

function aimHeight(character: AimHolder, gameAimY: unknown): unknown {
  if (typeof gameAimY !== 'number') return gameAimY;
  if (sweep.upOnly) return character.y + Math.abs(gameAimY - character.y);
  return sweep.inverse ? character.y + (character.y - gameAimY) : gameAimY;
}

const sweptX = (character: AimHolder, gameAimX: unknown): unknown => sweep.atCursor ? gameAimX : character.x + swingOffset(sweep.swing ?? LEVEL_SWING).x;
const sweptY = (character: AimHolder, gameAimY: unknown): unknown => sweep.atCursor ? gameAimY : sweep.swing === null ? aimHeight(character, gameAimY) : character.y + swingOffset(sweep.swing).y;

export function sweptAim(character: AimHolder, cursor: { x: unknown; y: unknown }): { x: unknown; y: unknown } {
  return { x: sweptX(character, cursor.x), y: sweptY(character, cursor.y) };
}

export function holdAim(character: AimHolder): void {
  if (sweep.held?.character === character) return;
  releaseAim();
  const fieldX = nameOf('charAimX');
  const fieldY = nameOf('charAimY');
  const held: HeldAim = { character, fieldX, fieldY, gameAim: { x: character[fieldX], y: character[fieldY] } };
  Object.defineProperty(character, fieldX, {
    configurable: true,
    enumerable: true,
    get: (): unknown => sweptX(character, held.gameAim.x),
    set: (gameAimX: unknown): void => { held.gameAim.x = gameAimX; },
  });
  Object.defineProperty(character, fieldY, {
    configurable: true,
    enumerable: true,
    get: (): unknown => sweptY(character, held.gameAim.y),
    set: (gameAimY: unknown): void => { held.gameAim.y = gameAimY; },
  });
  sweep.held = held;
}

export function setSweeping(active: boolean): void {
  sweep.active = active;
  sweep.direction = 1;
  sweep.sideCarry = 0;
  sweep.ragdollCarry = 0;
  sweep.atCursor = false;
  if (!active) releaseAim();
}
