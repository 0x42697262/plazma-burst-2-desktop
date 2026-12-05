import { keysOn, resolveKey, settingChoices } from '../state/schema.ts';
import { runWords, findRunnable, findSubcommand, type Command } from '../commands/registry.ts';
import { QUOTE, RESET_WORDS } from '../commands/keys.ts';
import { OPTION_PREFIX } from '../core/keys.ts';
import { SPACE, WORDS, COMPLETION_ASSIGNMENT, COMPLETION_OPTION, COMPLETION_LAST_WORD, COMPLETION_WORD } from './keys.ts';
import { QUOTES_PER_PAIR } from './constants.ts';

export type Completion = { value: string; suffix: string };

function documentedOptions(command: Command): string[] {
  const labels = [command.ownUsage ?? command.usage ?? '', ...(command.help?.args ?? []).map(([label]) => label)];
  return labels.flatMap((label) => [...label.matchAll(COMPLETION_OPTION)].map(([option]) => option));
}

function documentedArguments(command: Command, selected: Command | undefined, preceding: readonly string[]): string[] {
  const definition = selected ?? command;
  const wordsOf = (entry: Command) => [entry.name, ...entry.aliases];
  const choices: string[] = [];
  for (const [example] of definition.help?.examples ?? []) {
    const [first, ...args] = example.trim().split(WORDS);
    if (!wordsOf(command).includes(first?.toLowerCase() ?? '')) continue;
    const words = selected ? args.slice(1) : args;
    if (selected && !wordsOf(selected).includes(args[0]?.toLowerCase() ?? '')) continue;
    if (!preceding.every((word, index) => word.toLowerCase() === words[index]?.toLowerCase())) continue;
    const next = words[preceding.length];
    if (next && !next.includes(QUOTE)) choices.push(next);
  }
  return choices;
}

function argumentPool(word: string, command: Command | undefined, previous: readonly string[], token: string): readonly string[] {
  if (!command) return !previous.length && resolveKey(word) ? [...settingChoices(word), ...RESET_WORDS] : [];
  const subcommands = !previous.length ? command.subcommands.flatMap((subcommand) => [subcommand.name, ...subcommand.aliases]) : [];
  if (command.rawLine) return subcommands;
  const selected = findSubcommand(command, previous[0]);
  if (command.container && !selected) return subcommands;
  const definition = selected ?? command;
  if (definition.rawLine) return [];
  const preceding = selected ? previous.slice(1) : previous;
  try {
    const offered = definition.complete?.(preceding.length, preceding, token);
    if (offered !== null && offered !== undefined) return [...subcommands, ...offered];
    const options = !token || token.startsWith(OPTION_PREFIX.slice(0, 1)) ? documentedOptions(definition).filter((option) => !preceding.includes(option)) : [];
    return [...subcommands, ...options, ...documentedArguments(command, selected, preceding)];
  } catch {
    return subcommands;
  }
}

function nestedInput(value: string, previous: readonly string[]): { prefix: string; line: string; closed?: boolean } | null {
  const command = findRunnable(previous[0]);
  const definition = command && (findSubcommand(command, previous[1]) ?? command);
  const commandArg = definition?.commandArg;
  const index = typeof commandArg === 'function' ? commandArg(previous) : commandArg;
  if (index === undefined || index < 1 || index > previous.length) return null;
  const words = [...value.matchAll(COMPLETION_WORD)];
  const start = words[index]?.index ?? value.length;
  const line = value.slice(start);
  if (line.startsWith(OPTION_PREFIX)) return null;
  if (!line.startsWith(QUOTE)) return { prefix: value.slice(0, start), line };
  const quotes = [...line].filter(character => character === QUOTE);
  if (quotes.length % QUOTES_PER_PAIR === 0) return { prefix: value, line: '', closed: true };
  const open = start + line.lastIndexOf(QUOTE) + 1;
  return { prefix: value.slice(0, open), line: value.slice(open) };
}

function completeLine(value: string, allowEmpty: boolean): Completion[] {
  if (!allowEmpty && !value.trim()) return [];
  const typed = value.match(COMPLETION_LAST_WORD)?.[0] ?? '';
  const token = typed.toLowerCase();
  const prefix = value.slice(0, value.length - typed.length);
  const previous = prefix.trim().split(WORDS).filter(Boolean);
  const nested = nestedInput(value, previous);
  if (nested) {
    if (nested.closed) return [];
    return completeLine(nested.line, true).map(choice => ({ value: nested.prefix + choice.value, suffix: choice.suffix }));
  }
  const [command, ...args] = previous;
  const pool = command === undefined ? [...runWords(), ...keysOn()] : argumentPool(command, findRunnable(command), args, token);
  const words = [...new Set(pool)].filter((word) => word.toLowerCase().startsWith(token));
  const extensions = words.filter((word) => word.toLowerCase() !== token);
  const exact = words.filter((word) => word.toLowerCase() === token);
  return [...extensions, ...exact].map((word) => ({
    value: prefix + word + (word.endsWith(COMPLETION_ASSIGNMENT) ? '' : SPACE), suffix: word.slice(typed.length),
  })).filter(choice => choice.value !== value);
}

export const complete = (value: string): Completion[] => completeLine(value, false);
export function moveCompletion(selected: number, count: number, direction: 'up' | 'down'): number {
  if (!count || direction === 'up' && selected + 1 >= count) return 0;
  return direction === 'up' ? selected + 1 : Math.max(0, selected - 1);
}
