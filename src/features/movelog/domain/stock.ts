import { STOCK_BIT } from '../constants.ts';
import { SETTINGS_JOIN, SETTING_PAIR } from '../keys.ts';
import { bitOf } from './format.ts';

export type StockState = Readonly<{ stock: number; settings: string }>;
export type StockInput = Readonly<{ hooks: boolean; mods: boolean; taskGuard: boolean; settings: Readonly<Record<string, unknown>> }>;

const textOf = (value: unknown): string => (typeof value === 'string' ? value : JSON.stringify(value) ?? '');

export function stockOf({ hooks, mods, taskGuard, settings }: StockInput): StockState {
  const pairs = Object.keys(settings).sort().map((key) => SETTING_PAIR(key, textOf(settings[key])));
  let stock = 0;
  if (hooks) stock |= bitOf(STOCK_BIT.hooks);
  if (mods) stock |= bitOf(STOCK_BIT.mods);
  if (pairs.length) stock |= bitOf(STOCK_BIT.settings);
  if (taskGuard) stock |= bitOf(STOCK_BIT.taskGuard);
  return { stock, settings: pairs.join(SETTINGS_JOIN) };
}
