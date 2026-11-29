import { HELD_CHECK } from '../keys.ts';

export type Charge = Readonly<{ check: number; start: number }>;

export function chargeOf(frames: unknown): Charge | null {
  if (!frames || typeof frames !== 'object') return null;
  let found: Charge | null = null;
  for (const [frame, script] of Object.entries(frames as Record<string, unknown>)) {
    const match = typeof script === 'string' ? HELD_CHECK.exec(script) : null;
    const check = Number(frame);
    if (!match || !Number.isFinite(check)) continue;
    if (found === null || check < found.check) found = { check, start: Number(match[1]) };
  }
  return found;
}
