import type { KeySpec } from '#console/kernel/state/schema.ts';
import { GROUP, SETTING_TYPE } from '#console/kernel/state/keys.ts';
import { CAPABILITY } from '#shared/features/keys.ts';
import { HEAL_WHEN } from '../../keys.ts';

const DEFIB = CAPABILITY.weaponSwap.defib;

export const SETTING = Object.freeze({ at: 'autodefib_at', pellet: 'autodefib_pellet', when: 'autodefib_when', broken: 'autodefib_broken', once: 'autodefib_once', team: 'autodefib_team' });
export const COMMAND = Object.freeze({ name: 'autodefib', aliases: Object.freeze(['autoheal']) });
export const RUN_OPTION = Object.freeze({ on: 'on', off: 'off', toggle: 'toggle', at: 'at', when: 'when' });
export const PHASE = Object.freeze({ watch: 'watch', heal: 'heal' } as const);
export type Phase = (typeof PHASE)[keyof typeof PHASE];

export const SETTINGS: Readonly<Record<string, KeySpec>> = Object.freeze({
  [SETTING.at]: {
    capability: DEFIB, type: SETTING_TYPE.int, group: GROUP.gun, min: 1, max: 99, default: 40, example: '30',
    desc: 'With autodefib_when low or both: autodefib heals when your health is below this share of your maximum, in percent',
  },
  [SETTING.when]: {
    capability: DEFIB, type: SETTING_TYPE.bool, group: GROUP.gun, extraValues: [HEAL_WHEN.critical, HEAL_WHEN.low, HEAL_WHEN.both], default: HEAL_WHEN.both, example: HEAL_WHEN.critical,
    desc: 'When autodefib heals: "critical" while you are knocked down with health left (the only state the area defibrillator heals you in), "low" below autodefib_at percent, "both" (the default) either one',
  },
  [SETTING.broken]: {
    capability: DEFIB, type: SETTING_TYPE.bool, group: GROUP.gun, default: true,
    desc: 'Heal while you crawl with broken legs. A heal does not mend them, so you stay down and it fires every reload up to half your health; off leaves crawling alone. Broken arms cannot fire, so they never heal',
  },
  [SETTING.once]: {
    capability: DEFIB, type: SETTING_TYPE.bool, group: GROUP.gun, default: true,
    desc: 'Fire the defibrillator once each time you cross into autodefib_when (knocked down, or below autodefib_at), even when it cannot heal you there (standing). On by default',
  },
  [SETTING.team]: {
    capability: DEFIB, type: SETTING_TYPE.bool, group: GROUP.gun, default: true,
    desc: 'Fire the defibrillator once when a teammate in its reach is knocked down or dead (it revives them), once each time. On by default',
  },
  [SETTING.pellet]: {
    capability: DEFIB, type: SETTING_TYPE.bool, group: GROUP.gun, default: false,
    desc: 'Let autodefib use a heal gun that shoots pellets (the Medic Pistol), in any slot, when you carry no area defibrillator. Off by default: a pellet heals whom it hits, not you',
  },
});
