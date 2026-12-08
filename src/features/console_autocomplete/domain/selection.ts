import { DIRECTION } from '../keys.ts';
import type { CompletionDirection } from '#console/kernel/ports/completer.ts';

export function moveSelection(selected: number, count: number, direction: CompletionDirection): number {
  if (!count || direction === DIRECTION.up && selected + 1 >= count) return 0;
  return direction === DIRECTION.up ? selected + 1 : Math.max(0, selected - 1);
}
