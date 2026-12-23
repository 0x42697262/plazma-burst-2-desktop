import { INPUT_FLAG_BIT, KEY_EVENT_BIT, KEY_LOCATION_MASK, MOUSE_BIT, STREAM_TAG, TARGET, VIEW_NUMBERS, type StreamTag } from '../constants.ts';
import { CANVAS_TAG, TEXT_FIELD_TAGS } from '../keys.ts';
import { DOMAIN_TEXT } from '../text.ts';
import { clampU8, unzigzag, zigzag } from './bytes.ts';
import type { ByteReader, ByteWriter } from './bytes.ts';
import { bitOf, hasBit } from './format.ts';

type Tag<Name extends keyof typeof STREAM_TAG> = typeof STREAM_TAG[Name];

export type KeyTag = Tag<'keyDown'> | Tag<'keyUp'>;
export type MouseTag = Tag<'pointerMove'> | Tag<'mouseDown'> | Tag<'mouseUp'> | Tag<'click'> | Tag<'contextMenu'> | Tag<'mouseOver'> | Tag<'mouseOut'>;
export type FocusTag = Tag<'focus'> | Tag<'blur'>;
export type InputTag = Exclude<StreamTag, Tag<'command'> | Tag<'animationFrame'> | Tag<'timeout'> | Tag<'interval'> | Tag<'continuation'> | Tag<'script'> | Tag<'resource'> | Tag<'event'>>;

type Base = Readonly<{ flags: number; target: number }>;
export type MousePosition = Readonly<{ button: number; buttons: number; clientX: number; clientY: number; pageX: number; pageY: number; movementX: number; movementY: number }>;

export type KeyInput = Base & Readonly<{ tag: KeyTag; code: string; key: string; keyCode: number; which: number; location: number; repeat: boolean; composing: boolean }>;
export type MouseInput = Base & MousePosition & Readonly<{ tag: MouseTag }>;
export type WheelInput = Base & MousePosition & Readonly<{ tag: Tag<'wheel'>; deltaMode: number; deltaX: number; deltaY: number; deltaZ: number }>;
export type FocusInput = Base & Readonly<{ tag: FocusTag }>;
export type VisibilityInput = Base & Readonly<{ tag: Tag<'visibility'>; state: number }>;
export type PointerLockInput = Base & Readonly<{ tag: Tag<'pointerLock'>; lockTarget: number }>;
export type ViewInput = Base & Readonly<{ tag: Tag<'view'>; innerWidth: number; innerHeight: number; pixelRatio: number; clientWidth: number; clientHeight: number; scrollX: number; scrollY: number }>;
export type TextInput = Base & Readonly<{ tag: Tag<'input'>; value: string }>;
export type GamePointerInput = Readonly<{ tag: Tag<'gamePointer'>; x: number; y: number }>;

export type InputEntry = KeyInput | MouseInput | WheelInput | FocusInput | VisibilityInput | PointerLockInput | ViewInput | TextInput | GamePointerInput;

export type InputState = { lastClientX: number; lastClientY: number; lastGameX: number; lastGameY: number };

export type Modifiers = Readonly<{ shiftKey: boolean; ctrlKey: boolean; altKey: boolean; metaKey: boolean }>;
export type TargetFacts = Readonly<{ isWindow: boolean; isDocument: boolean; isBody: boolean; tagName: string; isEditable: boolean; isApp: boolean }>;

export const KEY_TAGS: ReadonlySet<number> = new Set([STREAM_TAG.keyDown, STREAM_TAG.keyUp]);
export const MOUSE_TAGS: ReadonlySet<number> = new Set([STREAM_TAG.pointerMove, STREAM_TAG.mouseDown, STREAM_TAG.mouseUp, STREAM_TAG.click, STREAM_TAG.contextMenu, STREAM_TAG.mouseOver, STREAM_TAG.mouseOut]);
export const FOCUS_TAGS: ReadonlySet<number> = new Set([STREAM_TAG.focus, STREAM_TAG.blur]);


const flag = (isOn: boolean, bit: number): number => (isOn ? bitOf(bit) : 0);

export const modifierFlags = (event: Modifiers): number => flag(event.shiftKey, INPUT_FLAG_BIT.shift) | flag(event.ctrlKey, INPUT_FLAG_BIT.ctrl)
  | flag(event.altKey, INPUT_FLAG_BIT.alt) | flag(event.metaKey, INPUT_FLAG_BIT.meta);

export function targetKindOf(facts: TargetFacts | null): number {
  if (!facts) return TARGET.none;
  if (facts.isWindow) return TARGET.window;
  if (facts.isDocument) return TARGET.document;
  if (facts.isApp) return TARGET.app;
  if (facts.isBody) return TARGET.body;
  if (facts.tagName === CANVAS_TAG) return TARGET.canvas;
  if (facts.isEditable || TEXT_FIELD_TAGS.includes(facts.tagName)) return TARGET.textField;
  return TARGET.element;
}

export const freshInputState = (): InputState => ({ lastClientX: 0, lastClientY: 0, lastGameX: 0, lastGameY: 0 });

function writeMouse(writer: ByteWriter, state: InputState, mouse: MousePosition): void {
  const pageDiffers = !Object.is(mouse.pageX, mouse.clientX) || !Object.is(mouse.pageY, mouse.clientY);
  const moved = !Object.is(mouse.movementX, 0) || !Object.is(mouse.movementY, 0);
  writer.u8(flag(pageDiffers, MOUSE_BIT.page) | flag(moved, MOUSE_BIT.movement)).varint(zigzag(mouse.button)).u8(clampU8(mouse.buttons));
  writer.exact(mouse.clientX, state.lastClientX).exact(mouse.clientY, state.lastClientY);
  if (pageDiffers) writer.exact(mouse.pageX, mouse.clientX).exact(mouse.pageY, mouse.clientY);
  if (moved) writer.exact(mouse.movementX).exact(mouse.movementY);
  state.lastClientX = mouse.clientX;
  state.lastClientY = mouse.clientY;
}

function readMouse(reader: ByteReader, state: InputState): MousePosition {
  const bits = reader.u8();
  const button = unzigzag(reader.varint());
  const buttons = reader.u8();
  const clientX = reader.exact(state.lastClientX);
  const clientY = reader.exact(state.lastClientY);
  const pageX = hasBit(bits, MOUSE_BIT.page) ? reader.exact(clientX) : clientX;
  const pageY = hasBit(bits, MOUSE_BIT.page) ? reader.exact(clientY) : clientY;
  const movementX = hasBit(bits, MOUSE_BIT.movement) ? reader.exact() : 0;
  const movementY = hasBit(bits, MOUSE_BIT.movement) ? reader.exact() : 0;
  state.lastClientX = clientX;
  state.lastClientY = clientY;
  return { button, buttons, clientX, clientY, pageX, pageY, movementX, movementY };
}

const keyBits = (key: KeyInput): number => (key.location & KEY_LOCATION_MASK) | flag(key.repeat, KEY_EVENT_BIT.repeat) | flag(key.composing, KEY_EVENT_BIT.composing);

export function writeInput(writer: ByteWriter, state: InputState, entry: InputEntry): void {
  if (entry.tag === STREAM_TAG.gamePointer) {
    writer.exact(entry.x, state.lastGameX).exact(entry.y, state.lastGameY);
    state.lastGameX = entry.x;
    state.lastGameY = entry.y;
    return;
  }
  writer.u8(clampU8(entry.flags)).u8(clampU8(entry.target));
  switch (entry.tag) {
    case STREAM_TAG.keyDown:
    case STREAM_TAG.keyUp:
      writer.u8(keyBits(entry)).varint(entry.keyCode).varint(entry.which).text(entry.code).text(entry.key);
      return;
    case STREAM_TAG.wheel:
      writeMouse(writer, state, entry);
      writer.u8(clampU8(entry.deltaMode)).exact(entry.deltaX).exact(entry.deltaY).exact(entry.deltaZ);
      return;
    case STREAM_TAG.visibility:
      writer.u8(clampU8(entry.state));
      return;
    case STREAM_TAG.pointerLock:
      writer.u8(clampU8(entry.lockTarget));
      return;
    case STREAM_TAG.view:
      writer.exact(entry.innerWidth).exact(entry.innerHeight).exact(entry.pixelRatio).exact(entry.clientWidth).exact(entry.clientHeight).exact(entry.scrollX).exact(entry.scrollY);
      return;
    case STREAM_TAG.input:
      writer.text(entry.value);
      return;
    case STREAM_TAG.focus:
    case STREAM_TAG.blur:
      return;
    default:
      writeMouse(writer, state, entry);
  }
}

function readKey(reader: ByteReader, tag: KeyTag, base: Base): KeyInput {
  const bits = reader.u8();
  const keyCode = reader.varint();
  const which = reader.varint();
  const code = reader.text();
  return { ...base, tag, code, key: reader.text(), keyCode, which, location: bits & KEY_LOCATION_MASK, repeat: hasBit(bits, KEY_EVENT_BIT.repeat), composing: hasBit(bits, KEY_EVENT_BIT.composing) };
}

function readView(reader: ByteReader, base: Base): ViewInput {
  const [innerWidth = 0, innerHeight = 0, pixelRatio = 0, clientWidth = 0, clientHeight = 0, scrollX = 0, scrollY = 0] = Array.from({ length: VIEW_NUMBERS }, () => reader.exact());
  return { ...base, tag: STREAM_TAG.view, innerWidth, innerHeight, pixelRatio, clientWidth, clientHeight, scrollX, scrollY };
}

export function readInput(reader: ByteReader, state: InputState, tag: number): InputEntry {
  if (tag === STREAM_TAG.gamePointer) {
    state.lastGameX = reader.exact(state.lastGameX);
    state.lastGameY = reader.exact(state.lastGameY);
    return { tag, x: state.lastGameX, y: state.lastGameY };
  }
  const base: Base = { flags: reader.u8(), target: reader.u8() };
  if (tag === STREAM_TAG.keyDown || tag === STREAM_TAG.keyUp) return readKey(reader, tag, base);
  if (tag === STREAM_TAG.wheel) {
    const mouse = readMouse(reader, state);
    const deltaMode = reader.u8();
    return { ...base, ...mouse, tag, deltaMode, deltaX: reader.exact(), deltaY: reader.exact(), deltaZ: reader.exact() };
  }
  if (tag === STREAM_TAG.visibility) return { ...base, tag, state: reader.u8() };
  if (tag === STREAM_TAG.pointerLock) return { ...base, tag, lockTarget: reader.u8() };
  if (tag === STREAM_TAG.view) return readView(reader, base);
  if (tag === STREAM_TAG.input) return { ...base, tag, value: reader.text() };
  if (tag === STREAM_TAG.focus || tag === STREAM_TAG.blur) return { ...base, tag };
  if (MOUSE_TAGS.has(tag)) return { ...base, ...readMouse(reader, state), tag: tag as MouseTag };
  throw new RangeError(DOMAIN_TEXT.unknownStreamTag(tag));
}
