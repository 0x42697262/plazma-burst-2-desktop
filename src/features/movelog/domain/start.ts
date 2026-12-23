import { DIFFICULTY, STORAGE_FLAG_BIT } from '../constants.ts';
import { SCALE_PATTERN } from '../keys.ts';
import { bitOf } from './format.ts';
import type { StoredText } from './format.ts';

export type DifficultyFlags = Readonly<{ impossible: unknown; easy: unknown; hard: unknown }>;

const utf8 = new TextEncoder();

export function difficultyOf({ impossible, easy, hard }: DifficultyFlags): number {
  const isKnown = typeof impossible === 'boolean' && typeof easy === 'boolean' && typeof hard === 'boolean';
  if (!isKnown) return DIFFICULTY.unknown;
  if (impossible) return DIFFICULTY.impossible;
  if (easy) return DIFFICULTY.easy;
  return hard ? DIFFICULTY.hard : DIFFICULTY.normal;
}

export function savedText(name: string, text: string, secretKeys: readonly string[], hidden: string): StoredText {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { name, flags: 0, bytes: utf8.encode(text).length, text };
  }
  const isObject = !!data && typeof data === 'object' && !Array.isArray(data);
  const save = data as Record<string, unknown>;
  const secrets = isObject ? secretKeys.filter((key) => typeof save[key] === 'string' && save[key] !== '') : [];
  if (!secrets.length) return { name, flags: 0, bytes: utf8.encode(text).length, text };
  const shown = JSON.stringify({ ...save, ...Object.fromEntries(secrets.map((key) => [key, hidden])) });
  return { name, flags: bitOf(STORAGE_FLAG_BIT.redacted), bytes: utf8.encode(text).length, text: shown };
}

export const notKeptText = (name: string, text: string): StoredText => ({ name, flags: bitOf(STORAGE_FLAG_BIT.notStored), bytes: utf8.encode(text).length, text: '' });

export function scaleOf(transform: unknown): number {
  const match = typeof transform === 'string' ? SCALE_PATTERN.exec(transform) : null;
  return match ? Number(match[1]) : 0;
}

export function settingsText(values: Readonly<Record<string, unknown>>): string {
  const kept = Object.keys(values).sort().filter((key) => values[key] !== undefined && typeof values[key] !== 'function');
  return JSON.stringify(Object.fromEntries(kept.map((key) => [key, values[key]])));
}
