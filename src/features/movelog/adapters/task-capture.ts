import { APP_STACK_FRAMES, EVENT_TARGET_KIND, OBSERVED_BIT, RESOURCE, STREAM_TAG, TASK_FLAG_BIT } from '../constants.ts';
import {
  ARRAY_BUFFER_METHOD, AUDIO_CONTEXT_CLASSES, BODY_METHODS, CONTENT_LENGTH_HEADER, CURRENT_SCRIPT_PROPERTY, DECODE_AUDIO_METHOD, DOCUMENT_CLASS, EVENT_TARGET_CLASS,
  EVENT_TARGET_CLASSES, EVENT_TYPE, FUNCTION_SHAPE, HANDLER_OWNER_CLASSES, HANDLER_PREFIX, LISTENER_METHOD, MEDIA_LOAD_EVENTS, RESPONSE_CLASS, SCHEDULER, SRC_ATTRIBUTE,
  XHR_FAILURE_EVENTS, PROMISE_THEN,
} from '../keys.ts';
import { bitOf } from '../domain/format.ts';
import { assetPathOf, delayOf, isAppStack, sizeOfValue, storedResultOf, type StackRules } from '../domain/asset.ts';
import type { EventTask, ResourceTask, TaskEntry, TimerTag } from '../domain/task.ts';
import { PROMISE_WATCHES, type PromiseWatch } from '../domain/promise-watch.ts';
import type { ReplayTap } from './replay-tap.ts';

type Callable = (this: unknown, ...args: unknown[]) => unknown;
type Scope = Record<PropertyKey, unknown>;
type ErrorClass = { new(): { stack?: unknown }; stackTraceLimit: number };
type EventFacts = Readonly<{ type: string }>;
type ElementFacts = Readonly<{ currentSrc?: unknown; src?: unknown; naturalWidth?: unknown; naturalHeight?: unknown; getAttribute?: (name: string) => unknown }>;
type XhrFacts = Readonly<{ responseURL?: unknown; response?: unknown }>;
type ResponseFacts = Readonly<{ url?: unknown; headers?: { get(name: string): unknown } }>;
type RequestFacts = Readonly<{ url?: unknown; href?: unknown }>;
type ResultFacts = Readonly<{ result?: unknown }>;
type ScriptList = ArrayLike<unknown>;
type AccessorFacts = Readonly<{ get?: Callable; set?: Callable; configurable?: boolean; enumerable?: boolean }>;

const accessorOf = (owner: object, name: string): AccessorFacts | undefined => Object.getOwnPropertyDescriptor(owner, name);

export type TaskCaptureOptions = Readonly<{ stack: StackRules; isAppCaller?: () => boolean }>;

const isCallable = (value: unknown): value is Callable => typeof value === 'function';
const isListener = (value: unknown): value is object => isCallable(value) || (typeof value === 'object' && value !== null);
const isEventLike = (value: unknown): value is EventFacts => typeof value === 'object' && value !== null && typeof (value as EventFacts).type === 'string';
const numberOr = (value: unknown, fallback = 0): number => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);
const textOf = (value: unknown): string => (typeof value === 'string' ? value : '');
const appFlag = (isApp: boolean): number => (isApp ? bitOf(TASK_FLAG_BIT.app) : 0);

function safely<Value>(readValue: () => Value, fallback: Value): Value {
  try {
    return readValue();
  } catch {
    return fallback;
  }
}

function sameShape<Wrapper extends object>(wrapper: Wrapper, native: unknown): Wrapper {
  for (const property of FUNCTION_SHAPE) {
    const descriptor = Object.getOwnPropertyDescriptor(native, property);
    if (descriptor) safely(() => Object.defineProperty(wrapper, property, descriptor), wrapper);
  }
  return wrapper;
}

const prototypeOf = (scope: Scope, name: string): Scope | null => {
  const constructor = scope[name] as { prototype?: unknown } | undefined;
  return typeof constructor === 'function' && typeof constructor.prototype === 'object' && constructor.prototype !== null ? constructor.prototype as Scope : null;
};

export function installTaskCapture(scope: Scope, tap: ReplayTap, options: TaskCaptureOptions): number {
  const nativeThen = Reflect.get(Promise.prototype, PROMISE_THEN) as Callable;
  const errorClass = scope.Error as ErrorClass | undefined;
  const documentObject = scope.document as Scope | undefined;
  const wrappers = new WeakMap<object, Callable>();
  const originals = new WeakMap<object, unknown>();
  const owners = new WeakMap<object, boolean>();
  const responseOwners = new WeakMap<object, boolean>();
  const responseUrls = new WeakMap<object, string>();
  const bufferPaths = new WeakMap<object, string>();
  const classes = EVENT_TARGET_CLASSES.flatMap(([name, kind]) => {
    const constructor = scope[name];
    return typeof constructor === 'function' ? [[constructor, kind] as const] : [];
  });
  let observed = 0;

  const stackIsApp = (): boolean => {
    if (!errorClass) return false;
    const limit = errorClass.stackTraceLimit;
    errorClass.stackTraceLimit = APP_STACK_FRAMES;
    try {
      const { stack } = new errorClass();
      return isAppStack(typeof stack === 'string' ? stack : '', options.stack);
    } catch {
      return false;
    } finally {
      errorClass.stackTraceLimit = limit;
    }
  };
  const isAppCaller = options.isAppCaller ?? stackIsApp;
  if (!options.isAppCaller && errorClass) observed |= bitOf(OBSERVED_BIT.appCallers);

  const ownerOf = (callback: object): boolean => {
    let isApp = owners.get(callback);
    if (isApp === undefined) {
      isApp = isAppCaller();
      owners.set(callback, isApp);
    }
    return isApp;
  };

  const baseUrl = (): string => safely(() => textOf(documentObject?.baseURI) || textOf((scope.location as Scope | undefined)?.href), '');

  function resource(kind: number, url: string, size: number | null, isApp: boolean, extra: Partial<ResourceTask> = {}): ResourceTask {
    const { path, hadQuery } = assetPathOf(url, baseUrl());
    const flags = appFlag(isApp) | (hadQuery ? bitOf(TASK_FLAG_BIT.query) : 0);
    return { tag: STREAM_TAG.resource, resource: kind, flags, path, size, arrival: tap.arrival(), width: 0, height: 0, detail: '', ...extra };
  }

  const targetKindOf = (target: unknown): number => {
    if (target === scope) return EVENT_TARGET_KIND.window;
    if (target === documentObject) return EVENT_TARGET_KIND.document;
    for (const [constructor, kind] of classes) if (safely(() => target instanceof constructor, false)) return kind;
    return EVENT_TARGET_KIND.other;
  };

  function eventTask(event: unknown, target: unknown, isApp: boolean, fallbackType: string): TaskEntry {
    const type = isEventLike(event) ? event.type : fallbackType;
    const kind = targetKindOf(target);
    const element = target as ElementFacts;
    const sourceOf = (): string => textOf(element.currentSrc) || textOf(element.src);
    if (kind === EVENT_TARGET_KIND.image && type === EVENT_TYPE.load) {
      return resource(RESOURCE.imageLoad, sourceOf(), null, isApp, { width: numberOr(element.naturalWidth), height: numberOr(element.naturalHeight) });
    }
    if (kind === EVENT_TARGET_KIND.image && type === EVENT_TYPE.error) return resource(RESOURCE.imageError, sourceOf(), null, isApp);
    if (kind === EVENT_TARGET_KIND.media && MEDIA_LOAD_EVENTS.includes(type)) return resource(RESOURCE.media, sourceOf(), null, isApp, { detail: type });
    if (kind === EVENT_TARGET_KIND.xhr && type === EVENT_TYPE.load) {
      const xhr = target as XhrFacts;
      return resource(RESOURCE.xhrLoad, textOf(xhr.responseURL), safely(() => sizeOfValue(xhr.response), null), isApp);
    }
    if (kind === EVENT_TARGET_KIND.xhr && XHR_FAILURE_EVENTS.includes(type)) return resource(RESOURCE.xhrFailed, textOf((target as XhrFacts).responseURL), null, isApp, { detail: type });
    const isStorageAnswer = kind === EVENT_TARGET_KIND.storageRequest && type === EVENT_TYPE.success;
    const result = isStorageAnswer ? safely(() => (target as ResultFacts).result, undefined) : undefined;
    const task: EventTask = { tag: STREAM_TAG.event, target: kind, flags: appFlag(isApp), type, stored: storedResultOf(result), size: isStorageAnswer ? sizeOfValue(result) : null };
    return task;
  }

  function listenerWrapper(listener: unknown, fallbackType = ''): unknown {
    if (!isListener(listener)) return listener;
    const known = wrappers.get(listener);
    if (known) return known;
    const isApp = ownerOf(listener);
    const wrapped = function (this: unknown, ...args: unknown[]): unknown {
      const [event] = args;
      tap.taskBegin(isEventLike(event) ? event : null, isApp, () => eventTask(event, this, isApp, fallbackType));
      try {
        if (isCallable(listener)) return Reflect.apply(listener, this, args);
        return (listener as { handleEvent(event: unknown): unknown }).handleEvent(event);
      } finally {
        tap.taskEnd();
      }
    };
    wrappers.set(listener, wrapped);
    originals.set(wrapped, listener);
    return wrapped;
  }

  function wrapTimer(name: string, tag: TimerTag, bit: number): void {
    const native = scope[name];
    if (!isCallable(native)) return;
    scope[name] = sameShape(function (this: unknown, handler: unknown, timeout?: unknown, ...rest: unknown[]): unknown {
      if (!isCallable(handler)) return Reflect.apply(native, scope, [handler, timeout, ...rest]);
      const isApp = ownerOf(handler);
      const delay = delayOf(timeout);
      let id = 0;
      const wrapped = function (this: unknown, ...args: unknown[]): unknown {
        tap.taskBegin(null, isApp, () => ({ tag, id, delay, app: isApp }));
        try {
          return Reflect.apply(handler, this, args);
        } finally {
          tap.taskEnd();
        }
      };
      const handle = Reflect.apply(native, scope, [wrapped, timeout, ...rest]);
      id = numberOr(handle);
      return handle;
    }, native);
    observed |= bitOf(bit);
  }

  function wrapAnimationFrames(): void {
    const native = scope[SCHEDULER.animationFrame];
    if (!isCallable(native)) return;
    scope[SCHEDULER.animationFrame] = sameShape(function (this: unknown, callback: unknown): unknown {
      if (!isCallable(callback)) return Reflect.apply(native, scope, [callback]);
      const isApp = ownerOf(callback);
      let id = 0;
      const wrapped = function (this: unknown, ...args: unknown[]): unknown {
        tap.taskBegin(null, isApp, () => ({ tag: STREAM_TAG.animationFrame, id, app: isApp }));
        try {
          return Reflect.apply(callback, this, args);
        } finally {
          tap.taskEnd();
        }
      };
      const handle = Reflect.apply(native, scope, [wrapped]);
      id = numberOr(handle);
      return handle;
    }, native);
    observed |= bitOf(OBSERVED_BIT.animationFrames);
  }

  function wrapListeners(): void {
    const prototype = prototypeOf(scope, EVENT_TARGET_CLASS);
    const nativeAdd = prototype?.[LISTENER_METHOD.add];
    const nativeRemove = prototype?.[LISTENER_METHOD.remove];
    if (!prototype || !isCallable(nativeAdd) || !isCallable(nativeRemove)) return;
    prototype[LISTENER_METHOD.add] = sameShape(function (this: unknown, type: unknown, listener: unknown, ...rest: unknown[]): unknown {
      return Reflect.apply(nativeAdd, this, [type, listenerWrapper(listener), ...rest]);
    }, nativeAdd);
    prototype[LISTENER_METHOD.remove] = sameShape(function (this: unknown, type: unknown, listener: unknown, ...rest: unknown[]): unknown {
      const wrapped = isListener(listener) ? wrappers.get(listener) ?? listener : listener;
      return Reflect.apply(nativeRemove, this, [type, wrapped, ...rest]);
    }, nativeRemove);
    observed |= bitOf(OBSERVED_BIT.listeners);
  }

  function wrapHandlersOf(owner: object): boolean {
    let wrappedAny = false;
    for (const name of Object.getOwnPropertyNames(owner)) {
      if (!name.startsWith(HANDLER_PREFIX)) continue;
      const descriptor = accessorOf(owner, name);
      const nativeGet = descriptor?.get;
      const nativeSet = descriptor?.set;
      if (!descriptor?.configurable || !nativeGet || !nativeSet) continue;
      const fallbackType = name.slice(HANDLER_PREFIX.length);
      const redefined = safely(() => {
        Object.defineProperty(owner, name, {
          configurable: true,
          enumerable: descriptor.enumerable ?? false,
          get(this: unknown): unknown {
            const value: unknown = Reflect.apply(nativeGet, this, []);
            return isListener(value) && originals.has(value) ? originals.get(value) : value;
          },
          set(this: unknown, value: unknown): void {
            Reflect.apply(nativeSet, this, [isCallable(value) ? listenerWrapper(value, fallbackType) : value]);
          },
        });
        return true;
      }, false);
      wrappedAny ||= redefined;
    }
    return wrappedAny;
  }

  function wrapHandlers(): void {
    let wrappedAny = wrapHandlersOf(scope);
    for (const name of HANDLER_OWNER_CLASSES) {
      const prototype = prototypeOf(scope, name);
      if (prototype && wrapHandlersOf(prototype)) wrappedAny = true;
    }
    if (wrappedAny) observed |= bitOf(OBSERVED_BIT.handlers);
  }

  const urlOfRequest = (input: unknown): string => {
    if (typeof input === 'string') return input;
    const request = input as RequestFacts | null;
    return textOf(request?.url) || textOf(request?.href);
  };

  const contentLength = (response: ResponseFacts): number | null => {
    const header = safely(() => response.headers?.get(CONTENT_LENGTH_HEADER), null);
    const length = typeof header === 'string' ? Number(header) : Number.NaN;
    return Number.isSafeInteger(length) && length >= 0 ? length : null;
  };

  const after = (promise: unknown, onValue: (value: unknown) => void, onError: () => void): void => {
    try {
      void Reflect.apply(nativeThen, promise, [onValue, onError]);
    } catch {
      return;
    }
  };

  function wrapFetch(): void {
    const native = scope[SCHEDULER.fetch];
    if (!isCallable(native)) return;
    scope[SCHEDULER.fetch] = sameShape(function (this: unknown, ...args: unknown[]): unknown {
      const promise = Reflect.apply(native, scope, args);
      const isApp = isAppCaller();
      const asked = urlOfRequest(args[0]);
      after(promise, (value) => {
        const response = value as ResponseFacts;
        const url = textOf(response.url) || asked;
        if (typeof value === 'object' && value !== null) {
          responseOwners.set(value, isApp);
          responseUrls.set(value, url);
        }
        tap.taskMarker(resource(RESOURCE.fetchResponse, url, contentLength(response), isApp), isApp);
      }, () => { tap.taskMarker(resource(RESOURCE.fetchFailed, asked, null, isApp), isApp); });
      return promise;
    }, native);
    observed |= bitOf(OBSERVED_BIT.fetch);
  }

  function wrapBodies(): void {
    const prototype = prototypeOf(scope, RESPONSE_CLASS);
    if (!prototype) return;
    for (const name of BODY_METHODS) {
      const native = prototype[name];
      if (!isCallable(native)) continue;
      prototype[name] = sameShape(function (this: unknown, ...args: unknown[]): unknown {
        const promise = Reflect.apply(native, this, args);
        const isResponse = typeof this === 'object' && this !== null;
        const isApp = (isResponse ? responseOwners.get(this) : undefined) ?? false;
        const url = (isResponse ? responseUrls.get(this) : undefined) ?? textOf((this as ResponseFacts | null)?.url);
        after(promise, (value) => {
          if (name === ARRAY_BUFFER_METHOD && typeof value === 'object' && value !== null) bufferPaths.set(value, url);
          tap.taskMarker(resource(RESOURCE.fetchBody, url, sizeOfValue(value), isApp, { detail: name }), isApp);
        }, () => { tap.taskMarker(resource(RESOURCE.fetchFailed, url, null, isApp, { detail: name }), isApp); });
        return promise;
      }, native);
      observed |= bitOf(OBSERVED_BIT.bodies);
    }
  }

  function wrapAudioDecoding(): void {
    const prototype = AUDIO_CONTEXT_CLASSES.map((name) => prototypeOf(scope, name)).find((found) => found && isCallable(found[DECODE_AUDIO_METHOD])) ?? null;
    const native = prototype?.[DECODE_AUDIO_METHOD];
    if (!prototype || !isCallable(native)) return;
    prototype[DECODE_AUDIO_METHOD] = sameShape(function (this: unknown, ...args: unknown[]): unknown {
      const [buffer] = args;
      const url = typeof buffer === 'object' && buffer !== null ? bufferPaths.get(buffer) ?? '' : '';
      const size = sizeOfValue(buffer);
      const isApp = isAppCaller();
      const promise = Reflect.apply(native, this, args);
      after(promise, () => { tap.taskMarker(resource(RESOURCE.audioDecoded, url, size, isApp), isApp); }, () => { tap.taskMarker(resource(RESOURCE.audioFailed, url, size, isApp), isApp); });
      return promise;
    }, native);
    observed |= bitOf(OBSERVED_BIT.audioDecoding);
  }

  const settled = (kind: number, size: number | null, isApp: boolean, detail: string): ResourceTask => ({
    tag: STREAM_TAG.resource, resource: kind, flags: appFlag(isApp), path: '', size, arrival: tap.arrival(), width: 0, height: 0, detail,
  });

  function wrapPromiseMethod(watch: PromiseWatch): void {
    const prototype = prototypeOf(scope, watch.className);
    const native = prototype?.[watch.method];
    if (!prototype || !isCallable(native)) return;
    const { method } = watch;
    prototype[method] = sameShape(function (this: unknown, ...args: unknown[]): unknown {
      const isApp = isAppCaller();
      const promise = Reflect.apply(native, this, args);
      after(promise, (value) => {
        const facts = { method, args, value, isApp };
        tap.taskMarker(settled(watch.done, safely(() => watch.size(facts), null), isApp, safely(() => watch.detail(facts), '')), isApp);
      }, () => { tap.taskMarker(settled(watch.failed, null, isApp, method), isApp); });
      return promise;
    }, native);
    observed |= bitOf(watch.bit);
  }

  function watchScripts(): void {
    const prototype = prototypeOf(scope, DOCUMENT_CLASS);
    const getter = prototype ? accessorOf(prototype, CURRENT_SCRIPT_PROPERTY)?.get : undefined;
    if (!getter || !documentObject) return;
    const scripts = (): ScriptList => (documentObject.scripts ?? []) as ScriptList;
    tap.setScriptSource({
      now: (): unknown => Reflect.apply(getter, documentObject, []),
      entryOf: (script: unknown) => {
        const src = textOf(safely(() => (script as ElementFacts).getAttribute?.(SRC_ATTRIBUTE), null));
        return { tag: STREAM_TAG.script, index: safely(() => Array.prototype.indexOf.call(scripts(), script), -1), src: src ? assetPathOf(src, baseUrl()).path : '' };
      },
    });
    observed |= bitOf(OBSERVED_BIT.scripts);
  }

  watchScripts();
  wrapAnimationFrames();
  wrapTimer(SCHEDULER.timeout, STREAM_TAG.timeout, OBSERVED_BIT.timeouts);
  wrapTimer(SCHEDULER.interval, STREAM_TAG.interval, OBSERVED_BIT.intervals);
  wrapListeners();
  wrapHandlers();
  wrapFetch();
  wrapBodies();
  wrapAudioDecoding();
  for (const watch of PROMISE_WATCHES) wrapPromiseMethod(watch);
  tap.observe(observed);
  return observed;
}
