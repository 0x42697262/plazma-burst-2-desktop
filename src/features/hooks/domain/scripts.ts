import path from 'node:path';
import { ABSOLUTE_SCRIPT_PATH, BARE_SCRIPT_REFERENCE, HOOK_EXTENSION, MODULE_SCRIPT_REFERENCE, SCRIPT_SOURCE, SCRIPT_URL_SUFFIX, UNSAFE_SCRIPT_PATH } from '../keys.ts';
import { SCRIPT_CONTROL_CODE_MAX } from '../constants.ts';

export function localPath(reference: string): string | null {
  const raw = reference.trim().split(SCRIPT_URL_SUFFIX, 1)[0] ?? '';
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return null;
  }
  if (!decoded || ABSOLUTE_SCRIPT_PATH.test(decoded) || UNSAFE_SCRIPT_PATH.test(decoded) || Array.from(decoded).some((char) => char.charCodeAt(0) <= SCRIPT_CONTROL_CODE_MAX)) return null;
  const relative = path.posix.normalize(decoded);
  if (ABSOLUTE_SCRIPT_PATH.test(relative) || UNSAFE_SCRIPT_PATH.test(relative)) return null;
  return relative;
}

export function scriptPath(reference: string): string | null {
  const relative = localPath(reference);
  return relative?.endsWith(HOOK_EXTENSION) ? relative : null;
}

const pathsOf = (references: readonly unknown[]): string[] => [...new Set(references.flatMap((reference) => {
  const relative = typeof reference === 'string' ? scriptPath(reference) : null;
  return relative ? [relative] : [];
}))];

export function listScripts(html: string): string[] {
  return pathsOf([...html.matchAll(SCRIPT_SOURCE)].map((match) => match[1] ?? match[2] ?? match[3]));
}

type ScriptsManifest = { strings?: Record<string, unknown>; order?: unknown; flash?: unknown };

export function listManifestScripts(rawManifest: string): string[] {
  try {
    const parsed = JSON.parse(rawManifest) as ScriptsManifest | null;
    if (!parsed || typeof parsed !== 'object') return [];
    const strings: unknown[] = parsed.strings && typeof parsed.strings === 'object' ? Object.values(parsed.strings) : [];
    const order: unknown[] = Array.isArray(parsed.order) ? parsed.order as unknown[] : [];
    return pathsOf([...strings, ...order, parsed.flash]);
  } catch {
    return [];
  }
}

export function listModuleScripts(source: string, owner: string): string[] {
  const folder = path.posix.dirname(owner);
  const relativeToOwner = [...source.matchAll(MODULE_SCRIPT_REFERENCE)].map((match) => path.posix.join(folder, match[1] ?? ''));
  const relativeToGame = [...source.matchAll(BARE_SCRIPT_REFERENCE)].map((match) => match[1] ?? '');
  return pathsOf([...relativeToOwner, ...relativeToGame]);
}
