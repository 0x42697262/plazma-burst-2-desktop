import { FIRST_SLOT, LAST_SLOT } from '#console/kernel/game/constants.ts';
import { ORDER, SLOT_LIST_SEPARATOR, type Order } from '../keys.ts';
import { PLAN_TEXT } from '../text.ts';

export type ArmedGun = Readonly<{ index: number; slot: number; model: string; ready: boolean; remaining: number; reloadTicks: number; power: number; kind: number }>;
export type PlanInput = Readonly<{ guns: readonly ArmedGun[]; current: number; order: Order; drawTicks: number }>;

const priorityOf = (gun: ArmedGun, order: Order): number => (order === ORDER.damage ? gun.power : gun.reloadTicks);

export const ordered = (guns: readonly ArmedGun[], order: Order): ArmedGun[] =>
  [...guns].sort((first, second) => priorityOf(second, order) - priorityOf(first, order) || first.slot - second.slot);

export function nextSlot({ guns, current, order, drawTicks }: PlanInput): number | null {
  const list = ordered(guns, order);
  const waitOf = (gun: ArmedGun): number => (gun.index === current ? (gun.ready ? 0 : gun.remaining) : Math.max(gun.ready ? 0 : gun.remaining, drawTicks));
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
