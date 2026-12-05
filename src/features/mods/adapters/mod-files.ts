import fs from 'node:fs/promises';
import path from 'node:path';
import { HIDDEN_FILE_PREFIX } from '../keys.ts';

export type ModFiles = ReturnType<typeof createModFiles>;

export function createModFiles({ dir, categories }: { dir: string; categories: readonly string[] }) {
  const folderOf = (category: string): string => path.join(dir, category);

  async function ensureFolders(): Promise<boolean> {
    const hasRoot = await fs.stat(dir).then((stats) => stats.isDirectory(), () => false);
    if (!hasRoot) return false;
    for (const category of categories) await fs.mkdir(folderOf(category), { recursive: true });
    return true;
  }

  async function entriesOf(category: string): Promise<string[]> {
    try {
      const entries = await fs.readdir(folderOf(category), { withFileTypes: true });
      return entries.filter((entry) => entry.isFile()).map((entry) => entry.name);
    } catch {
      return [];
    }
  }

  async function read(category: string, entry: string): Promise<Uint8Array<ArrayBuffer>> {
    return fs.readFile(path.join(folderOf(category), entry));
  }

  async function sizeOf(category: string, entry: string): Promise<number> {
    return (await fs.stat(path.join(folderOf(category), entry))).size;
  }

  async function countByCategory(): Promise<Readonly<Record<string, number>>> {
    const counts: Record<string, number> = {};
    for (const category of categories) counts[category] = (await entriesOf(category)).filter((entry) => !entry.startsWith(HIDDEN_FILE_PREFIX)).length;
    return counts;
  }

  return { dir, ensureFolders, entriesOf, read, sizeOf, countByCategory };
}
