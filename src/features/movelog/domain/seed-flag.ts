import { JS_FLAGS_JOIN, SEED_FLAG, SEED_FLAG_PATTERN, SEED_QUERY, SEED_QUERY_JOIN } from '../keys.ts';

export function jsFlagsWithSeed(existing: string, seed: number): string {
  const others = existing.replace(SEED_FLAG_PATTERN, '').split(JS_FLAGS_JOIN).filter(Boolean);
  return [...others, SEED_FLAG + String(seed)].join(JS_FLAGS_JOIN);
}

export const seededScriptPath = (path: string, seed: number): string => path + SEED_QUERY_JOIN + new URLSearchParams({ [SEED_QUERY]: String(seed) }).toString();
