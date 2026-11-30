import type { KeySpec } from '#console/kernel/state/schema.ts';
import { GROUP, SETTING_TYPE } from '#console/kernel/state/keys.ts';
import { CAPABILITY } from '#shared/features/keys.ts';

const SELFBOOST = CAPABILITY.movement.selfboost;

export const SETTINGS: Readonly<Record<string, KeySpec>> = Object.freeze({
  selfboost_snap_up_degrees: {
    capability: SELFBOOST, type: SETTING_TYPE.number, group: GROUP.player, min: 0, max: 180, default: 18, example: '25',
    desc: 'How many degrees from straight up your cursor may be for "selfboost" to pin the boost to its height; farther off it is the normal selfboost',
  },
  selfboost_range: {
    capability: SELFBOOST, type: SETTING_TYPE.number, group: GROUP.player, min: 50, max: 3000, default: 400, example: '600',
    desc: 'How far from you "selfboost" holds the aim, in game units (above 1000 is held back in approved matches)',
  },
  selfboost_max_correction: {
    capability: SELFBOOST, type: SETTING_TYPE.number, group: GROUP.player, min: 1, max: 20, default: 5, example: '3',
    desc: 'The most "selfboost" multiplies your upward speed in one frame (stops wild jumps)',
  },
  selfboost_calm_start: {
    capability: SELFBOOST, type: SETTING_TYPE.bool, group: GROUP.player, default: true,
    desc: 'Zero your speed when "selfboost" starts, so every boost starts the same',
  },
  selfboost_give_up_frames: {
    capability: SELFBOOST, type: SETTING_TYPE.int, group: GROUP.player, min: 1, max: 1000, default: 150, example: '200',
    desc: 'Frames "selfboost" waits for you to leave the ground before it stops steering',
  },
});
