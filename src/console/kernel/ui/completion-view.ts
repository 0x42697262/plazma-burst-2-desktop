import { COLOR } from '../core/keys.ts';
import { complete, moveCompletion, type Completion } from './complete.ts';
import { COMPLETION_VISIBLE } from './constants.ts';
import { el } from './dom.ts';
import { ARIA_HIDDEN, COMPLETION_DISPLAY, COMPLETION_EVENT, COMPLETION_GHOST_STYLE, COMPLETION_ID, COMPLETION_ITEM_STYLE, COMPLETION_LIST_STYLE, PANEL, completionOffset } from './keys.ts';

export function createCompletionView(panel: HTMLElement, input: HTMLInputElement) {
  const ghost = el('div', COMPLETION_GHOST_STYLE);
  ghost.id = COMPLETION_ID.ghost;
  ghost.setAttribute?.(ARIA_HIDDEN.key, ARIA_HIDDEN.value);
  const ghostText = el('span', {});
  const typed = el('span', {});
  const suffix = el('span', { color: COLOR.muted });
  ghostText.append(typed, suffix);
  ghost.append(ghostText);
  const list = el('div', COMPLETION_LIST_STYLE);
  list.id = COMPLETION_ID.list;
  panel.append(ghost, list);

  let choices: Completion[] = [];
  let selected = 0;
  let lastValue = '';
  const atEnd = () => (input.selectionStart ?? input.value.length) === input.value.length && (input.selectionEnd ?? input.value.length) === input.value.length;

  function show(): void {
    list.textContent = '';
    const current = atEnd() ? choices[selected] : undefined;
    ghost.style.display = current?.suffix ? COMPLETION_DISPLAY : PANEL.hidden;
    list.style.display = PANEL.hidden;
    if (!current) return;
    typed.textContent = input.value;
    suffix.textContent = current.suffix;
    ghostText.style.transform = completionOffset(input.scrollLeft || 0);
    const alternatives = choices.slice(selected + 1, selected + COMPLETION_VISIBLE);
    for (const [offset, choice] of alternatives.entries()) {
      const item = el('div', { ...COMPLETION_ITEM_STYLE, color: COLOR.hint }, choice.value.trimEnd());
      item.addEventListener(COMPLETION_EVENT.mouseDown, (event) => {
        event.preventDefault();
        const choiceIndex = selected + offset + 1;
        input.focus();
        selected = choiceIndex;
        show();
      });
      list.append(item);
    }
    if (alternatives.length) list.style.display = COMPLETION_DISPLAY;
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

  function move(direction: 'up' | 'down'): boolean {
    sync();
    if (!atEnd() || !choices.length) return false;
    selected = moveCompletion(selected, choices.length, direction);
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

  for (const event of [COMPLETION_EVENT.input, COMPLETION_EVENT.click, COMPLETION_EVENT.focus]) input.addEventListener(event, refresh);
  for (const event of [COMPLETION_EVENT.select, COMPLETION_EVENT.keyup, COMPLETION_EVENT.scroll]) input.addEventListener(event, sync);
  return { refresh, clear, move, accept };
}
