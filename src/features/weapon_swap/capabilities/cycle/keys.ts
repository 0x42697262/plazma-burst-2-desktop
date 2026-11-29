import type { KeySpec } from '#console/kernel/state/schema.ts';
import { GROUP, SETTING_TYPE } from '#console/kernel/state/keys.ts';
import { CAPABILITY } from '#shared/features/keys.ts';
import { ORDER } from '../../keys.ts';

const CYCLE = CAPABILITY.weaponSwap.cycle;

export const SETTING = Object.freeze({ slots: 'gunswap_slots', order: 'gunswap_order', handWorth: 'gunswap_hand_worth', handMax: 'gunswap_hand_max', handShare: 'gunswap_hand_share' });
export const COMMAND = Object.freeze({ name: 'gunswap', aliases: Object.freeze(['swapfire']), plan: 'plan' });
export const RUN_OPTION = Object.freeze({ on: 'on', off: 'off', toggle: 'toggle', fire: 'fire', start: 'start' });

export const SETTINGS: Readonly<Record<string, KeySpec>> = Object.freeze({
  [SETTING.slots]: {
    capability: CYCLE, type: SETTING_TYPE.text, group: GROUP.gun, default: '', example: '2,9,3',
    desc: 'The slots gunswap switches between, as digits: empty (the default) is every gun you carry except the heal guns (the defibrillator and the Medic Pistol), in whichever slot they are',
  },
  [SETTING.order]: {
    capability: CYCLE, type: SETTING_TYPE.bool, group: GROUP.gun, extraValues: [ORDER.reload, ORDER.damage], default: ORDER.reload, example: ORDER.damage,
    desc: 'Which ready gun gunswap fires first: "reload" (the default) the one with the longest reload, "damage" the one with the most power per shot',
  },
  [SETTING.handWorth]: {
    capability: CYCLE, type: SETTING_TYPE.number, group: GROUP.gun, min: 0, max: 10, default: 1, example: '1.5',
    desc: 'For a gun with checkpoints (it must be held for a moment at each): gunswap uses it only when its shot is worth this many times what your other guns would fire during those holds. 1 (the default) is break-even, 1.5 needs 50% more, 0 always',
  },
  [SETTING.handMax]: {
    capability: CYCLE, type: SETTING_TYPE.int, group: GROUP.gun, min: 0, max: 10000, default: 0, example: '800',
    desc: 'For a gun with checkpoints: skip it when its holds add up to more than this a reload, in milliseconds. 0 (the default) is no limit',
  },
  [SETTING.handShare]: {
    capability: CYCLE, type: SETTING_TYPE.number, group: GROUP.gun, min: 0.05, max: 1, default: 1, example: '0.5',
    desc: 'For a gun with checkpoints: skip it when its holds are more than this share of its whole reload. 1 (the default) is no limit',
  },
});
