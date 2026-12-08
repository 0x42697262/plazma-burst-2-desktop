import { findRunnable, findSubcommand, type Command } from '#console/kernel/commands/registry.ts';
import { describeKey, resolveKey } from '#console/kernel/state/schema.ts';
import type { Completion } from '../../domain/types.ts';
import { ASSIGNMENT_END, LABEL_WORDS } from './keys.ts';

function argumentHelp(definition: Command | undefined, word: string): string | null {
  const wanted = word.toLowerCase().replace(ASSIGNMENT_END, '');
  for (const [label, text] of definition?.help?.args ?? []) {
    if (label.toLowerCase().split(LABEL_WORDS).includes(wanted)) return text;
  }
  return null;
}

function keyHelp(word: string): string | null {
  const key = resolveKey(word);
  return key === word ? describeKey(key) : null;
}

export function describeChoice(choice: Completion): string | null {
  const { word, before } = choice;
  if (word === undefined || !before) return null;
  const [commandWord, ...rest] = before;
  if (commandWord === undefined) return findRunnable(word)?.desc ?? keyHelp(word);
  const command = findRunnable(commandWord);
  if (!command) return null;
  const subcommand = rest.length ? undefined : findSubcommand(command, word);
  if (subcommand?.desc) return subcommand.desc;
  return argumentHelp(findSubcommand(command, rest[0]), word) ?? argumentHelp(command, word) ?? keyHelp(word);
}
