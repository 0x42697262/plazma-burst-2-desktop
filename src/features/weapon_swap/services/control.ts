import { NO_GUN } from '../constants.ts';
import { OWNER, type Owner } from '../keys.ts';
import { carriedGuns, currentGun, holdFire, isFireHeld, switchToSlot } from '../adapters/game-weapons.ts';

let owner: Owner | null = null;
let firingFor: Owner | null = null;
let fireBefore = false;

export const ownedByOther = (by: Owner): boolean => owner !== null && owner !== by;

export function claim(by: Owner): boolean {
  if (ownedByOther(by) && by !== OWNER.defib) return false;
  owner = by;
  return true;
}

export function release(by: Owner): void {
  letFireGo(by);
  if (owner === by) owner = null;
}

export function holdFireFor(by: Owner): void {
  if (firingFor === null) fireBefore = isFireHeld();
  firingFor = by;
  holdFire(true);
}

export function letFireGo(by: Owner): void {
  if (firingFor !== by) return;
  firingFor = null;
  holdFire(fireBefore);
  fireBefore = false;
}

export const isFiringFor = (by: Owner): boolean => firingFor === by;

export function currentSlot(): number {
  const current = currentGun();
  if (current === NO_GUN) return NO_GUN;
  return carriedGuns().find((gun) => gun.index === current)?.slot ?? NO_GUN;
}

export function switchTo(slot: number): void {
  if (currentSlot() !== slot) switchToSlot(slot);
}
