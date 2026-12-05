import { game } from '#console/kernel/game/bindings.ts';
import { nameOf, PAGE_CLIENT } from '#console/kernel/game/names.ts';
import { readGlobal, writeGlobal } from '#console/kernel/game/globals.ts';
import { CLIENT } from '#shared/features/keys.ts';
import type { MovingCharacter } from '#console/kernel/game/types.ts';

export const usesNativeSweep = PAGE_CLIENT.id === CLIENT.sadburstErich5;

export type Point = { x: number; y: number };
type Aim = { x: unknown; y: unknown };
type NativeStep = (this: unknown, ...args: unknown[]) => unknown;
type Calculate = (cursor: Point, starting: boolean) => Aim | null;
type HeldInput = {
  character: MovingCharacter; updateName: string; original: NativeStep; wrapper: NativeStep;
  pointerX: string; pointerY: string; aimX: string; aimY: string; lastCursor: Point | null; calculate: Calculate; started: boolean;
};

let heldInput: HeldInput | null = null;

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

export function releaseNativeAim(): void {
  const held = heldInput;
  if (!held) return;
  heldInput = null;
  if (readGlobal(held.updateName) === held.wrapper) writeGlobal(held.updateName, held.original);
  if (held.lastCursor) {
    held.character[held.aimX] = held.lastCursor.x;
    held.character[held.aimY] = held.lastCursor.y;
  }
}

export function holdNativeAim(character: MovingCharacter, calculate: Calculate, stop: () => void): void {
  if (heldInput?.character === character) {
    if (readGlobal(heldInput.updateName) !== heldInput.wrapper) {
      stop();
      return;
    }
    heldInput.calculate = calculate;
    return;
  }
  releaseNativeAim();
  const updateName = nameOf('updateCharacters');
  const original = readGlobal(updateName);
  if (typeof original !== 'function') {
    stop();
    return;
  }
  const step = original as NativeStep;
  const pointerX = nameOf('aimPointerX');
  const pointerY = nameOf('aimPointerY');
  const aimX = nameOf('charAimX');
  const aimY = nameOf('charAimY');
  const wrapper: NativeStep = function (...args) {
    const held = heldInput;
    if (!held || held.wrapper !== wrapper || !game.inLevelFrame() || game.chars()[game.me()] !== character) return step.apply(this, args);
    const rawX = readGlobal(pointerX);
    const rawY = readGlobal(pointerY);
    const camera = game.camera();
    const zoom = game.zoom();
    if (!finite(rawX) || !finite(rawY) || !camera || !finite(camera.x) || !finite(camera.y) || !finite(zoom) || zoom <= 0 || !finite(character.x) || !finite(character.y)) {
      stop();
      return step.apply(this, args);
    }
    const cursor = { x: (rawX - camera.x) / zoom, y: (rawY - camera.y) / zoom };
    if (!finite(cursor.x) || !finite(cursor.y)) {
      stop();
      return step.apply(this, args);
    }
    held.lastCursor = cursor;
    let aim: Aim | null;
    try {
      aim = held.calculate(cursor, !held.started);
    } catch {
      stop();
      return step.apply(this, args);
    }
    if (!aim) return step.apply(this, args);
    held.started = true;
    const screenX = finite(aim.x) ? aim.x * zoom + camera.x : NaN;
    const screenY = finite(aim.y) ? aim.y * zoom + camera.y : NaN;
    if (!finite(screenX) || !finite(screenY)) {
      stop();
      return step.apply(this, args);
    }
    try {
      writeGlobal(pointerX, screenX);
      writeGlobal(pointerY, screenY);
      return step.apply(this, args);
    } catch (error) {
      stop();
      throw error;
    } finally {
      writeGlobal(pointerX, rawX);
      writeGlobal(pointerY, rawY);
    }
  };
  heldInput = { character, updateName, original: step, wrapper, pointerX, pointerY, aimX, aimY, lastCursor: null, calculate, started: false };
  try {
    writeGlobal(updateName, wrapper);
    if (readGlobal(updateName) !== wrapper) stop();
  } catch {
    stop();
  }
}
