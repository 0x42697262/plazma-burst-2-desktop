import type { Completion } from './types.ts';

export function uniqueChoices(choices: readonly Completion[]): Completion[] {
  const seen = new Set<string>();
  return choices.filter((choice) => {
    const key = choice.value.trimEnd();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
