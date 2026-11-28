import { CAPABILITY, FEATURE } from '#shared/features/keys.ts';
import { consoleFeatureOf } from '#console/feature-types.ts';
import { isCapabilityOn } from '#console/flags.ts';
import { MOVELOG_PARTS } from './capabilities.ts';
import { FLUSH_MS, TICK_ERRORS_SHOWN } from './constants.ts';
import { COMMAND } from './keys.ts';
import { HOOK_NAME } from './text.ts';
import { recorder } from './services/page-recorder.ts';

export { recorder };

const recording = (): boolean => isCapabilityOn(CAPABILITY.movelog.record);

export const movelogConsole = consoleFeatureOf(FEATURE.movelog, MOVELOG_PARTS, {
  shells: [{ name: COMMAND.name }],
  frame: [{ name: HOOK_NAME.frame, run: () => { if (recording()) recorder.frame(); } }],
  ticks: [{ name: HOOK_NAME.flush, everyMs: FLUSH_MS, errorsShown: TICK_ERRORS_SHOWN, run: () => { if (recording()) recorder.flush(); } }],
});
