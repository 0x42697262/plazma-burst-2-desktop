import path from 'node:path';
import { FOLDER_END } from '../keys.ts';
import type { ModRule, ModTarget } from './types.ts';

export function targetOf(gamePath: string, rules: readonly ModRule[]): ModTarget | null {
  for (const rule of rules) {
    if (!gamePath.startsWith(rule.gamePrefix)) continue;
    const fileName = gamePath.slice(rule.gamePrefix.length);
    const isNested = fileName.includes(FOLDER_END);
    if (isNested || !rule.fileName.test(fileName)) continue;
    return { category: rule.category, fileName, extensions: rule.extensions };
  }
  return null;
}

const stemOf = (fileName: string): string => path.parse(fileName).name.toLowerCase();
const extensionOf = (fileName: string): string => path.extname(fileName).toLowerCase();

export function pickModFile(entries: readonly string[], target: ModTarget): string | null {
  const wantedStem = stemOf(target.fileName);
  const requestedExtension = extensionOf(target.fileName);
  const rankOf = (entry: string): number => (extensionOf(entry) === requestedExtension ? -1 : target.extensions.indexOf(extensionOf(entry)));
  const matches = entries
    .filter((entry) => stemOf(entry) === wantedStem && target.extensions.includes(extensionOf(entry)))
    .sort((left, right) => rankOf(left) - rankOf(right) || left.localeCompare(right));
  return matches[0] ?? null;
}

export const contentTypeOf = (fileName: string, types: Readonly<Record<string, string>>, fallback: string): string => types[extensionOf(fileName)] ?? fallback;
