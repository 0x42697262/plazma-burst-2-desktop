import { CAPABILITY, FEATURE } from '#shared/features/keys.ts';
import type { WrapperDeps, WrapperFeature } from '#wrapper/feature-types.ts';
import { createRecordingFiles } from './adapters/recording-files.ts';
import { mlRoutes } from './entry/routes.ts';
import { ML_DIR } from './paths.ts';

export function mlWrapper(deps: WrapperDeps): WrapperFeature {
  return Object.freeze({
    id: FEATURE.ml,
    routes: mlRoutes({ files: createRecordingFiles({ dir: ML_DIR }), log: deps.log, record: deps.isCapabilityOn(CAPABILITY.ml.record), read: deps.isCapabilityOn(CAPABILITY.ml.files) }),
  });
}
