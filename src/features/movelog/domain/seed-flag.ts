import { ATTRIBUTE_AMPERSAND, ESCAPED_AMPERSAND, JS_FLAGS_JOIN, SEED_FLAG, SEED_FLAG_PATTERN, SEED_QUERY, SEED_QUERY_JOIN } from '../keys.ts';

export function jsFlagsWithSeed(existing: string, seed: number): string {
  const others = existing.replace(SEED_FLAG_PATTERN, '').split(JS_FLAGS_JOIN).filter(Boolean);
  return [...others, SEED_FLAG + String(seed)].join(JS_FLAGS_JOIN);
}

export const seededScriptPath = (path: string, seed: number, extra: Readonly<Record<string, string>> = {}): string => path + SEED_QUERY_JOIN + new URLSearchParams({ [SEED_QUERY]: String(seed), ...extra }).toString();

export const attributeText = (text: string): string => text.replace(ATTRIBUTE_AMPERSAND, ESCAPED_AMPERSAND);
