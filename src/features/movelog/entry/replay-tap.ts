import { installReplayTap } from '../adapters/replay-tap.ts';
import { SEED_QUERY } from '../keys.ts';

const script = document.currentScript as HTMLScriptElement | null;
const seedText = script ? new URL(script.src, location.href).searchParams.get(SEED_QUERY) : null;
const seed = Number(seedText);

installReplayTap({ date: Date, performance, math: Math }, Number.isSafeInteger(seed) ? seed : 0);
