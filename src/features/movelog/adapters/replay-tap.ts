import { FIRST_RANDOMS, STREAM_BYTES_MAX } from '../constants.ts';
import { REPLAY_TAP_SYMBOL } from '../keys.ts';
import { StreamWriter } from '../domain/stream.ts';
import type { InputEntry } from '../domain/input.ts';

type Clock = { now: () => number };
type RandomSource = { random: () => number };

export type TapScope = Readonly<{ date: Clock; performance: Clock; math: RandomSource }>;

export type InputNote = Readonly<{ flagsAt: number; epoch: number }>;
export type InputControl = Readonly<{ watchDelivery(document: EventTarget): void; setAppTargetCheck(check: (target: unknown) => boolean): void; isWatching(): boolean }>;

export type ReplayTap = Readonly<{
  seed: number;
  dateReads(): number;
  performanceReads(): number;
  input(entry: InputEntry): InputNote;
  clearInputFlag(note: InputNote, mask: number): void;
  attachInputs(control: InputControl): void;
  inputs(): InputControl | null;
  firstRandoms(): readonly number[];
  randomCalls(): number;
  epoch(): number;
  randomCallsAtEpoch(): number;
  length(): number;
  take(from: number): Uint8Array;
  message(connection: number, text: string): void;
  command(line: string): void;
  setToolCheck(check: () => boolean): void;
}>;

const TAP_KEY = Symbol.for(REPLAY_TAP_SYMBOL);
const never = (): boolean => false;

export function installReplayTap(scope: TapScope, seed: number, limit: number = STREAM_BYTES_MAX): ReplayTap {
  const stream = new StreamWriter();
  const firstRandoms: number[] = [];
  const nativeDateNow = scope.date.now;
  const nativePerformanceNow = scope.performance.now;
  const nativeRandom = scope.math.random;
  let randomCalls = 0;
  let epoch = 0;
  let randomCallsAtEpoch = 0;
  let toolCheck: () => boolean = never;
  let dateReads = 0;
  let performanceReads = 0;
  let inputControl: InputControl | null = null;

  const isTool = (): boolean => {
    try {
      return toolCheck();
    } catch {
      return false;
    }
  };

  const keepWithinLimit = (): void => {
    if (stream.length <= limit) return;
    stream.reset();
    epoch++;
    randomCallsAtEpoch = randomCalls;
    dateReads = 0;
    performanceReads = 0;
  };

  scope.date.now = function now(): number {
    const value = nativeDateNow.call(scope.date);
    if (!isTool()) {
      dateReads++;
      stream.date(value);
      keepWithinLimit();
    }
    return value;
  };

  scope.performance.now = function now(): number {
    const value = nativePerformanceNow.call(scope.performance);
    if (!isTool()) {
      performanceReads++;
      stream.performance(value);
      keepWithinLimit();
    }
    return value;
  };

  scope.math.random = function random(): number {
    const value = nativeRandom.call(scope.math);
    randomCalls++;
    if (firstRandoms.length < FIRST_RANDOMS) firstRandoms.push(value);
    stream.random(isTool());
    return value;
  };

  const tap: ReplayTap = Object.freeze({
    seed,
    dateReads: () => dateReads,
    performanceReads: () => performanceReads,
    input: (entry: InputEntry) => {
      const note = { flagsAt: stream.input(entry), epoch };
      keepWithinLimit();
      return note;
    },
    clearInputFlag: (note: InputNote, mask: number) => {
      if (note.epoch === epoch) stream.clearFlag(note.flagsAt, mask);
    },
    attachInputs: (control: InputControl) => { inputControl = control; },
    inputs: () => inputControl,
    firstRandoms: () => [...firstRandoms],
    randomCalls: () => randomCalls,
    epoch: () => epoch,
    randomCallsAtEpoch: () => randomCallsAtEpoch,
    length: () => stream.length,
    take: (from: number) => stream.take(from),
    message: (connection: number, text: string) => {
      stream.message(connection, text);
      keepWithinLimit();
    },
    command: (line: string) => {
      stream.command(line);
      keepWithinLimit();
    },
    setToolCheck: (check: () => boolean) => { toolCheck = check; },
  });
  Object.defineProperty(scope.math, TAP_KEY, { value: tap });
  return tap;
}

export function replayTapIn(math: object): ReplayTap | null {
  const found: unknown = Reflect.get(math, TAP_KEY);
  return found ? found as ReplayTap : null;
}
