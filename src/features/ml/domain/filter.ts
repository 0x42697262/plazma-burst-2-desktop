import { FILTER_MODE, LIST_SEPARATOR, ME_WORD, NAME_HASH_MARK, SELECTOR_KIND, SLOT_WORD, DESCRIPTION_SEPARATOR, type FilterMode } from '../keys.ts';
import { DOMAIN_TEXT } from '../text.ts';
import { hexOf, loginHash } from './login-hash.ts';

export type Selector =
  | Readonly<{ kind: typeof SELECTOR_KIND.me }>
  | Readonly<{ kind: typeof SELECTOR_KIND.slot; slot: number }>
  | Readonly<{ kind: typeof SELECTOR_KIND.name; name: string }>;

export type Filter = Readonly<{ mode: FilterMode; selectors: readonly Selector[] }>;

export type Candidate = Readonly<{ slot: number; isLocal: boolean; login: string; nickname: string }>;

export const EVERYONE: Filter = Object.freeze({ mode: FILTER_MODE.all, selectors: [] });

function selectorOf(word: string): Selector {
  const lowered = word.toLowerCase();
  if (lowered === ME_WORD) return { kind: SELECTOR_KIND.me };
  if (SLOT_WORD.test(word)) return { kind: SELECTOR_KIND.slot, slot: Number(word) };
  return { kind: SELECTOR_KIND.name, name: lowered };
}

export function parseSelectors(text: string): Selector[] {
  const words = text.split(LIST_SEPARATOR).map((word) => word.trim()).filter(Boolean);
  if (!words.length) throw new Error(DOMAIN_TEXT.noSelectors);
  return words.map(selectorOf);
}

function selects(selector: Selector, candidate: Candidate): boolean {
  if (selector.kind === SELECTOR_KIND.me) return candidate.isLocal;
  if (selector.kind === SELECTOR_KIND.slot) return candidate.slot === selector.slot;
  return candidate.login.toLowerCase() === selector.name || candidate.nickname.toLowerCase() === selector.name;
}

export function passesFilter(filter: Filter, candidate: Candidate): boolean {
  if (filter.mode === FILTER_MODE.all) return true;
  const isSelected = filter.selectors.some((selector) => selects(selector, candidate));
  return filter.mode === FILTER_MODE.only ? isSelected : !isSelected;
}

const describeSelector = (selector: Selector): string => {
  if (selector.kind === SELECTOR_KIND.me) return ME_WORD;
  if (selector.kind === SELECTOR_KIND.slot) return String(selector.slot);
  return NAME_HASH_MARK + hexOf(loginHash(selector.name));
};

export const describeFilter = (filter: Filter): string => (filter.mode === FILTER_MODE.all
  ? FILTER_MODE.all
  : filter.mode + DESCRIPTION_SEPARATOR + filter.selectors.map(describeSelector).join(LIST_SEPARATOR));

const showSelector = (selector: Selector): string => {
  if (selector.kind === SELECTOR_KIND.me) return ME_WORD;
  if (selector.kind === SELECTOR_KIND.slot) return String(selector.slot);
  return selector.name;
};

export const showFilter = (filter: Filter): string => (filter.mode === FILTER_MODE.all
  ? FILTER_MODE.all
  : filter.mode + DESCRIPTION_SEPARATOR + filter.selectors.map(showSelector).join(LIST_SEPARATOR));
