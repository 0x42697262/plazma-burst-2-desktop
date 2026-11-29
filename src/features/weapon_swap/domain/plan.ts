import { FIRST_SLOT, LAST_SLOT } from '#console/kernel/game/constants.ts';
import { ORDER, SLOT_LIST_SEPARATOR, type Order } from '../keys.ts';
import { PLAN_TEXT } from '../text.ts';
import { handSkip, NO_HAND_LIMITS, type HandRules } from './hand.ts';

export type ArmedGun = Readonly<{
  index: number; slot: number; model: string; bullet: number; ready: boolean; remaining: number; held: number; handTicks: number; reloadTicks: number; power: number; kind: number;
}>;
export type PlanInput = Readonly<{ guns: readonly ArmedGun[]; current: number; order: Order; drawTicks: number; hand?: HandRules }>;

const priorityOf = (gun: ArmedGun, order: Order): number => (order === ORDER.damage ? gun.power : gun.reloadTicks);

export const ordered = (guns: readonly ArmedGun[], order: Order): ArmedGun[] =>
  [...guns].sort((first, second) => priorityOf(second, order) - priorityOf(first, order) || first.slot - second.slot);

export function nextSlot({ guns, current, order, drawTicks, hand = NO_HAND_LIMITS }: PlanInput): number | null {
  const holding = guns.find((gun) => gun.index === current);
  const isCharging = !!holding && !holding.ready && holding.held > 0 && holding.remaining <= 0;
  if (isCharging) return holding.slot;
  const list = ordered(guns, order).filter((gun) => gun.index === current || handSkip(gun, guns, hand) === null);
  const waitOf = (gun: ArmedGun): number => {
    if (gun.ready) return gun.index === current ? 0 : drawTicks;
    return gun.index === current ? gun.remaining + gun.held : Math.max(gun.remaining, drawTicks) + gun.held;
  };
  const soon = list.find((gun) => (gun.index === current ? gun.ready : gun.ready || gun.remaining <= drawTicks));
  if (soon) return soon.slot;
  let best: ArmedGun | null = null;
  for (const gun of list) {
    const isSooner = best === null || waitOf(gun) < waitOf(best) || (waitOf(gun) === waitOf(best) && gun.index === current);
    if (isSooner) best = gun;
  }
  return best?.slot ?? null;
}

export function parseSlots(text: string): number[] {
  const slots: number[] = [];
  for (const word of text.split(SLOT_LIST_SEPARATOR).filter(Boolean)) {
    const slot = Number(word);
    if (!Number.isInteger(slot) || slot < FIRST_SLOT || slot > LAST_SLOT) throw new Error(PLAN_TEXT.badSlot(word));
    if (slots.includes(slot)) throw new Error(PLAN_TEXT.slotTwice(slot));
    slots.push(slot);
  }
  return slots;
}
