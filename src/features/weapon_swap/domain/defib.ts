import { AREA_HEAL_KIND, AREA_HEAL_CAP, HEAL_BULLET, PERCENT } from '../constants.ts';
import { HEAL_WHEN, type HealWhen } from '../keys.ts';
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

export function wantsHeal(body: Body, rules: HealRules, isAreaHeal: boolean): boolean {
  if (body.hp <= 0 || body.maxHp <= 0 || body.armsBroken) return false;
  if (body.down && body.legsBroken && !rules.broken) return false;
  const canHelp = !isAreaHeal || (body.down && body.hp < body.maxHp * AREA_HEAL_CAP);
  const isCritical = body.down && canHelp;
  const isLow = (body.hp / body.maxHp) * PERCENT < rules.atPercent && canHelp;
  if (rules.when === HEAL_WHEN.critical) return isCritical;
  if (rules.when === HEAL_WHEN.low) return isLow;
  return isCritical || isLow;
}
