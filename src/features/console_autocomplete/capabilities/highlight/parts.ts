import { CAPABILITY } from '#shared/features/keys.ts';
import type { CapabilityParts } from '#console/feature-types.ts';
import { findRunnable, runWords } from '#console/kernel/commands/registry.ts';
import { keysOn, resolveKey } from '#console/kernel/state/schema.ts';
import { providePainter } from '../../services/extensions.ts';
import { WORD_KIND, type WordKind } from './keys.ts';
import { paintLine } from './paint.ts';

function kindOf(word: string, isTyping: boolean): WordKind {
  if (findRunnable(word) || resolveKey(word)) return WORD_KIND.known;
  const typed = word.toLowerCase();
  const couldBecomeOne = isTyping && [...runWords(), ...keysOn()].some((candidate) => candidate.toLowerCase().startsWith(typed));
  return couldBecomeOne ? WORD_KIND.partial : WORD_KIND.unknown;
}

export const highlightParts: CapabilityParts = Object.freeze({
  capability: CAPABILITY.consoleAutocomplete.highlight,
  start: () => { providePainter((value) => paintLine(value, kindOf)); },
});
