import {
  CONTROL_SCALE, CROUCHING_FROM, CROUCH_SCALE, FIELD_BIT, HP_PERCENT, I32_MAX, I32_MIN, KEY_BIT, NO_VEHICLE, POSITION_SCALE, PRESENT_BIT, STATE_BIT, VELOCITY_SCALE,
} from '../constants.ts';
import { clamp, clampI16, clampU8 } from './bytes.ts';
import { bitOf, maskOf, type Sample } from './format.ts';

export type CharacterReading = Readonly<{
  slot: number;
  isLocal: boolean;
  login: string;
  nickname: string;
  team: number;
  x: number; y: number; vx: number; vy: number; aimX: number; aimY: number;
  moveX: number; moveY: number; firing: boolean; limp: boolean;
  dead: boolean; dying: boolean; onGround: boolean; crouch: number; vehicle: number;
  hp: number; maxHp: number; gunModel: string | null; stability: number;
}>;

export type ReadableFields = Readonly<{ moveIntent: boolean; firing: boolean; limp: boolean; stability: boolean }>;

const flag = (isOn: boolean, bit: number): number => (isOn ? bitOf(bit) : 0);

export const isDeadReading = (reading: CharacterReading): boolean => reading.dead || !(reading.hp > 0);

export function keysOf(reading: CharacterReading): number {
  return flag(reading.moveX < 0, KEY_BIT.left) | flag(reading.moveX > 0, KEY_BIT.right) | flag(reading.moveY < 0, KEY_BIT.up)
    | flag(reading.moveY > 0, KEY_BIT.down) | flag(reading.firing, KEY_BIT.fire) | flag(reading.limp, KEY_BIT.limp);
}

export function stateOf(reading: CharacterReading): number {
  return flag(isDeadReading(reading), STATE_BIT.dead) | flag(reading.dying, STATE_BIT.down) | flag(reading.onGround, STATE_BIT.onGround)
    | flag(reading.crouch > CROUCHING_FROM, STATE_BIT.crouching) | flag(reading.vehicle !== NO_VEHICLE, STATE_BIT.vehicle);
}

const position = (value: number): number => clamp(value * POSITION_SCALE, I32_MIN, I32_MAX);

export const sampleOf = (reading: CharacterReading, gun: number): Sample => ({
  x: position(reading.x),
  y: position(reading.y),
  vx: clampI16(reading.vx * VELOCITY_SCALE),
  vy: clampI16(reading.vy * VELOCITY_SCALE),
  aimX: clampI16(reading.aimX - reading.x),
  aimY: clampI16(reading.aimY - reading.y),
  keys: keysOf(reading),
  state: stateOf(reading),
  hp: reading.maxHp > 0 ? clampU8((reading.hp / reading.maxHp) * HP_PERCENT) : 0,
  gun,
  control: clampI16(reading.stability * CONTROL_SCALE),
  crouch: clampU8(reading.crouch * CROUCH_SCALE),
});

export function presentFieldsOf(readable: ReadableFields): number {
  const always = [FIELD_BIT.position, FIELD_BIT.delta, FIELD_BIT.velocity, FIELD_BIT.aim, FIELD_BIT.state, FIELD_BIT.hp, FIELD_BIT.gun, FIELD_BIT.crouch, PRESENT_BIT.onGround];
  return maskOf(always) | flag(readable.moveIntent, FIELD_BIT.keys) | flag(readable.stability, FIELD_BIT.control)
    | flag(readable.moveIntent && readable.firing, PRESENT_BIT.fireKey) | flag(readable.moveIntent && readable.limp, PRESENT_BIT.limpKey);
}
