import path from 'node:path';
import { FEATURE } from '#shared/features/keys.ts';
import type { WrapperDeps, WrapperFeature } from '#wrapper/feature-types.ts';
import { MOD_CATEGORIES, MOD_RULES } from './constants.ts';
import { createModFiles } from './adapters/mod-files.ts';
import { modsInterceptor } from './entry/interceptor.ts';
import { MODS_DIR } from './paths.ts';
import { createModServer } from './services/serve-mod.ts';

export const modsWrapper = (deps: WrapperDeps, dir: string = MODS_DIR): WrapperFeature => {
  const files = createModFiles({ dir, categories: MOD_CATEGORIES });
  const serveMod = createModServer({ files, rules: MOD_RULES });
  return Object.freeze({
    id: FEATURE.mods,
    interceptors: [modsInterceptor({
      host: deps.host,
      gamePrefix: deps.gamePrefix,
      files,
      serveMod,
      folderLabel: path.relative(deps.repoRoot, dir),
      info: (message) => deps.log.info(message),
      warn: (message) => deps.log.warn(message),
    })],
  });
};
