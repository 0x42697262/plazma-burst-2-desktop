import { AREA_HEAL_KIND, AREA_HEAL_CAP, HEAL_BULLET, NO_KIND, PERCENT } from '../constants.ts';
import { HEAL_BLOCK, HEAL_WHEN, type HealBlock, type HealWhen } from '../keys.ts';
import type { ArmedGun } from './plan.ts';

export type Body = Readonly<{ hp: number; maxHp: number; down: boolean; legsBroken: boolean; armsBroken: boolean }>;
export type HealRules = Readonly<{ when: HealWhen; atPercent: number; broken: boolean }>;

export function healGunOf(guns: readonly ArmedGun[], allowPellet: boolean): ArmedGun | null {
  const area = guns.find((gun) => gun.kind === AREA_HEAL_KIND);
  if (area) return area;
  if (!allowPellet) return null;
  return guns.find((gun) => gun.bullet === HEAL_BULLET) ?? null;
}

export const isHealGun = (gun: ArmedGun): boolean => gun.kind === AREA_HEAL_KIND || gun.bullet === HEAL_BULLET;

export function healBlocker(body: Body, rules: HealRules, gun: ArmedGun | null): HealBlock | null {
  if (body.hp <= 0 || body.maxHp <= 0) return HEAL_BLOCK.noHealth;
  if (body.armsBroken) return HEAL_BLOCK.armsBroken;
  if (body.down && body.legsBroken && !rules.broken) return HEAL_BLOCK.crawlingOff;
  if (!gun) return HEAL_BLOCK.noGun;
  const isAreaHeal = gun.kind === AREA_HEAL_KIND;
  if (isAreaHeal && !body.down) return HEAL_BLOCK.standing;
  if (isAreaHeal && body.hp >= body.maxHp * AREA_HEAL_CAP) return HEAL_BLOCK.aboveHalf;
  const isLow = (body.hp / body.maxHp) * PERCENT < rules.atPercent;
  if (rules.when === HEAL_WHEN.critical && !body.down) return HEAL_BLOCK.notDown;
  if (rules.when === HEAL_WHEN.low && !isLow) return HEAL_BLOCK.notLow;
  if (rules.when === HEAL_WHEN.both && !body.down && !isLow) return HEAL_BLOCK.notLow;
  return gun.ready ? null : HEAL_BLOCK.reloading;
}

export function wantsHeal(body: Body, rules: HealRules, isAreaHeal: boolean): boolean {
  const gun = { kind: isAreaHeal ? AREA_HEAL_KIND : NO_KIND, ready: true } as ArmedGun;
  return healBlocker(body, rules, gun) === null;
}
