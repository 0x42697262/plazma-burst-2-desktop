import { COLOR } from '#console/kernel/core/keys.ts';
import { el } from '#console/kernel/ui/dom.ts';
import { PANEL } from '#console/kernel/ui/keys.ts';
import type { CompletionDirection, InputCompleter } from '#console/kernel/ports/completer.ts';
import { complete, type Completion } from '../services/complete.ts';
import { moveSelection } from '../domain/selection.ts';
import { VISIBLE_CHOICES } from '../constants.ts';
import { ARIA_HIDDEN, SHOWN_DISPLAY, EVENT, GHOST_STYLE, ELEMENT_ID, ITEM_STYLE, LIST_STYLE, scrollOffset } from '../keys.ts';

export function createCompletionView(panel: HTMLElement, input: HTMLInputElement): InputCompleter {
  const ghost = el('div', GHOST_STYLE);
  ghost.id = ELEMENT_ID.ghost;
  ghost.setAttribute?.(ARIA_HIDDEN.key, ARIA_HIDDEN.value);
  const ghostText = el('span', {});
  const typed = el('span', {});
  const suffix = el('span', { color: COLOR.muted });
  ghostText.append(typed, suffix);
  ghost.append(ghostText);
  const list = el('div', LIST_STYLE);
  list.id = ELEMENT_ID.list;
  panel.append(ghost, list);

  let choices: Completion[] = [];
  let selected = 0;
  let lastValue = '';
  const atEnd = () => (input.selectionStart ?? input.value.length) === input.value.length && (input.selectionEnd ?? input.value.length) === input.value.length;

  function show(): void {
    list.textContent = '';
    const current = atEnd() ? choices[selected] : undefined;
    ghost.style.display = current?.suffix ? SHOWN_DISPLAY : PANEL.hidden;
    list.style.display = PANEL.hidden;
    if (!current) return;
    typed.textContent = input.value;
    suffix.textContent = current.suffix;
    ghostText.style.transform = scrollOffset(input.scrollLeft || 0);
    const alternatives = choices.slice(selected + 1, selected + VISIBLE_CHOICES);
    for (const [offset, choice] of alternatives.entries()) {
      const item = el('div', { ...ITEM_STYLE, color: COLOR.hint }, choice.value.trimEnd());
      item.addEventListener(EVENT.mouseDown, (event) => {
        event.preventDefault();
        const choiceIndex = selected + offset + 1;
        input.focus();
        selected = choiceIndex;
        show();
      });
      list.append(item);
    }
    if (alternatives.length) list.style.display = SHOWN_DISPLAY;
  }

  function refresh(): void {
    lastValue = input.value ?? '';
    choices = complete(lastValue);
    selected = 0;
    show();
  }

  function sync(): void {
    if ((input.value ?? '') !== lastValue) refresh();
    else show();
  }

  function clear(): void {
    lastValue = input.value ?? '';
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

  function accept(): boolean {
    sync();
    const current = atEnd() ? choices[selected] : undefined;
    if (!current) return false;
    input.value = current.value;
    input.selectionStart = input.selectionEnd = input.value.length;
    refresh();
    return true;
  }

  for (const event of [EVENT.input, EVENT.click, EVENT.focus]) input.addEventListener(event, refresh);
  for (const event of [EVENT.select, EVENT.keyup, EVENT.scroll]) input.addEventListener(event, sync);
  return { refresh, clear, move, accept };
}
