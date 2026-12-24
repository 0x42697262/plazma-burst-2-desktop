import { ESCAPED_LESS_THAN, SCRIPT_END_ESCAPE } from '#wrapper/platform/keys.ts';
import { STORAGE_FLAG_BIT } from '../constants.ts';
import { copyInScript, setItemCall } from '../keys.ts';
import { hasBit } from './format.ts';
import { savedText } from './start.ts';

export type CopiedValue = Readonly<{ name: string; text: string; hidden: boolean }>;
export type CopyRules = Readonly<{ keys: readonly string[]; saveKey: string; secretKeys: readonly string[]; hidden: string }>;

const scriptJson = (value: string): string => JSON.stringify(value).replace(SCRIPT_END_ESCAPE, ESCAPED_LESS_THAN);

export function copiedValuesOf(read: unknown, rules: CopyRules): CopiedValue[] {
  if (!read || typeof read !== 'object' || Array.isArray(read)) return [];
  const values = read as Record<string, unknown>;
  return rules.keys.flatMap((name) => {
    const text = Object.hasOwn(values, name) ? values[name] : undefined;
    if (typeof text !== 'string') return [];
    if (name !== rules.saveKey) return [{ name, text, hidden: false }];
    const saved = savedText(name, text, rules.secretKeys, rules.hidden);
    return [{ name, text: saved.text, hidden: hasBit(saved.flags, STORAGE_FLAG_BIT.redacted) }];
  });
}

export const copyInScriptOf = (copied: readonly CopiedValue[]): string => copyInScript(copied.map((value) => setItemCall(scriptJson(value.name), scriptJson(value.text))).join(''));
