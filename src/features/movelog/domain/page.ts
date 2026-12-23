import { STORAGE_FLAG_BIT } from '../constants.ts';
import { COOKIE_PAIR, COOKIE_SEPARATOR } from '../keys.ts';
import { bitOf, type StoredText } from './format.ts';
import { savedText } from './start.ts';

export type StorageRules = Readonly<{ saveKey: string; keptKeys: readonly string[]; secretKeys: readonly string[]; hidden: string }>;

const utf8 = new TextEncoder();
const NOT_KEPT = bitOf(STORAGE_FLAG_BIT.notStored);
const COOKIE = bitOf(STORAGE_FLAG_BIT.cookie);

export function pageStorageOf(entries: readonly (readonly [string, string])[], rules: StorageRules): StoredText[] {
  return entries.map(([name, value]) => {
    if (name === rules.saveKey) return savedText(name, value, rules.secretKeys, rules.hidden);
    const bytes = utf8.encode(value).length;
    return rules.keptKeys.includes(name) ? { name, flags: 0, bytes, text: value } : { name, flags: NOT_KEPT, bytes, text: '' };
  });
}

export function cookieTextsOf(cookie: string): StoredText[] {
  if (!cookie) return [];
  return cookie.split(COOKIE_SEPARATOR).map((pair) => {
    const at = pair.indexOf(COOKIE_PAIR);
    const name = at < 0 ? '' : pair.slice(0, at);
    const value = at < 0 ? pair : pair.slice(at + 1);
    return { name, flags: NOT_KEPT | COOKIE, bytes: utf8.encode(value).length, text: '' };
  });
}
