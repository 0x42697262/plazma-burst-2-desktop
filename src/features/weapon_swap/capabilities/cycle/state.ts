import { NO_GUN } from '../../constants.ts';

export type CycleState = { active: boolean; holdsFire: boolean; slots: number[]; start: number | null; startDone: boolean; lastGun: number; sinceSwitch: number; fired: boolean; wasReady: boolean };

export const cycle: CycleState = { active: false, holdsFire: false, slots: [], start: null, startDone: true, lastGun: NO_GUN, sinceSwitch: 0, fired: false, wasReady: false };
