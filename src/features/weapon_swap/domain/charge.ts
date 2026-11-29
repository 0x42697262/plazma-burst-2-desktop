import { HELD_CHECK } from '../keys.ts';

export type Charge = Readonly<{ check: number; start: number }>;

export function chargesOf(frames: unknown): Charge[] {
  if (!frames || typeof frames !== 'object') return [];
  const found: Charge[] = [];
  for (const [frame, script] of Object.entries(frames as Record<string, unknown>)) {
    const match = typeof script === 'string' ? HELD_CHECK.exec(script) : null;
    const check = Number(frame);
    if (match && Number.isFinite(check)) found.push({ check, start: Number(match[1]) });
  }
  return found.sort((first, second) => first.check - second.check);
}

export const nextCharge = (charges: readonly Charge[], progress: number): Charge | null =>
  charges.find((charge) => charge.check > Math.floor(progress)) ?? null;
