import { settings } from '#console/kernel/state/store.ts';
import { HEAL_SLOT } from '../../constants.ts';
import { ORDER, type Order } from '../../keys.ts';
import { carriedGuns } from '../../adapters/game-weapons.ts';
import { parseSlots, type ArmedGun } from '../../domain/plan.ts';
import { SETTING } from './keys.ts';

export const slotsSetting = (): number[] => parseSlots(String(settings.effective(SETTING.slots) ?? ''));

export const orderSetting = (): Order => (settings.effective(SETTING.order) === ORDER.damage ? ORDER.damage : ORDER.reload);

export function swappedGuns(slots: readonly number[]): ArmedGun[] {
  const carried = carriedGuns();
  return slots.length ? carried.filter((gun) => slots.includes(gun.slot)) : carried.filter((gun) => gun.slot !== HEAL_SLOT && gun.slot > 0);
}
