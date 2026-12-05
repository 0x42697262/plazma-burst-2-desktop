import path from 'node:path';
import { TEXT } from '../text.ts';

export type EnsureFolders = Readonly<{
  root: string;
  names: readonly string[];
  make: (folder: string) => boolean;
  info: (message: string) => void;
  warn: (message: string) => void;
}>;

export function ensureFolders({ root, names, make, info, warn }: EnsureFolders): void {
  const created: string[] = [];
  for (const name of names) {
    try {
      if (make(path.join(root, name))) created.push(name);
    } catch (error) {
      warn(TEXT.notCreated(path.join(root, name), (error as Error).message));
    }
  }
  if (created.length) info(TEXT.created(root, created));
}
