import { CONTENT_TYPE_BY_EXTENSION, MAX_MOD_BYTES } from '../constants.ts';
import { contentTypeOf, pickModFile, targetOf } from '../domain/targets.ts';
import type { ModRule } from '../domain/types.ts';
import { FALLBACK_CONTENT_TYPE } from '../keys.ts';
import type { ModFiles } from '../adapters/mod-files.ts';

export type ServedMod = Readonly<{ category: string; modFile: string; data: Uint8Array<ArrayBuffer>; contentType: string }>;
export type SkippedMod = Readonly<{ category: string; modFile: string; tooLarge: number }>;

export const isSkipped = (mod: ServedMod | SkippedMod): mod is SkippedMod => (mod as Partial<SkippedMod>).tooLarge !== undefined;

export function createModServer({ files, rules, maxBytes = MAX_MOD_BYTES }: { files: ModFiles; rules: readonly ModRule[]; maxBytes?: number }) {
  return async function serveMod(gamePath: string): Promise<ServedMod | SkippedMod | null> {
    const target = targetOf(gamePath, rules);
    if (!target) return null;
    const modFile = pickModFile(await files.entriesOf(target.category), target);
    if (!modFile) return null;
    const size = await files.sizeOf(target.category, modFile);
    if (size > maxBytes) return { category: target.category, modFile, tooLarge: maxBytes };
    return { category: target.category, modFile, data: await files.read(target.category, modFile), contentType: contentTypeOf(modFile, CONTENT_TYPE_BY_EXTENSION, FALLBACK_CONTENT_TYPE) };
  };
}
