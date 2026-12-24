import { FIRST_RANDOMS, STREAM_BYTES_MAX } from '../constants.ts';
import { REPLAY_TAP_SYMBOL } from '../keys.ts';
import { StreamWriter } from '../domain/stream.ts';
import type { InputEntry } from '../domain/input.ts';
import { TaskTracker } from '../domain/task-tracker.ts';
import { CONTINUATION, type TaskEntry } from '../domain/task.ts';
import type { PageState, StoredData } from '../domain/format.ts';

type Clock = { now: () => number };
type RandomSource = { random: () => number };

export type TapScope = Readonly<{ date: Clock; performance: Clock; math: RandomSource }>;

export type InputNote = Readonly<{ flagsAt: number; epoch: number }>;
export type InputControl = Readonly<{ watchDelivery(document: EventTarget): void; setAppTargetCheck(check: (target: unknown) => boolean): void; isWatching(): boolean }>;

export type PageSnapshot = Omit<PageState, 'observed'>;
export type ScriptSource = Readonly<{ now(): unknown; entryOf(script: unknown): TaskEntry }>;

export type ReplayTap = Readonly<{
  seed: number;
  taskBegin(key: unknown, isLazy: boolean, entryOf: () => TaskEntry): void;
  taskEnd(): void;
  taskMarker(entry: TaskEntry, isLazy: boolean): void;
  taskDepth(): number;
  setScriptSource(source: ScriptSource): void;
  arrival(): number;
  setPageState(state: PageSnapshot): void;
  setStoredData(found: Partial<StoredData>): void;
  observe(bits: number): void;
  pageState(): PageState | null;
  dateReads(): number;
  performanceReads(): number;
  input(entry: InputEntry, key?: unknown): InputNote;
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
const NO_SCRIPTS: ScriptSource = Object.freeze({ now: () => null, entryOf: () => CONTINUATION });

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
  let scripts: ScriptSource = NO_SCRIPTS;
  let page: PageSnapshot | null = null;
  let storedData: Partial<StoredData> = {};
  let observed = 0;
  const tracker = new TaskTracker({
    write: (entry) => { stream.task(entry); },
    scriptNow: () => {
      try {
        return scripts.now();
      } catch {
        return null;
      }
    },
    scriptEntry: (script) => scripts.entryOf(script),
  });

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
      tracker.entry();
      stream.date(value);
      keepWithinLimit();
    }
    return value;
  };

  scope.performance.now = function now(): number {
    const value = nativePerformanceNow.call(scope.performance);
    if (!isTool()) {
      performanceReads++;
      tracker.entry();
      stream.performance(value);
      keepWithinLimit();
    }
    return value;
  };

  scope.math.random = function random(): number {
    const value = nativeRandom.call(scope.math);
    randomCalls++;
    if (firstRandoms.length < FIRST_RANDOMS) firstRandoms.push(value);
    tracker.entry();
    stream.random(isTool());
    return value;
  };

  const tap: ReplayTap = Object.freeze({
    seed,
    taskBegin: (key: unknown, isLazy: boolean, entryOf: () => TaskEntry) => { tracker.begin(key, isLazy, entryOf); },
    taskEnd: () => {
      tracker.end();
      keepWithinLimit();
    },
    taskMarker: (entry: TaskEntry, isLazy: boolean) => {
      tracker.marker(entry, isLazy);
      keepWithinLimit();
    },
    taskDepth: () => tracker.depth,
    setScriptSource: (source: ScriptSource) => { scripts = source; },
    arrival: () => nativePerformanceNow.call(scope.performance),
    setPageState: (state: PageSnapshot) => { page = state; },
    setStoredData: (found: Partial<StoredData>) => { storedData = { ...storedData, ...found }; },
    observe: (bits: number) => { observed |= bits; },
    pageState: () => (page ? { ...page, observed, session: page.session && { ...page.session, ...storedData } } : null),
    dateReads: () => dateReads,
    performanceReads: () => performanceReads,
    input: (entry: InputEntry, key: unknown = null) => {
      tracker.input(key);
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
      tracker.entry();
      stream.message(connection, text);
      keepWithinLimit();
    },
    command: (line: string) => {
      tracker.entry();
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
