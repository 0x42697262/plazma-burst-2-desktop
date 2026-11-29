import { FIRST_SLOT, LAST_SLOT } from '#console/kernel/game/constants.ts';
import { STUCK_TICKS, VISIT_LEAD_TICKS } from '../constants.ts';
import { ORDER, SLOT_LIST_SEPARATOR, type Order } from '../keys.ts';
import { PLAN_TEXT } from '../text.ts';
import { handSkip, NO_HAND_LIMITS, type HandRules } from './hand.ts';

export type ArmedGun = Readonly<{
  index: number; slot: number; model: string; bullet: number; ready: boolean; remaining: number; visit: boolean; checks: number; reloadTicks: number; power: number; kind: number;
}>;
export type PlanInput = Readonly<{
  guns: readonly ArmedGun[]; current: number; order: Order; drawTicks: number; hand?: HandRules; sinceSwitch?: number; firedSinceSwitch?: boolean;
}>;

const priorityOf = (gun: ArmedGun, order: Order): number => (order === ORDER.damage ? gun.power : gun.reloadTicks);

export const ordered = (guns: readonly ArmedGun[], order: Order): ArmedGun[] =>
  [...guns].sort((first, second) => priorityOf(second, order) - priorityOf(first, order) || first.slot - second.slot);

const isVisitDue = (gun: ArmedGun): boolean => gun.visit && gun.remaining <= VISIT_LEAD_TICKS;

export function nextSlot({ guns, current, order, drawTicks, hand = NO_HAND_LIMITS, sinceSwitch = 0, firedSinceSwitch = true }: PlanInput): number | null {
  const holding = guns.find((gun) => gun.index === current);
  if (holding && isVisitDue(holding)) return holding.slot;
  const isDrawing = !!holding && !firedSinceSwitch && sinceSwitch <= STUCK_TICKS && (holding.ready || (!holding.visit && holding.remaining <= drawTicks));
  if (holding && isDrawing) return holding.slot;
  const used = ordered(guns, order).filter((gun) => handSkip(gun, guns, hand) === null);
  const byRemaining = (first: ArmedGun, second: ArmedGun): number => first.remaining - second.remaining;
  const visit = used.filter(isVisitDue).sort(byRemaining)[0];
  if (visit) return visit.slot;
  const firing = used.filter((gun) => !gun.visit && !(gun.index === current && gun.ready && sinceSwitch > STUCK_TICKS));
  const soon = firing.find((gun) => (gun.index === current ? gun.ready : gun.ready || gun.remaining <= drawTicks));
  const visitSoon = used.filter((gun) => gun.visit && gun.remaining <= drawTicks + VISIT_LEAD_TICKS).sort(byRemaining)[0];
  if (soon && visitSoon && soon.index !== current) return visitSoon.slot;
  if (soon) return soon.slot;
  const waitOf = (gun: ArmedGun): number => (gun.index === current ? gun.remaining : Math.max(gun.remaining, drawTicks));
  let best: ArmedGun | null = null;
  for (const gun of firing) {
    const isSooner = best === null || waitOf(gun) < waitOf(best) || (waitOf(gun) === waitOf(best) && gun.index === current);
    if (isSooner) best = gun;
  }
  return best?.slot ?? holding?.slot ?? null;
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
