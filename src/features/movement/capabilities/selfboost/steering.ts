import {
  DECELERATION_KEPT, DECELERATION_LEARNED, DEGREES_PER_RADIAN, FALLBACK_DECELERATION, FALLBACK_STEP, FINISH, KINEMATIC_FACTOR, MILLISECONDS_PER_SECOND, MIN_AIM_LENGTH,
  MIN_DECELERATION, MIN_UP_SPEED, TICK_MS_BY_FPS_CHOICE, TICK_MS_DEFAULT, type Finish,
} from './constants.ts';

export type Steering = Readonly<{
  startAt: number;
  baseY: number;
  deceleration: number;
  lastSet: number | null;
  launched: boolean;
}>;

export type SteeringSettings = Readonly<{ height: number; maxCorrection: number; giveUpFrames: number }>;
export type SteeringInput = Readonly<{ frame: number; up: number; rise: number; step: number }>;
export type SteeringOutcome = Readonly<{ steering: Steering; scale: number | null; finished: Finish | null }>;

export function degreesOffUp(offsetX: number, offsetY: number): number {
  return Math.atan2(Math.abs(offsetX), -offsetY) * DEGREES_PER_RADIAN;
}

export function isFixedHeight(offsetX: number, offsetY: number, snapUpDegrees: number): boolean {
  const isCursorOnYou = !(Math.hypot(offsetX, offsetY) > MIN_AIM_LENGTH);
  return isCursorOnYou || degreesOffUp(offsetX, offsetY) <= snapUpDegrees;
}

export function nominalStep(fpsChoice: unknown, frameBase: unknown): number | null {
  const tickMs = TICK_MS_BY_FPS_CHOICE[Number(fpsChoice)] ?? TICK_MS_DEFAULT;
  const base = Number(frameBase);
  return Number.isFinite(base) && base > 0 ? (tickMs * base) / MILLISECONDS_PER_SECOND : null;
}

export function startSteering(startAt: number, baseY: number, gravity: number, step: number): Steering {
  const stepOrFallback = step || FALLBACK_STEP;
  const deceleration = Math.max(MIN_DECELERATION, gravity * stepOrFallback || FALLBACK_DECELERATION);
  return { startAt, baseY, deceleration, lastSet: null, launched: false };
}

export function speedForRemaining(deceleration: number, remaining: number, step: number): number {
  return remaining <= 0 ? 0 : Math.sqrt((KINEMATIC_FACTOR * deceleration * remaining) / step);
}

export function steer(steering: Steering, settings: SteeringSettings, input: SteeringInput): SteeringOutcome {
  if (input.frame < steering.startAt) return { steering, scale: null, finished: null };
  const observed = steering.lastSet === null ? Number.NaN : steering.lastSet - input.up;
  const deceleration = Number.isFinite(observed) && observed > 0 ? steering.deceleration * DECELERATION_KEPT + observed * DECELERATION_LEARNED : steering.deceleration;
  const settled: Steering = { ...steering, deceleration, lastSet: null };
  if (input.up <= MIN_UP_SPEED) {
    if (settled.launched) return { steering: settled, scale: null, finished: FINISH.top };
    const hasWaitedTooLong = input.frame - settled.startAt > settings.giveUpFrames;
    return { steering: settled, scale: null, finished: hasWaitedTooLong ? FINISH.never : null };
  }
  const wanted = speedForRemaining(deceleration, settings.height - input.rise, input.step);
  const scale = Math.max(0, Math.min(settings.maxCorrection, wanted / input.up));
  return { steering: { ...settled, launched: true, lastSet: input.up * scale }, scale, finished: null };
}
