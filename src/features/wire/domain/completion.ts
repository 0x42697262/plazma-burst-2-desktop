import { DEFAULT_RULE, FIELD_KIND, FLAG, RELIABLE_PREFIX, SELECTOR, TOKEN, WIRE_VALUE } from '../keys.ts';
import { MESSAGES } from './constants.ts';
import { parseArgs, resolveMessage } from './parse.ts';
import type { Field, Message } from './types.ts';

type Eligible = (message: Message) => boolean;
const allFields = (message: Message): readonly Field[] => [...message.fields, ...(message.group ?? [])];

function messageWords(token: string, eligible: Eligible): string[] {
  const prefix = token.toLowerCase().startsWith(RELIABLE_PREFIX) ? RELIABLE_PREFIX : '';
  return MESSAGES.filter(eligible).map(message => prefix + message.name.toLowerCase());
}

function fieldValues(field: Field, grouped: boolean, targets: () => readonly string[]): readonly string[] {
  if (field.choices) return field.choices;
  if (field.kind === FIELD_KIND.flag) return Object.values(WIRE_VALUE);
  if (field.kind === FIELD_KIND.slot || field.kind === FIELD_KIND.authId) return [
    SELECTOR.aim, SELECTOR.me, SELECTOR.ally, SELECTOR.enemy, SELECTOR.near,
    ...(grouped ? [SELECTOR.area, SELECTOR.all] : []), ...targets(),
  ];
  return field.default === DEFAULT_RULE.zero ? [WIRE_VALUE.off] : [];
}

export function completeSend(preceding: readonly string[], token: string, eligible: Eligible, targets: () => readonly string[] = () => []): readonly string[] {
  if (!preceding.length) return messageWords(token, eligible);
  try {
    const { message, assignments, flags } = parseArgs(preceding);
    if (!eligible(message)) return [];
    const fields = allFields(message).filter(field => field.default !== DEFAULT_RULE.replyId && !assignments.has(field.name.toLowerCase()));
    const at = token.indexOf(TOKEN.assign);
    if (at >= 0) {
      const field = fields.find(candidate => candidate.name.toLowerCase() === token.slice(0, at).toLowerCase());
      return field ? fieldValues(field, message.group?.includes(field) ?? false, targets).map(value => field.name + TOKEN.assign + value) : [];
    }
    return [
      ...fields.map(field => field.name + TOKEN.assign),
      ...Object.values(FLAG).filter(flag => !flags[flag]).map(flag => TOKEN.flagPrefix + flag),
    ];
  } catch {
    return [];
  }
}

export function completeHelp(preceding: readonly string[], token: string): readonly string[] {
  if (!preceding.length) return messageWords(token, () => true);
  if (preceding.length !== 1) return [];
  try {
    return allFields(resolveMessage(preceding[0] ?? '')).map(field => field.name);
  } catch {
    return [];
  }
}
