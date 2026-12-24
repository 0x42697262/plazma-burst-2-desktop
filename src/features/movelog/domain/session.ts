import { SESSION_FLAG_BIT, STORAGE_FLAG_BIT } from '../constants.ts';
import { ID_LIST_JOIN, SESSION_QUERY } from '../keys.ts';
import { bitOf, hasBit, type PageSession } from './format.ts';

type QueryReader = Readonly<{ get(name: string): string | null }>;

export const NOT_FRESH: PageSession = Object.freeze({ flags: 0, load: 0, copied: Object.freeze([]), databases: null, caches: null, workers: null });

export const isFresh = (session: PageSession | null): boolean => !!session && hasBit(session.flags, SESSION_FLAG_BIT.fresh);

export function sessionQueryOf(load: number, copied: readonly string[]): Record<string, string> {
  return { [SESSION_QUERY.load]: String(load), [SESSION_QUERY.copied]: copied.join(ID_LIST_JOIN) };
}

export function sessionOfQuery(query: QueryReader): PageSession {
  const load = Number(query.get(SESSION_QUERY.load));
  if (!Number.isSafeInteger(load) || load < 1) return NOT_FRESH;
  const copied = (query.get(SESSION_QUERY.copied) ?? '').split(ID_LIST_JOIN).filter(Boolean);
  return { ...NOT_FRESH, flags: bitOf(SESSION_FLAG_BIT.fresh), load, copied };
}

export const cookieCountOf = (storage: readonly Readonly<{ flags: number }>[]): number => storage.filter((stored) => hasBit(stored.flags, STORAGE_FLAG_BIT.cookie)).length;

export function sessionFactsOf(session: PageSession, storage: readonly Readonly<{ flags: number }>[]) {
  return { fresh: isFresh(session), load: session.load, copied: session.copied, cookies: cookieCountOf(storage), databases: session.databases, caches: session.caches, workers: session.workers };
}
