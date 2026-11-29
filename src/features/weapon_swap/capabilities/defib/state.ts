import { NO_GUN } from '../../constants.ts';
import { PHASE, type Phase } from './keys.ts';

export type DefibState = { active: boolean; phase: Phase; gunIndex: number; backSlot: number; lastSlot: number; ticks: number; fired: boolean; heals: number; teamHeals: number; wasDown: boolean;
  single: boolean; wasTriggered: boolean; pending: boolean; shotFor: Set<number>;
};

export const defib: DefibState = { active: false, phase: PHASE.watch, gunIndex: NO_GUN, backSlot: NO_GUN, lastSlot: NO_GUN, ticks: 0, fired: false, heals: 0, teamHeals: 0, wasDown: false,
  single: false, wasTriggered: false, pending: false, shotFor: new Set<number>(),
};
