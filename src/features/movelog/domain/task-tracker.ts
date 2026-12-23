import { CONTINUATION, type TaskEntry } from './task.ts';

export type TrackerDeps = Readonly<{
  write(entry: TaskEntry): void;
  scriptNow(): unknown;
  scriptEntry(script: unknown): TaskEntry;
}>;

const AFTER_INPUT: object = Object.freeze({});

export class TaskTracker {
  readonly #deps: TrackerDeps;
  #depth = 0;
  #needsMarker = false;
  #marked: unknown = null;
  #key: unknown = null;
  #keyWritten = false;
  #pending: TaskEntry | null = null;

  constructor(deps: TrackerDeps) {
    this.#deps = deps;
  }

  get depth(): number {
    return this.#depth;
  }

  #emit(entry: TaskEntry): void {
    this.#pending = null;
    this.#keyWritten = true;
    this.#deps.write(entry);
  }

  #flush(): void {
    if (this.#pending) this.#emit(this.#pending);
  }

  #open(entry: TaskEntry, isLazy: boolean): void {
    if (isLazy) {
      this.#pending = entry;
      this.#keyWritten = false;
      return;
    }
    this.#emit(entry);
  }

  begin(key: unknown, isLazy: boolean, entryOf: () => TaskEntry): void {
    if (this.#depth++ > 0) return;
    this.#needsMarker = false;
    this.#marked = null;
    const isSameDispatch = key !== null && key === this.#key && this.#keyWritten;
    if (isSameDispatch) {
      this.#pending = null;
      return;
    }
    this.#key = key;
    this.#open(entryOf(), isLazy);
  }

  end(): void {
    if (this.#depth === 0) return;
    this.#depth--;
    if (this.#depth > 0) return;
    this.#needsMarker = true;
    this.#pending = null;
  }

  marker(entry: TaskEntry, isLazy: boolean): void {
    if (this.#depth > 0) {
      this.#flush();
      this.#deps.write(entry);
      return;
    }
    this.#needsMarker = false;
    this.#marked = null;
    this.#key = null;
    this.#open(entry, isLazy);
  }

  input(key: unknown): void {
    if (this.#depth > 0) {
      this.#flush();
      return;
    }
    this.#pending = null;
    this.#needsMarker = false;
    this.#marked = AFTER_INPUT;
    this.#key = key;
    this.#keyWritten = true;
  }

  entry(): void {
    if (this.#depth > 0 || this.#pending) {
      this.#flush();
      return;
    }
    const script = this.#deps.scriptNow();
    if (script === this.#marked && !this.#needsMarker) return;
    this.#marked = script;
    this.#needsMarker = false;
    this.#key = null;
    this.#emit(script === null ? CONTINUATION : this.#deps.scriptEntry(script));
  }
}
