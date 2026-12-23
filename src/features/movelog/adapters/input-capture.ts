import { INPUT_FLAG_BIT, STREAM_TAG, TARGET, VISIBILITY } from '../constants.ts';
import { INPUT_EVENT, INPUT_EVENT_TAG, PASSWORD_INPUT_TYPE, VIEW_EVENTS, VISIBLE_STATE, HIDDEN_STATE } from '../keys.ts';
import { bitOf } from '../domain/format.ts';
import { FOCUS_TAGS, KEY_TAGS, modifierFlags, targetKindOf, type FocusTag, type InputEntry, type KeyTag, type MouseTag, type TargetFacts } from '../domain/input.ts';
import type { InputControl, InputNote, ReplayTap } from './replay-tap.ts';

type Listen = (type: string, listener: (event: Event) => void, options: AddEventListenerOptions) => void;
type Target = Readonly<{ addEventListener: Listen }>;
type Sized = Readonly<{ clientWidth: number; clientHeight: number }>;
export type CaptureWindow = Target & Readonly<{ innerWidth: number; innerHeight: number; devicePixelRatio: number; scrollX: number; scrollY: number }>;
export type CaptureDocument = Target & Readonly<{ body: Sized | null; visibilityState: string; pointerLockElement: unknown }>;
export type CaptureScope = Readonly<{ window: CaptureWindow; document: CaptureDocument }>;

type ElementFacts = Readonly<{ tagName?: unknown; isContentEditable?: unknown; type?: unknown; value?: unknown }>;
type EventFacts = Readonly<{ type: string; target: unknown; isTrusted: boolean }>;
type ModifierFacts = Readonly<{ shiftKey: boolean; ctrlKey: boolean; altKey: boolean; metaKey: boolean }>;
type KeyFacts = EventFacts & ModifierFacts & Readonly<{ code: string; key: string; keyCode: number; which: number; location: number; repeat: boolean; isComposing: boolean }>;
type MouseFacts = EventFacts & ModifierFacts & Readonly<{ button: number; buttons: number; clientX: number; clientY: number; pageX: number; pageY: number; movementX: number; movementY: number }>;
type WheelFacts = MouseFacts & Readonly<{ deltaMode: number; deltaX: number; deltaY: number; deltaZ: number }>;

const CAPTURE: AddEventListenerOptions = Object.freeze({ capture: true, passive: true });
const APP_TOOK = bitOf(INPUT_FLAG_BIT.appTook);
const numberOr = (value: unknown, fallback = 0): number => (typeof value === 'number' ? value : fallback);
const never = (): boolean => false;

function visibilityOf(state: string): number {
  if (state === VISIBLE_STATE) return VISIBILITY.visible;
  return state === HIDDEN_STATE ? VISIBILITY.hidden : VISIBILITY.other;
}

export function installInputCapture(scope: CaptureScope, tap: ReplayTap): InputControl {
  const pending = new WeakMap<object, InputNote>();
  let appCheck: (target: unknown) => boolean = never;
  let watching = false;

  const isApp = (target: unknown): boolean => {
    try {
      return appCheck(target);
    } catch {
      return false;
    }
  };

  function factsOf(target: unknown): TargetFacts | null {
    if (target === null || target === undefined) return null;
    const element = target as ElementFacts;
    return {
      isWindow: target === scope.window,
      isDocument: target === scope.document,
      isBody: target === scope.document.body,
      tagName: typeof element.tagName === 'string' ? element.tagName : '',
      isEditable: element.isContentEditable === true,
      isApp: target !== scope.window && target !== scope.document && isApp(target),
    };
  }

  const isPassword = (target: unknown): boolean => (target as ElementFacts | null)?.type === PASSWORD_INPUT_TYPE;

  const view = (event: EventFacts | null): InputEntry => ({
    tag: STREAM_TAG.view, flags: event && !event.isTrusted ? bitOf(INPUT_FLAG_BIT.synthetic) : 0, target: event ? targetKindOf(factsOf(event.target)) : TARGET.none,
    innerWidth: numberOr(scope.window.innerWidth), innerHeight: numberOr(scope.window.innerHeight), pixelRatio: numberOr(scope.window.devicePixelRatio),
    clientWidth: numberOr(scope.document.body?.clientWidth), clientHeight: numberOr(scope.document.body?.clientHeight), scrollX: numberOr(scope.window.scrollX), scrollY: numberOr(scope.window.scrollY),
  });

  function entryOf(tag: number, event: Event): InputEntry {
    const facts = event as unknown as EventFacts;
    const target = targetKindOf(factsOf(facts.target));
    const isHidden = target === TARGET.app || isPassword(facts.target);
    let flags = facts.isTrusted ? 0 : bitOf(INPUT_FLAG_BIT.synthetic);
    if (isHidden) flags |= bitOf(INPUT_FLAG_BIT.redacted);
    if (KEY_TAGS.has(tag)) {
      const key = event as unknown as KeyFacts;
      return {
        tag: tag as KeyTag, flags: flags | modifierFlags(key), target, code: isHidden ? '' : key.code, key: isHidden ? '' : key.key,
        keyCode: isHidden ? 0 : numberOr(key.keyCode), which: isHidden ? 0 : numberOr(key.which), location: numberOr(key.location), repeat: key.repeat === true, composing: key.isComposing === true,
      };
    }
    if (FOCUS_TAGS.has(tag)) return { tag: tag as FocusTag, flags, target };
    if (tag === STREAM_TAG.visibility) return { tag, flags, target, state: visibilityOf(scope.document.visibilityState) };
    if (tag === STREAM_TAG.pointerLock) return { tag, flags, target, lockTarget: targetKindOf(factsOf(scope.document.pointerLockElement)) };
    if (tag === STREAM_TAG.view) return view(facts);
    if (tag === STREAM_TAG.input) {
      const value = (facts.target as ElementFacts | null)?.value;
      return { tag, flags, target, value: !isHidden && typeof value === 'string' ? value : '' };
    }
    const mouse = event as unknown as MouseFacts;
    const position = {
      flags: flags | modifierFlags(mouse), target, button: numberOr(mouse.button), buttons: numberOr(mouse.buttons), clientX: numberOr(mouse.clientX), clientY: numberOr(mouse.clientY),
      pageX: numberOr(mouse.pageX), pageY: numberOr(mouse.pageY), movementX: numberOr(mouse.movementX), movementY: numberOr(mouse.movementY),
    };
    if (tag === STREAM_TAG.wheel) {
      const wheel = event as unknown as WheelFacts;
      return { ...position, tag, deltaMode: numberOr(wheel.deltaMode), deltaX: numberOr(wheel.deltaX), deltaY: numberOr(wheel.deltaY), deltaZ: numberOr(wheel.deltaZ) };
    }
    return { ...position, tag: tag as MouseTag };
  }

  function noted(event: Event): void {
    const tag = INPUT_EVENT_TAG[event.type];
    if (tag === undefined) return;
    try {
      const entry = entryOf(tag, event);
      const isCheckable = watching && (event.target as unknown) !== scope.window && entry.tag !== STREAM_TAG.gamePointer;
      const note = tap.input(isCheckable ? { ...entry, flags: entry.flags | APP_TOOK } : entry, event);
      if (isCheckable) pending.set(event, note);
    } catch {
      return;
    }
  }

  function delivered(event: Event): void {
    const note = pending.get(event);
    if (!note) return;
    pending.delete(event);
    tap.clearInputFlag(note, APP_TOOK);
  }

  for (const type of Object.values(INPUT_EVENT)) scope.window.addEventListener(type, noted, CAPTURE);
  tap.input(view(null));

  const control: InputControl = Object.freeze({
    watchDelivery(document: EventTarget) {
      if (watching) return;
      watching = true;
      for (const type of Object.values(INPUT_EVENT)) if (!VIEW_EVENTS.includes(type)) document.addEventListener(type, delivered, CAPTURE);
    },
    setAppTargetCheck(check: (target: unknown) => boolean) { appCheck = check; },
    isWatching: () => watching,
  });
  tap.attachInputs(control);
  return control;
}
