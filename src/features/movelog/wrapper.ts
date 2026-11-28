import { CAPABILITY, FEATURE } from '#shared/features/keys.ts';
import type { WrapperDeps, WrapperFeature } from '#wrapper/feature-types.ts';
import { createRecordingFiles } from './adapters/recording-files.ts';
import { movelogRoutes } from './entry/routes.ts';
import { MOVELOG_DIR } from './paths.ts';

export function movelogWrapper(deps: WrapperDeps): WrapperFeature {
  return Object.freeze({
    id: FEATURE.movelog,
    routes: movelogRoutes({ files: createRecordingFiles({ dir: MOVELOG_DIR }), log: deps.log, record: deps.isCapabilityOn(CAPABILITY.movelog.record), read: deps.isCapabilityOn(CAPABILITY.movelog.files) }),
  });
}
