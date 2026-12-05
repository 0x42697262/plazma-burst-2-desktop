import fs from 'node:fs';
import path from 'node:path';
import { MANIFEST_FILE, PARENT_FOLDER, TEXT_ENCODING } from '../keys.ts';
import { listManifestScripts, listModuleScripts, listScripts } from '../domain/scripts.ts';

function readManifestScripts(gameDir: string): string[] {
  try {
    return listManifestScripts(fs.readFileSync(path.join(gameDir, MANIFEST_FILE), TEXT_ENCODING));
  } catch {
    return [];
  }
}

export function localFile(root: string, relative: string): string | null {
  try {
    const file = fs.realpathSync(path.resolve(root, relative));
    const inside = path.relative(root, file);
    if (!inside || path.isAbsolute(inside) || inside.split(path.sep)[0] === PARENT_FOLDER) return null;
    return file;
  } catch {
    return null;
  }
}

function localScript(root: string, relative: string): string | null {
  try {
    const file = localFile(root, relative);
    return file ? fs.readFileSync(file, TEXT_ENCODING) : null;
  } catch {
    return null;
  }
}

export function readScriptSources(gameDir: string, html: string): Map<string, string> {
  const root = fs.realpathSync(gameDir);
  const queue = [...listScripts(html), ...readManifestScripts(root)];
  const originals = new Map<string, string>();
  const visited = new Set<string>();
  for (const relative of queue) {
    if (visited.has(relative)) continue;
    visited.add(relative);
    const source = localScript(root, relative);
    if (source === null) continue;
    originals.set(relative, source);
    for (const imported of listModuleScripts(source, relative)) if (!visited.has(imported)) queue.push(imported);
  }
  return originals;
}
