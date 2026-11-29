import type { KeySpec } from '#console/kernel/state/schema.ts';
import { GROUP, SETTING_TYPE } from '#console/kernel/state/keys.ts';
import { CAPABILITY } from '#shared/features/keys.ts';
import { ORDER } from '../../keys.ts';

const CYCLE = CAPABILITY.weaponSwap.cycle;

export const SETTING = Object.freeze({ slots: 'gunswap_slots', order: 'gunswap_order' });
export const COMMAND = Object.freeze({ name: 'gunswap', aliases: Object.freeze(['swapfire']), plan: 'plan' });
export const RUN_OPTION = Object.freeze({ on: 'on', off: 'off', toggle: 'toggle', fire: 'fire', start: 'start' });

export const SETTINGS: Readonly<Record<string, KeySpec>> = Object.freeze({
  [SETTING.slots]: {
    capability: CYCLE, type: SETTING_TYPE.text, group: GROUP.gun, default: '', example: '2,9,3',
    desc: 'The slots gunswap switches between, as digits: empty (the default) is every gun you carry except slot 6, the defibrillator slot',
  },
  [SETTING.order]: {
    capability: CYCLE, type: SETTING_TYPE.bool, group: GROUP.gun, extraValues: [ORDER.reload, ORDER.damage], default: ORDER.reload, example: ORDER.damage,
    desc: 'Which ready gun gunswap fires first: "reload" (the default) the one with the longest reload, "damage" the one with the most power per shot',
  },
});
