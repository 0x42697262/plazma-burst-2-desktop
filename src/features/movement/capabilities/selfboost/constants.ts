export const STEP = Object.freeze({
  swords: 'swords', jumpDown: 'jumpDown', ragdollDown: 'ragdollDown', sliceDown: 'sliceDown', jumpUp: 'jumpUp', ragdollUp: 'ragdollUp', sliceUp: 'sliceUp',
} as const);
export type StepName = typeof STEP[keyof typeof STEP];

export const STEP_ORDER: readonly StepName[] = Object.freeze([
  STEP.swords, STEP.jumpDown, STEP.ragdollDown, STEP.sliceDown, STEP.jumpUp, STEP.ragdollUp, STEP.sliceUp,
]);

export const TIMING: Readonly<Record<StepName, number>> = Object.freeze({
  swords: 0, jumpDown: 0, ragdollDown: 5, sliceDown: 3, jumpUp: 40, ragdollUp: 40, sliceUp: 50,
});

export const SWORDS_KEY = Object.freeze({ keyCode: 48, key: '0', code: 'Digit0' });

export const DEFAULT_HEIGHT = 550;
export const MIN_HEIGHT = 1;
export const MAX_HEIGHT = 5000;

export const STEERING_DELAY_AFTER_CLICK = 3;
export const STEADY_AFTER_FRAMES = 90;
export const STUCK_AFTER_MS = 2000;
export const MIN_AIM_LENGTH = 40;
export const MIN_UP_SPEED = 0.05;
export const FALLBACK_DECELERATION = 0.25;
export const MIN_DECELERATION = 0.05;
export const FALLBACK_STEP = 0.5;
export const DECELERATION_KEPT = 0.6;
export const DECELERATION_LEARNED = 0.4;
export const DEGREES_PER_RADIAN = 180 / Math.PI;
export const MILLISECONDS_PER_SECOND = 1000;
export const TICK_MS_BY_FPS_CHOICE: Readonly<Record<number, number>> = Object.freeze({ 1: 1000 / 20, 2: 1000 / 30 });
export const TICK_MS_DEFAULT = 1000 / 60;
export const DECIMALS = 1;
export const KINEMATIC_FACTOR = 2;
export const FINISH = Object.freeze({ top: 'top', never: 'never' } as const);
export type Finish = typeof FINISH[keyof typeof FINISH];
