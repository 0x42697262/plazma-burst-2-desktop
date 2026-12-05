import fs from 'node:fs';

export function makeFolder(folder: string): boolean {
  if (fs.existsSync(folder)) return false;
  fs.mkdirSync(folder, { recursive: true });
  return true;
}
