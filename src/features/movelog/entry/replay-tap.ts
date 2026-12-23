import { installReplayTap } from '../adapters/replay-tap.ts';
import { installInputCapture } from '../adapters/input-capture.ts';
import { SEED_QUERY } from '../keys.ts';

const script = document.currentScript as HTMLScriptElement | null;
const seedText = script ? new URL(script.src, location.href).searchParams.get(SEED_QUERY) : null;
const seed = Number(seedText);

const tap = installReplayTap({ date: Date, performance, math: Math }, Number.isSafeInteger(seed) ? seed : 0);
installInputCapture({ window, document }, tap);
