export type CycleState = { active: boolean; holdsFire: boolean; slots: number[]; start: number | null; startDone: boolean };

export const cycle: CycleState = { active: false, holdsFire: false, slots: [], start: null, startDone: true };
