import type { Completion } from '../../domain/types.ts';
import type { ViewControl } from '../../services/extensions.ts';
import { ACCEPT_KEY, NEXT_WORD } from './keys.ts';

export function historyChoices(lines: readonly string[], value: string, limit: number): Completion[] {
  if (!value.trim()) return [];
  const found: Completion[] = [];
  for (let index = lines.length - 1; index >= 0 && found.length < limit; index--) {
    const line = lines[index] ?? '';
    const isLonger = line.length > value.length && line.startsWith(value);
    if (isLonger && !found.some((choice) => choice.value === line)) found.push({ value: line, suffix: line.slice(value.length) });
  }
  return found;
}

export function acceptSuggestion(event: KeyboardEvent, control: ViewControl): boolean {
  const isAcceptKey = event.key === ACCEPT_KEY.right || event.key === ACCEPT_KEY.end;
  if (!isAcceptKey || event.shiftKey || event.metaKey || !control.atEnd()) return false;
  const current = control.current();
  if (!current?.suffix) return false;
  const isOneWord = event.key === ACCEPT_KEY.right && (event.ctrlKey || event.altKey);
  if (isOneWord) {
    const word = current.suffix.match(NEXT_WORD)?.[0];
    if (!word) return false;
    control.replace(control.value() + word);
    return true;
  }
  if (event.ctrlKey || event.altKey) return false;
  return control.accept();
}
