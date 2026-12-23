import { STOCK_BIT } from '../constants.ts';
import { ID_LIST_JOIN, SETTINGS_JOIN, SETTING_PAIR, SETTING_PAIR_JOIN } from '../keys.ts';
import { bitOf } from './format.ts';

export type StockState = Readonly<{ stock: number; settings: string; features: string; capabilities: string; settingOwners: string; binds: string }>;
export type StockInput = Readonly<{
  hooks: boolean;
  mods: boolean;
  taskGuard: boolean;
  settings: Readonly<Record<string, unknown>>;
  featuresOn?: readonly string[];
  capabilitiesOn?: readonly string[];
  settingOwners?: Readonly<Record<string, string>>;
  binds?: Readonly<Record<string, string>>;
}>;
export type ReplayFlags = Readonly<{ features: string; capabilities: string; settings: string; settingOwners: string }>;
export type InertSetting = Readonly<{ key: string; owner: string }>;

const textOf = (value: unknown): string => (typeof value === 'string' ? value : JSON.stringify(value) ?? '');
const pairsOf = (values: Readonly<Record<string, unknown>>): string => Object.keys(values).sort().map((key) => SETTING_PAIR(key, textOf(values[key]))).join(SETTINGS_JOIN);
const idsOf = (ids: readonly string[]): string => [...ids].sort().join(ID_LIST_JOIN);

export function stockOf({ hooks, mods, taskGuard, settings, featuresOn = [], capabilitiesOn = [], settingOwners = {}, binds = {} }: StockInput): StockState {
  const settingText = pairsOf(settings);
  const owners = Object.fromEntries(Object.keys(settings).filter((key) => Object.hasOwn(settingOwners, key)).map((key) => [key, settingOwners[key]]));
  const bindText = pairsOf(binds);
  let stock = 0;
  if (hooks) stock |= bitOf(STOCK_BIT.hooks);
  if (mods) stock |= bitOf(STOCK_BIT.mods);
  if (settingText) stock |= bitOf(STOCK_BIT.settings);
  if (taskGuard) stock |= bitOf(STOCK_BIT.taskGuard);
  if (bindText) stock |= bitOf(STOCK_BIT.binds);
  return { stock, settings: settingText, features: idsOf(featuresOn), capabilities: idsOf(capabilitiesOn), settingOwners: pairsOf(owners), binds: bindText };
}

const listOf = (text: string): string[] => (text ? text.split(ID_LIST_JOIN) : []);

function pairMap(text: string): Map<string, string> {
  const pairs = new Map<string, string>();
  for (const pair of text ? text.split(SETTINGS_JOIN) : []) {
    const at = pair.indexOf(SETTING_PAIR_JOIN);
    if (at > 0) pairs.set(pair.slice(0, at), pair.slice(at + SETTING_PAIR_JOIN.length));
  }
  return pairs;
}

export function inertSettingsOf(replay: ReplayFlags): InertSetting[] {
  const on = new Set([...listOf(replay.features), ...listOf(replay.capabilities)]);
  if (!on.size) return [];
  const owners = pairMap(replay.settingOwners);
  return [...pairMap(replay.settings).keys()].flatMap((key) => {
    const owner = owners.get(key);
    return owner !== undefined && !on.has(owner) ? [{ key, owner }] : [];
  });
}
