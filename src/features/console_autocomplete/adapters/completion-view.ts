import { COLOR } from '#console/kernel/core/keys.ts';
import { el } from '#console/kernel/ui/dom.ts';
import { PANEL } from '#console/kernel/ui/keys.ts';
import type { CompletionDirection, InputCompleter } from '#console/kernel/ports/completer.ts';
import { complete, type Completion } from '../services/complete.ts';
import { describe, extraChoices, handledKey, painterOf, type ViewControl } from '../services/extensions.ts';
import { moveSelection } from '../domain/selection.ts';
import { uniqueChoices } from '../domain/choices.ts';
import { VISIBLE_CHOICES } from '../constants.ts';
import { ARIA_HIDDEN, DESCRIPTION_SEPARATOR, SHOWN_DISPLAY, EVENT, GHOST_STYLE, ELEMENT_ID, ITEM_STYLE, LIST_STYLE, NOTE_STYLE, TRANSPARENT, scrollOffset } from '../keys.ts';

export function createCompletionView(panel: HTMLElement, input: HTMLInputElement): InputCompleter {
  const ghost = el('div', GHOST_STYLE);
  ghost.id = ELEMENT_ID.ghost;
  ghost.setAttribute?.(ARIA_HIDDEN.key, ARIA_HIDDEN.value);
  const ghostText = el('span', {});
  const typed = el('span', {});
  const suffix = el('span', { color: COLOR.muted });
  const description = el('span', { color: COLOR.hint });
  ghostText.append(typed, suffix, description);
  ghost.append(ghostText);
  const list = el('div', LIST_STYLE);
  list.id = ELEMENT_ID.list;
  panel.append(ghost, list);

  const inputColor = input.style.color;
  const caretColor = input.style.caretColor;
  let choices: Completion[] = [];
  let selected = 0;
  let lastValue = '';
  let noteText: string | null = null;
  const valueOf = (): string => input.value ?? '';
  const atEnd = () => (input.selectionStart ?? valueOf().length) === valueOf().length && (input.selectionEnd ?? valueOf().length) === valueOf().length;
  const describedAs = (choice: Completion): string => {
    const text = describe(choice);
    return text ? DESCRIPTION_SEPARATOR + text : '';
  };

  function paintTyped(): boolean {
    const painter = painterOf();
    typed.textContent = '';
    if (!painter || !valueOf()) {
      typed.textContent = valueOf();
      return false;
    }
    for (const part of painter(valueOf())) typed.append(el('span', { color: part.color }, part.text));
    return true;
  }

  function show(): void {
    list.textContent = '';
    list.style.display = PANEL.hidden;
    const current = atEnd() ? choices[selected] : undefined;
    const painted = paintTyped();
    input.style.color = painted ? TRANSPARENT : inputColor;
    input.style.caretColor = painted ? COLOR.plain : caretColor;
    suffix.textContent = current?.suffix ?? '';
    description.textContent = current ? describedAs(current) : '';
    ghost.style.display = painted || current?.suffix ? SHOWN_DISPLAY : PANEL.hidden;
    ghostText.style.transform = scrollOffset(input.scrollLeft || 0);
    if (noteText) list.append(el('div', { ...ITEM_STYLE, ...NOTE_STYLE, color: COLOR.title }, noteText));
    const alternatives = current ? choices.slice(selected + 1, selected + VISIBLE_CHOICES) : [];
    for (const [offset, choice] of alternatives.entries()) {
      const item = el('div', { ...ITEM_STYLE, color: COLOR.hint }, choice.value.trimEnd());
      const about = describedAs(choice);
      if (about) item.append(el('span', { color: COLOR.muted }, about));
      item.addEventListener(EVENT.mouseDown, (event) => {
        event.preventDefault();
        input.focus();
        selected = selected + offset + 1;
        show();
      });
      list.append(item);
    }
    if (alternatives.length || noteText) list.style.display = SHOWN_DISPLAY;
  }

  function refresh(): void {
    lastValue = valueOf();
    noteText = null;
    choices = uniqueChoices([...extraChoices(lastValue), ...complete(lastValue)]);
    selected = 0;
    show();
  }

  function sync(): void {
    if (valueOf() !== lastValue) refresh();
    else show();
  }

  function clear(): void {
    lastValue = valueOf();
    noteText = null;
    choices = [];
    selected = 0;
    show();
  }

  function move(direction: CompletionDirection): boolean {
    sync();
    if (!atEnd() || !choices.length) return false;
    selected = moveSelection(selected, choices.length, direction);
    show();
    return true;
  }

  function setValue(value: string): void {
    input.value = value;
    input.selectionStart = input.selectionEnd = value.length;
  }

  function accept(): boolean {
    sync();
    const current = atEnd() ? choices[selected] : undefined;
    if (!current) return false;
    setValue(current.value);
    refresh();
    return true;
  }

  const control: ViewControl = {
    value: valueOf,
    atEnd,
    current: () => {
      sync();
      return atEnd() ? choices[selected] : undefined;
    },
    accept,
    replace: (value) => {
      setValue(value);
      refresh();
    },
    setValue: (value) => {
      setValue(value);
      lastValue = value;
      choices = [];
      selected = 0;
      show();
    },
    note: (text) => {
      noteText = text;
      show();
    },
  };

  input.addEventListener(EVENT.keyDown, (event: KeyboardEvent) => {
    if (handledKey(event, control)) event.preventDefault();
  });
  for (const event of [EVENT.input, EVENT.click, EVENT.focus]) input.addEventListener(event, refresh);
  for (const event of [EVENT.select, EVENT.keyup, EVENT.scroll]) input.addEventListener(event, sync);
  return { refresh, clear, move, accept };
}
