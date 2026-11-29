import { settings } from '#console/kernel/state/store.ts';
import { HEAL_SLOT } from '../../constants.ts';
import { ORDER, type Order } from '../../keys.ts';
import { carriedGuns } from '../../adapters/game-weapons.ts';
import { parseSlots, type ArmedGun } from '../../domain/plan.ts';
import { SETTING } from './keys.ts';
import { MS_PER_TICK } from '../../constants.ts';
import type { HandRules } from '../../domain/hand.ts';

export const slotsSetting = (): number[] => parseSlots(String(settings.effective(SETTING.slots) ?? ''));

export const orderSetting = (): Order => (settings.effective(SETTING.order) === ORDER.damage ? ORDER.damage : ORDER.reload);

export function swappedGuns(slots: readonly number[]): ArmedGun[] {
  const carried = carriedGuns();
  return slots.length ? carried.filter((gun) => slots.includes(gun.slot)) : carried.filter((gun) => gun.slot !== HEAL_SLOT && gun.slot > 0);
}

export const handRules = (): HandRules => ({
  worth: settings.effective(SETTING.handWorth) as number,
  maxTicks: (settings.effective(SETTING.handMax) as number) / MS_PER_TICK,
  share: settings.effective(SETTING.handShare) as number,
});
