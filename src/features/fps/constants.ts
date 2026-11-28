import { FPS_BY_CHOICE } from '#console/kernel/game/constants.ts';

export { FPS_BY_CHOICE };
export const FPS_VALUES: readonly number[] = Object.freeze(Object.values(FPS_BY_CHOICE));
export const choiceOfFps = (fps: number): number => Number(Object.keys(FPS_BY_CHOICE).find((choice) => FPS_BY_CHOICE[Number(choice)] === fps));
