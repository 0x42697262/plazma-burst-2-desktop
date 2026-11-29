import { game } from '#console/kernel/game/bindings.ts';
import { GAME_FIELDS } from '#console/kernel/game/fields.ts';
import { PICKED_BY } from '#console/kernel/game/keys.ts';
import { DIGIT_KEY_CODE_ZERO, FIRST_RELOAD_FRAME, NO_GUN } from '../constants.ts';
import { ALIVE_FIELD, TEAM_FIELD, CURRENT_GUN_FIELD, DIGIT_CODE_PREFIX, FRAMES_FIELD, MODEL_FIELD, POWER_FIELD, READY_FIELD, TOTAL_FRAMES_FIELD } from '../keys.ts';
import { chargesOf, nextCharge, type Charge } from '../domain/charge.ts';
import type { ArmedGun } from '../domain/plan.ts';
import type { Body } from '../domain/defib.ts';
import type { Mate, Me } from '../domain/team.ts';

type Bag = Record<string, unknown>;
type WeaponBindings = Readonly<{
  guns(): unknown[]; me(): number; gunScripts(): Record<string, unknown>; chars(): unknown[] | null; gunName(model: unknown): string; isMouseHeld(): boolean;
  holdKeys(held: Partial<Record<'mouse', boolean>>): void; tapKey(keyCode: number, key: string, code: string): void;
}>;

const bind = game as unknown as WeaponBindings;
const numberOf = (value: unknown, fallback = 0): number => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);
const bagOf = (value: unknown): Bag | null => (value && typeof value === 'object' ? value as Bag : null);

export const me = (): Bag | null => bagOf(bind.chars()?.[bind.me()]);

const charges = new Map<string, Charge[]>();

function chargesOfModel(model: string): Charge[] {
  if (!charges.has(model)) {
    try {
      charges.set(model, chargesOf(bagOf(bind.gunScripts()[model])?.[FRAMES_FIELD]));
    } catch {
      charges.set(model, []);
    }
  }
  return charges.get(model) ?? [];
}

export function armedOf(gun: Bag, index: number): ArmedGun {
  const rate = numberOf(gun[GAME_FIELDS.G_RATE], 1) || 1;
  const total = numberOf(gun[TOTAL_FRAMES_FIELD], FIRST_RELOAD_FRAME);
  const ready = gun[READY_FIELD] === true;
  const model = typeof gun[MODEL_FIELD] === 'string' ? gun[MODEL_FIELD] : '';
  const progress = numberOf(gun[GAME_FIELDS.G_RELOAD], FIRST_RELOAD_FRAME);
  const checks = chargesOfModel(model).filter((charge) => charge.check < total);
  const next = ready ? null : nextCharge(checks, progress);
  return {
    index, slot: numberOf(gun[GAME_FIELDS.G_SLOT], NO_GUN), model, bullet: numberOf(gun[GAME_FIELDS.G_BULLET], NO_GUN), ready,
    remaining: ready ? 0 : Math.max(0, ((next ? next.check : total) - progress) / rate),
    visit: next !== null,
    checks: checks.length,
    reloadTicks: Math.max(0, (total - FIRST_RELOAD_FRAME) / rate),
    power: numberOf(gun[POWER_FIELD], 1) * Math.max(1, numberOf(gun[GAME_FIELDS.G_PELLETS], 1)),
    kind: numberOf(gun[GAME_FIELDS.G_KIND], NO_GUN),
  };
}

export function carriedGuns(): ArmedGun[] {
  const mine = bind.me();
  const carried: ArmedGun[] = [];
  bind.guns().forEach((entry, index) => {
    const gun = bagOf(entry);
    if (!gun || gun[ALIVE_FIELD] === false || gun[PICKED_BY] !== mine || gun[GAME_FIELDS.G_FIXED] === true) return;
    carried.push(armedOf(gun, index));
  });
  return carried;
}

export const currentGun = (): number => numberOf(me()?.[CURRENT_GUN_FIELD], NO_GUN);
export function bodyOf(): Body {
  const mine = me();
  return {
    hp: numberOf(mine?.[GAME_FIELDS.HP]), maxHp: numberOf(mine?.[GAME_FIELDS.MAX_HP]), down: mine?.[GAME_FIELDS.DYING] === true,
    legsBroken: mine?.[GAME_FIELDS.LEGS_BROKEN] === true, armsBroken: mine?.[GAME_FIELDS.ARMS_BROKEN] === true,
  };
}
export const gunName = (model: string): string => {
  try {
    return bind.gunName(model) || model;
  } catch {
    return model;
  }
};

export function meAndMates(): { me: Me; mates: Mate[] } | null {
  const mine = bind.me();
  const all = bind.chars() ?? [];
  const meBag = bagOf(all[mine]);
  if (!meBag) return null;
  const mates: Mate[] = [];
  all.forEach((entry, index) => {
    const mate = bagOf(entry);
    if (!mate || mate[ALIVE_FIELD] === false) return;
    mates.push({
      index, team: numberOf(mate[TEAM_FIELD], NO_GUN), x: numberOf(mate.x), y: numberOf(mate.y), hp: numberOf(mate[GAME_FIELDS.HP]),
      down: mate[GAME_FIELDS.DYING] === true, dead: mate[GAME_FIELDS.DEAD] === true,
      headless: mate[GAME_FIELDS.HEAD_OFF] === true || mate[GAME_FIELDS.FACE_GONE] === true,
    });
  });
  return { me: { index: mine, team: numberOf(meBag[TEAM_FIELD], NO_GUN), x: numberOf(meBag.x), y: numberOf(meBag.y) }, mates };
}

export const switchToSlot = (slot: number): void => { bind.tapKey(DIGIT_KEY_CODE_ZERO + slot, String(slot), DIGIT_CODE_PREFIX + String(slot)); };
export const isFireHeld = (): boolean => bind.isMouseHeld();
export const holdFire = (held: boolean): void => { bind.holdKeys({ mouse: held }); };
