import type { ViewControl } from '../../services/extensions.ts';
import { SEARCH_KEY } from './keys.ts';
import { SEARCH_TEXT as TEXT } from './text.ts';

type Search = { query: string; index: number; shown: string };

export function olderMatch(lines: readonly string[], query: string, before: number, shown: string): number {
  const wanted = query.toLowerCase();
  for (let index = Math.min(before, lines.length) - 1; index >= 0; index--) {
    const line = lines[index] ?? '';
    if (line !== shown && line.toLowerCase().includes(wanted)) return index;
  }
  return -1;
}

export function createHistorySearch(lines: () => readonly string[]) {
  let search: Search | null = null;
  return (event: KeyboardEvent, control: ViewControl): boolean => {
    if (search && control.value() !== search.shown) search = null;
    const isSearchKey = event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey && event.key.toLowerCase() === SEARCH_KEY;
    if (!isSearchKey) return false;
    const all = lines();
    const current = search ?? { query: control.value(), index: all.length, shown: control.value() };
    search = current;
    const found = olderMatch(all, current.query, current.index, current.shown);
    if (found < 0) {
      control.note(TEXT.noOlder(current.query));
      return true;
    }
    current.index = found;
    current.shown = all[found] ?? '';
    control.setValue(current.shown);
    control.note(TEXT.searching(current.query));
    return true;
  };
}
