import { NO_GUN } from '../../constants.ts';
import { PHASE, type Phase } from './keys.ts';

export type DefibState = { active: boolean; phase: Phase; gunIndex: number; backSlot: number; ticks: number; heals: number };

export const defib: DefibState = { active: false, phase: PHASE.watch, gunIndex: NO_GUN, backSlot: NO_GUN, ticks: 0, heals: 0 };
