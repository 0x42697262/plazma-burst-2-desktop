import { AIM_X_FIELD, AIM_Y_FIELD } from '../../keys.ts';
import { MIN_AIM_LENGTH } from './constants.ts';

type AimHolder = Record<string, unknown> & { x: number; y: number };
type PinnedAim = { character: AimHolder; gameAim: { x: unknown; y: unknown } };

let pinned: PinnedAim | null = null;

export const isAimPinned = (): boolean => pinned !== null;

export const isAimHeldByAnother = (character: AimHolder): boolean => pinned === null
  && (typeof Object.getOwnPropertyDescriptor(character, AIM_X_FIELD)?.get === 'function' || typeof Object.getOwnPropertyDescriptor(character, AIM_Y_FIELD)?.get === 'function');

export function aimOffset(character: AimHolder): { x: number; y: number } {
  return { x: Number(character[AIM_X_FIELD]) - character.x, y: Number(character[AIM_Y_FIELD]) - character.y };
}

function unitDirection(offset: { x: number; y: number }): { x: number; y: number } {
  const length = Math.hypot(offset.x, offset.y);
  const isUsable = Number.isFinite(length) && length > MIN_AIM_LENGTH;
  return isUsable ? { x: offset.x / length, y: offset.y / length } : { x: 0, y: -1 };
}

export function pinAim(character: AimHolder, range: number): void {
  if (pinned) return;
  const direction = unitDirection(aimOffset(character));
  const gameAim = { x: character[AIM_X_FIELD], y: character[AIM_Y_FIELD] };
  pinned = { character, gameAim };
  Object.defineProperty(character, AIM_X_FIELD, {
    configurable: true,
    enumerable: true,
    get: (): unknown => character.x + direction.x * range,
    set: (gameAimX: unknown): void => { gameAim.x = gameAimX; },
  });
  Object.defineProperty(character, AIM_Y_FIELD, {
    configurable: true,
    enumerable: true,
    get: (): unknown => character.y + direction.y * range,
    set: (gameAimY: unknown): void => { gameAim.y = gameAimY; },
  });
}

export function unpinAim(): void {
  if (!pinned) return;
  const { character, gameAim } = pinned;
  pinned = null;
  Reflect.deleteProperty(character, AIM_X_FIELD);
  Reflect.deleteProperty(character, AIM_Y_FIELD);
  character[AIM_X_FIELD] = gameAim.x;
  character[AIM_Y_FIELD] = gameAim.y;
}
