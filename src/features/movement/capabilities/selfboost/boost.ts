import { game } from '#console/kernel/game/bindings.ts';
import { GAME_FIELDS } from '#console/kernel/game/fields.ts';
import type { MovingCharacter } from '#console/kernel/game/types.ts';
import { settings } from '#console/kernel/state/store.ts';
import { aimWatched } from '#console/kernel/overrides/server-checks.ts';
import { print } from '#console/kernel/ui/log.ts';
import { COLOR } from '#console/kernel/core/keys.ts';
import { SETTING } from '../../keys.ts';
import { OUTSIDE_VIEW_AIM_X } from '../../constants.ts';
import {
  DECIMALS, FINISH, STEADY_AFTER_FRAMES, STEERING_DELAY_AFTER_CLICK, STEP, STEP_ORDER, STUCK_AFTER_MS, SWORDS_KEY, TIMING, type StepName,
} from './constants.ts';
import { degreesOffUp, isFixedHeight, nominalStep, startSteering, steer, type Steering } from './steering.ts';
import { aimOffset, pinAim, unpinAim } from './aim.ts';
import { TEXT } from './text.ts';

type PendingStep = { name: StepName; at: number };
type HeldBefore = Readonly<{ up: boolean; ragdoll: boolean; mouse: boolean }>;
type Boost = { frame: number; pending: PendingStep[]; startedAt: number; heldBefore: HeldBefore };
type Track = { baseY: number; peakRise: number; endAt: number; height: number | null };
type HeightRun = { state: Steering; height: number };
type Points = { owner: number[]; count: number; positionY: number[]; velocityX: number[]; velocityY: number[] };

export type BoostStart = Readonly<
  | { kind: 'busy' }
  | { kind: 'started'; isFixedHeight: boolean; degrees: number; range: number; isRangeHeldBack: boolean }
>;

const numberSetting = (key: string): number => settings.effective(key) as number;
const isDead = (character: MovingCharacter): boolean => character[GAME_FIELDS.DEAD] === true;

let boost: Boost | null = null;
let steering: HeightRun | null = null;
let track: Track | null = null;
let framesSeen = 0;
let steadyUntil = -1;

const STEP_EFFECTS: Readonly<Record<StepName, (current: Boost) => void>> = Object.freeze({
  [STEP.swords]: () => { game.tapKey(SWORDS_KEY.keyCode, SWORDS_KEY.key, SWORDS_KEY.code); },
  [STEP.jumpDown]: () => { game.holdKeys({ up: true }); },
  [STEP.ragdollDown]: () => { game.holdKeys({ ragdoll: true }); },
  [STEP.sliceDown]: () => { game.holdKeys({ mouse: true }); },
  [STEP.jumpUp]: (current) => { if (!current.heldBefore.up) game.holdKeys({ up: false }); },
  [STEP.ragdollUp]: (current) => { if (!current.heldBefore.ragdoll) game.holdKeys({ ragdoll: false }); },
  [STEP.sliceUp]: (current) => { if (!current.heldBefore.mouse) game.holdKeys({ mouse: false }); },
});

const RELEASE_STEPS: readonly StepName[] = Object.freeze([STEP.jumpUp, STEP.ragdollUp, STEP.sliceUp]);

export const isBoosting = (): boolean => boost !== null || steering !== null;
const isSteady = (): boolean => boost !== null || framesSeen < steadyUntil;

export function boostRange(): number {
  const range = numberSetting(SETTING.selfboostRange);
  return aimWatched() ? Math.min(range, OUTSIDE_VIEW_AIM_X) : range;
}

function holdNominalStep(): void {
  const step = nominalStep(game.fpsChoice(), game.frameBase());
  if (step !== null) game.holdStep(step);
}

function pointsOfMine(): Points {
  return { owner: game.ptOwner(), count: game.ptCount(), positionY: game.ptY(), velocityX: game.ptVelX(), velocityY: game.ptVelY() };
}

function forEachOwnPoint(action: (index: number, points: Points) => void): void {
  const points = pointsOfMine();
  const me = game.me();
  for (let index = 0; index < points.count; index++) if (points.owner[index] === me) action(index, points);
}

function bodyY(character: MovingCharacter): number {
  const reference = character[GAME_FIELDS.REF_PT];
  const positions = game.ptY();
  return typeof reference === 'number' && positions ? (positions[reference] ?? character.y) : character.y;
}

function calmOwnPoints(): void {
  forEachOwnPoint((index, points) => {
    if (points.velocityY) points.velocityY[index] = 0;
    if (points.velocityX) points.velocityX[index] = 0;
  });
}

function scaleOwnRise(scale: number): void {
  forEachOwnPoint((index, points) => { points.velocityY[index] = (points.velocityY[index] ?? 0) * scale; });
}

function stopSteering(): void {
  steering = null;
  unpinAim();
}

function trackStart(character: MovingCharacter, height: number | null): void {
  track = { baseY: bodyY(character), peakRise: 0, endAt: Infinity, height };
}

function trackFrame(character: MovingCharacter): void {
  if (!track) return;
  track.peakRise = Math.max(track.peakRise, track.baseY - bodyY(character));
  if (!boost && !steering && track.endAt === Infinity) track.endAt = framesSeen + STEADY_AFTER_FRAMES;
  if (framesSeen < track.endAt) return;
  const { peakRise, height } = track;
  track = null;
  print(height === null ? TEXT.peakNormal(peakRise.toFixed(DECIMALS)) : TEXT.peak(peakRise.toFixed(DECIMALS), height), COLOR.hint);
}

function steerFrame(character: MovingCharacter): void {
  if (!steering) return;
  if (isDead(character)) { stopSteering(); return; }
  const reference = character[GAME_FIELDS.REF_PT];
  const { positionY, velocityY } = pointsOfMine();
  if (typeof reference !== 'number' || !positionY || !velocityY) { stopSteering(); return; }
  const { state, height } = steering;
  const outcome = steer(
    state,
    { height, maxCorrection: numberSetting(SETTING.selfboostMaxCorrection), giveUpFrames: numberSetting(SETTING.selfboostGiveUpFrames) },
    { frame: framesSeen, up: -(velocityY[reference] ?? 0), rise: state.baseY - (positionY[reference] ?? state.baseY), step: Number(game.stepDt()) || 0 },
  );
  steering = { state: outcome.steering, height };
  if (outcome.scale !== null) scaleOwnRise(outcome.scale);
  if (outcome.finished === FINISH.top || outcome.finished === FINISH.never) stopSteering();
}

function runStep(current: Boost, name: StepName): void {
  try { STEP_EFFECTS[name](current); } catch (error) { print(TEXT.stepFailed(name, error instanceof Error ? error.message : String(error)), COLOR.warn); }
}

function releaseKeys(current: Boost): void {
  for (const name of RELEASE_STEPS) runStep(current, name);
}

export function stopBoost(): void {
  if (boost) releaseKeys(boost);
  boost = null;
  stopSteering();
  track = null;
  steadyUntil = framesSeen + STEADY_AFTER_FRAMES;
}

function runDueSteps(character: MovingCharacter): void {
  const current = boost;
  if (!current) return;
  if (isDead(character)) { stopBoost(); return; }
  while (current.pending.length && (current.pending[0] as PendingStep).at <= current.frame) {
    const due = current.pending.shift() as PendingStep;
    runStep(current, due.name);
  }
  if (current.pending.length) return;
  boost = null;
  steadyUntil = framesSeen + STEADY_AFTER_FRAMES;
  if (!steering) unpinAim();
}

export function boostFrame(character: MovingCharacter): void {
  framesSeen += 1;
  if (isSteady()) holdNominalStep();
  steerFrame(character);
  trackFrame(character);
  if (!boost) return;
  boost.frame += 1;
  runDueSteps(character);
}

export function startBoost(character: MovingCharacter, height: number): BoostStart {
  if (boost && performance.now() - boost.startedAt > STUCK_AFTER_MS) stopBoost();
  if (boost || steering) return { kind: 'busy' };
  const offset = aimOffset(character);
  const snapUpDegrees = numberSetting(SETTING.selfboostSnapUpDegrees);
  const fixed = isFixedHeight(offset.x, offset.y, snapUpDegrees);
  const range = boostRange();
  const heldBefore: HeldBefore = { up: game.keyUp() === true, ragdoll: game.isRagdollHeld(), mouse: game.isMouseHeld() };
  boost = {
    frame: 0,
    startedAt: performance.now(),
    heldBefore,
    pending: STEP_ORDER.map((name) => ({ name, at: Math.max(0, Math.round(TIMING[name])) })).sort((first, second) => first.at - second.at),
  };
  trackStart(character, fixed ? height : null);
  if (fixed) {
    pinAim(character, range);
    if (settings.effective(SETTING.selfboostCalmStart) === true) calmOwnPoints();
    const step = Number(game.stepDt()) || 0;
    steering = { height, state: startSteering(framesSeen + TIMING.sliceDown + STEERING_DELAY_AFTER_CLICK, bodyY(character), Number(game.getGravity()), step) };
  }
  if (isSteady()) holdNominalStep();
  runDueSteps(character);
  return { kind: 'started', isFixedHeight: fixed, degrees: degreesOffUp(offset.x, offset.y), range, isRangeHeldBack: range < numberSetting(SETTING.selfboostRange) };
}
