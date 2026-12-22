import path from 'node:path';
import { REPO_ROOT } from '#kernel/config/paths.ts';

export { MOVELOG_DIR } from '#kernel/config/paths.ts';
export const REPLAY_TAP_FILE = 'replay-tap.js';
export const REPLAY_TAP_SOURCE = path.join(REPO_ROOT, 'src', 'features', 'movelog', 'entry', 'replay-tap.ts');
