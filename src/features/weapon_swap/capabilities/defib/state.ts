import { NO_GUN } from '../../constants.ts';
import { PHASE, type Phase } from './keys.ts';

export type DefibState = { active: boolean; phase: Phase; gunIndex: number; backSlot: number; lastSlot: number; ticks: number; fired: boolean; heals: number; wasDown: boolean };

export const defib: DefibState = { active: false, phase: PHASE.watch, gunIndex: NO_GUN, backSlot: NO_GUN, lastSlot: NO_GUN, ticks: 0, fired: false, heals: 0, wasDown: false };
