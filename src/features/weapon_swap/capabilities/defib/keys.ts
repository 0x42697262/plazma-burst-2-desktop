import type { KeySpec } from '#console/kernel/state/schema.ts';
import { GROUP, SETTING_TYPE } from '#console/kernel/state/keys.ts';
import { CAPABILITY } from '#shared/features/keys.ts';

const DEFIB = CAPABILITY.weaponSwap.defib;

export const SETTING = Object.freeze({ at: 'autodefib_at', pellet: 'autodefib_pellet' });
export const COMMAND = Object.freeze({ name: 'autodefib', aliases: Object.freeze(['autoheal']) });
export const RUN_OPTION = Object.freeze({ on: 'on', off: 'off', toggle: 'toggle', at: 'at' });
export const PHASE = Object.freeze({ watch: 'watch', heal: 'heal' } as const);
export type Phase = (typeof PHASE)[keyof typeof PHASE];

export const SETTINGS: Readonly<Record<string, KeySpec>> = Object.freeze({
  [SETTING.at]: {
    capability: DEFIB, type: SETTING_TYPE.int, group: GROUP.gun, min: 1, max: 99, default: 40, example: '30',
    desc: 'autodefib switches to the defibrillator when your health falls below this share of your maximum, in percent',
  },
  [SETTING.pellet]: {
    capability: DEFIB, type: SETTING_TYPE.bool, group: GROUP.gun, default: false,
    desc: 'Let autodefib use a slot 6 heal gun that shoots pellets (the Medic Pistol) when you carry no area defibrillator. Off by default: a pellet heals whom it hits, not you',
  },
});
