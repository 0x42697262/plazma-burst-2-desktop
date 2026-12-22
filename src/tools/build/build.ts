import fs from 'node:fs/promises';
import path from 'node:path';
import * as esbuild from 'esbuild';
import { REPO_ROOT, PAGE_BUNDLE_DIR, WRAPPER_BUNDLE_DIR } from '#kernel/config/paths.ts';
import { EDITION } from '#shared/editions/constants.ts';
import type { Edition, EditionDefaults } from '#shared/editions/types.ts';
import { CAPABILITY, FEATURE, type FeatureId } from '#shared/features/keys.ts';
import { editionPlugin, packagedRootPlugin } from './edition-plugin.ts';
import { obfuscateOutputs } from './obfuscate.ts';
import {
  LAUNCHER_DIST_DIR, LAUNCHER_PRELOAD_SOURCE, LAUNCHER_SCRIPT_SOURCE, LAUNCHER_SOURCE_DIR, LAUNCHER_STATIC_FILES,
} from '#features/server_list/paths.ts';
import { RUNTIME_BUNDLE, RUNTIME_SOURCE } from '#features/hooks/paths.ts';
import { REPLAY_TAP_FILE, REPLAY_TAP_SOURCE } from '#features/movelog/paths.ts';
import { CLIENT_DIST_DIR, CLIENT_SCRIPT_SOURCE, CLIENT_SOURCE_DIR } from '#features/remote_play/paths.ts';
import { CLIENT_SCRIPT_FILE, CLIENT_STATIC_FILES } from '#features/remote_play/keys.ts';
import { BROWSER_TARGET, BYTECODE_LOADER_ENTRY, CHUNK_NAMES, ELECTRON_MODULE, PAGE_ENTRIES, WRAPPER_BUNDLE_FILE, WRAPPER_ENTRY, WRAPPER_TARGET, LAUNCHER_PRELOAD_FILE, LAUNCHER_SCRIPT_FILE, NODE_TARGET } from './constants.ts';


const shared: esbuild.BuildOptions = { bundle: true, sourcemap: 'linked', legalComments: 'none', logLevel: 'warning' };

export const hasFeature = (edition: Edition, id: FeatureId): boolean => edition.features === null || edition.features.includes(id);

const pageEntriesOf = (edition: Edition): Record<string, string> => {
  const entries: Record<string, string> = { page: path.join(REPO_ROOT, PAGE_ENTRIES.page) };
  if (hasFeature(edition, FEATURE.devConsole)) entries.console = path.join(REPO_ROOT, PAGE_ENTRIES.console);
  return entries;
};

export const pageBuildOptions = (outdir: string = PAGE_BUNDLE_DIR, edition: Edition = EDITION): esbuild.BuildOptions => ({
  ...shared,
  plugins: [editionPlugin(edition)],
  entryPoints: pageEntriesOf(edition),
  outdir,
  splitting: true,
  chunkNames: CHUNK_NAMES,
  format: 'esm',
  platform: 'browser',
  target: BROWSER_TARGET,
});

export const launcherPageOptions = (outDir: string = LAUNCHER_DIST_DIR): esbuild.BuildOptions => ({
  ...shared,
  entryPoints: [LAUNCHER_SCRIPT_SOURCE],
  outfile: path.join(outDir, LAUNCHER_SCRIPT_FILE),
  format: 'iife',
  platform: 'browser',
  target: BROWSER_TARGET,
});

export const launcherPreloadOptions = (outDir: string = LAUNCHER_DIST_DIR): esbuild.BuildOptions => ({
  ...shared,
  entryPoints: [LAUNCHER_PRELOAD_SOURCE],
  outfile: path.join(outDir, LAUNCHER_PRELOAD_FILE),
  format: 'cjs',
  platform: 'node',
  target: NODE_TARGET,
  external: [ELECTRON_MODULE],
});

async function copyLauncherStatic(outDir: string): Promise<void> {
  await fs.mkdir(outDir, { recursive: true });
  for (const name of LAUNCHER_STATIC_FILES) await fs.copyFile(path.join(LAUNCHER_SOURCE_DIR, name), path.join(outDir, name));
}

export const remoteClientOptions = (outDir: string = CLIENT_DIST_DIR): esbuild.BuildOptions => ({
  ...shared,
  sourcemap: false,
  entryPoints: [CLIENT_SCRIPT_SOURCE],
  outfile: path.join(outDir, CLIENT_SCRIPT_FILE),
  format: 'iife',
  platform: 'browser',
  target: BROWSER_TARGET,
});

async function copyRemoteClientStatic(outDir: string): Promise<void> {
  await fs.mkdir(outDir, { recursive: true });
  for (const name of CLIENT_STATIC_FILES) await fs.copyFile(path.join(CLIENT_SOURCE_DIR, name), path.join(outDir, name));
}

export async function buildRemoteClient(outDir: string = CLIENT_DIST_DIR): Promise<string> {
  await Promise.all([esbuild.build(remoteClientOptions(outDir)), copyRemoteClientStatic(outDir)]);
  return outDir;
}

export const hooksRuntimeOptions = (outfile: string = RUNTIME_BUNDLE): esbuild.BuildOptions => ({
  ...shared,
  sourcemap: false,
  entryPoints: [RUNTIME_SOURCE],
  outfile,
  format: 'cjs',
  platform: 'neutral',
  target: BROWSER_TARGET,
});

export async function buildHooksRuntime(outfile: string = RUNTIME_BUNDLE): Promise<string> {
  await esbuild.build(hooksRuntimeOptions(outfile));
  return outfile;
}

const hasCapability = (edition: Edition, feature: FeatureId, id: string): boolean => hasFeature(edition, feature) && (!edition.capabilities || edition.capabilities.includes(id));

export const replayTapOptions = (outdir: string = PAGE_BUNDLE_DIR): esbuild.BuildOptions => ({
  ...shared,
  entryPoints: [REPLAY_TAP_SOURCE],
  outfile: path.join(outdir, REPLAY_TAP_FILE),
  format: 'iife',
  platform: 'browser',
  target: BROWSER_TARGET,
});

export async function buildPage(outdir: string = PAGE_BUNDLE_DIR, edition: Edition = EDITION): Promise<string> {
  await fs.rm(outdir, { recursive: true, force: true });
  await esbuild.build(pageBuildOptions(outdir, edition));
  if (hasCapability(edition, FEATURE.movelog, CAPABILITY.movelog.replay)) await esbuild.build(replayTapOptions(outdir));
  return outdir;
}

export async function buildLauncher(outDir: string = LAUNCHER_DIST_DIR): Promise<string> {
  await Promise.all([esbuild.build(launcherPageOptions(outDir)), esbuild.build(launcherPreloadOptions(outDir)), copyLauncherStatic(outDir)]);
  return outDir;
}

export const wrapperBuildOptions = (outfile: string = path.join(WRAPPER_BUNDLE_DIR, WRAPPER_BUNDLE_FILE), edition: Edition = EDITION, defaults?: EditionDefaults): esbuild.BuildOptions => ({
  ...shared,
  plugins: [editionPlugin(edition, defaults), packagedRootPlugin(edition)],
  entryPoints: [path.join(REPO_ROOT, WRAPPER_ENTRY)],
  outfile,
  format: 'cjs',
  platform: 'node',
  target: WRAPPER_TARGET,
  external: [ELECTRON_MODULE],
});

export async function buildBytecodeLoader(outfile: string = path.join(WRAPPER_BUNDLE_DIR, WRAPPER_BUNDLE_FILE)): Promise<string> {
  await esbuild.build({ ...shared, entryPoints: [path.join(REPO_ROOT, BYTECODE_LOADER_ENTRY)], outfile, format: 'cjs', platform: 'node', target: WRAPPER_TARGET, sourcemap: false });
  return outfile;
}

export async function buildWrapperBundle(outfile: string = path.join(WRAPPER_BUNDLE_DIR, WRAPPER_BUNDLE_FILE), edition: Edition = EDITION, defaults?: EditionDefaults): Promise<string> {
  await esbuild.build(wrapperBuildOptions(outfile, edition, defaults));
  return outfile;
}

export type BuildOptions = Readonly<{ obfuscate: boolean }>;
export type BuildResult = Readonly<{ outputs: string[]; obfuscated: string[] }>;

export async function buildAll(edition: Edition = EDITION, defaults?: EditionDefaults, options: BuildOptions = { obfuscate: false }): Promise<BuildResult> {
  const wrapperBundle = path.join(WRAPPER_BUNDLE_DIR, WRAPPER_BUNDLE_FILE);
  const builds = [buildPage(PAGE_BUNDLE_DIR, edition), buildWrapperBundle(wrapperBundle, edition, defaults)];
  if (hasFeature(edition, FEATURE.serverList)) builds.push(buildLauncher());
  if (hasFeature(edition, FEATURE.hooks)) builds.push(buildHooksRuntime());
  if (hasFeature(edition, FEATURE.remotePlay)) builds.push(buildRemoteClient());
  const outputs = await Promise.all(builds);
  const obfuscated = options.obfuscate ? await obfuscateOutputs(outputs, [PAGE_BUNDLE_DIR], [wrapperBundle]) : [];
  return { outputs, obfuscated };
}

export async function watchAll(): Promise<esbuild.BuildContext[]> {
  const contexts = await Promise.all([pageBuildOptions(), launcherPageOptions(), launcherPreloadOptions(), hooksRuntimeOptions(), remoteClientOptions()].map((options) => esbuild.context(options)));
  await copyLauncherStatic(LAUNCHER_DIST_DIR);
  await copyRemoteClientStatic(CLIENT_DIST_DIR);
  await Promise.all(contexts.map((context) => context.watch()));
  return contexts;
}
