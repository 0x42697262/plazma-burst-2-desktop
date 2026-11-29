import { HAND_SKIP, type HandSkipWhy } from '../keys.ts';
import type { ArmedGun } from './plan.ts';

export type HandRules = Readonly<{ worth: number; maxTicks: number; share: number }>;
export type HandSkip = Readonly<{ why: HandSkipWhy; loss: number }>;

export const NO_HAND_LIMITS: HandRules = Object.freeze({ worth: 0, maxTicks: 0, share: 1 });

const perTick = (gun: ArmedGun): number => (gun.reloadTicks > 0 ? gun.power / gun.reloadTicks : 0);

export function handSkip(gun: ArmedGun, guns: readonly ArmedGun[], rules: HandRules): HandSkip | null {
  if (gun.ready || gun.held <= 0) return null;
  if (rules.maxTicks > 0 && gun.held > rules.maxTicks) return { why: HAND_SKIP.max, loss: 0 };
  if (gun.reloadTicks > 0 && gun.handTicks / gun.reloadTicks > rules.share) return { why: HAND_SKIP.share, loss: 0 };
  if (rules.worth <= 0) return null;
  const others = guns.filter((other) => other.index !== gun.index && other.handTicks <= 0);
  const otherDamage = Math.max(0, ...others.map(perTick)) * gun.held;
  return gun.power >= otherDamage * rules.worth ? null : { why: HAND_SKIP.worth, loss: otherDamage - gun.power };
}
