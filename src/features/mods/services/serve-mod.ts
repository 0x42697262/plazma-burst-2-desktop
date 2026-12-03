import { CONTENT_TYPE_BY_EXTENSION } from '../constants.ts';
import { contentTypeOf, pickModFile, targetOf } from '../domain/targets.ts';
import type { ModRule } from '../domain/types.ts';
import { FALLBACK_CONTENT_TYPE } from '../keys.ts';
import type { ModFiles } from '../adapters/mod-files.ts';

export type ServedMod = Readonly<{ category: string; modFile: string; data: Buffer; contentType: string }>;

export function createModServer({ files, rules }: { files: ModFiles; rules: readonly ModRule[] }) {
  return async function serveMod(gamePath: string): Promise<ServedMod | null> {
    const target = targetOf(gamePath, rules);
    if (!target) return null;
    const modFile = pickModFile(await files.entriesOf(target.category), target);
    if (!modFile) return null;
    return { category: target.category, modFile, data: await files.read(target.category, modFile), contentType: contentTypeOf(modFile, CONTENT_TYPE_BY_EXTENSION, FALLBACK_CONTENT_TYPE) };
  };
}
