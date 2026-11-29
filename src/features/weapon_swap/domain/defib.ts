import { AREA_HEAL_KIND, HEAL_SLOT, PELLET_KIND, PERCENT } from '../constants.ts';
import type { ArmedGun } from './plan.ts';

export function healGunOf(guns: readonly ArmedGun[], allowPellet: boolean): ArmedGun | null {
  const area = guns.find((gun) => gun.kind === AREA_HEAL_KIND);
  if (area) return area;
  if (!allowPellet) return null;
  return guns.find((gun) => gun.slot === HEAL_SLOT && gun.kind === PELLET_KIND) ?? null;
}

export const isLow = (hp: number, maxHp: number, atPercent: number): boolean => hp > 0 && maxHp > 0 && (hp / maxHp) * PERCENT < atPercent;
