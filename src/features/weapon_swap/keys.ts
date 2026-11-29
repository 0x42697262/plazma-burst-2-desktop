export const ORDER = Object.freeze({ reload: 'reload', damage: 'damage' } as const);
export type Order = (typeof ORDER)[keyof typeof ORDER];
export const OWNER = Object.freeze({ cycle: 'cycle', defib: 'defib' } as const);
export type Owner = (typeof OWNER)[keyof typeof OWNER];
export const OVERRIDE_NAME = Object.freeze({ cycle: 'gun swap', defib: 'auto defib' });
export const SLOT_LIST_SEPARATOR = /[\s,]+/;
export const POWER_FIELD = 'stat_power';
export const READY_FIELD = 'ready';
export const TOTAL_FRAMES_FIELD = 'totalFrames';
export const ALIVE_FIELD = 'io';
export const MODEL_FIELD = 'model';
export const CURRENT_GUN_FIELD = 'curwea';
export const DIGIT_CODE_PREFIX = 'Digit';
export const SLOT_JOIN = ',';
export const HEAL_WHEN = Object.freeze({ critical: 'critical', low: 'low', both: 'both' } as const);
export type HealWhen = (typeof HEAL_WHEN)[keyof typeof HEAL_WHEN];
export const HELD_CHECK = /\.picken_by\]\[[^\]]+\]\s*!=\s*this\.[^)\s]+\)\s*\{?\s*this\.gotoAndPlay\((\d+)\)/;
export const FRAMES_FIELD = 'frames';
export const HAND_SKIP = Object.freeze({ worth: 'worth', max: 'max', share: 'share' } as const);
export type HandSkipWhy = (typeof HAND_SKIP)[keyof typeof HAND_SKIP];
export const HEAL_BLOCK = Object.freeze({
  noHealth: 'noHealth', armsBroken: 'armsBroken', crawlingOff: 'crawlingOff', noGun: 'noGun', standing: 'standing', aboveHalf: 'aboveHalf',
  notDown: 'notDown', notLow: 'notLow', reloading: 'reloading',
} as const);
export type HealBlock = (typeof HEAL_BLOCK)[keyof typeof HEAL_BLOCK];
export const TEAM_FIELD = 'team';
