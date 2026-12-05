import fs from 'node:fs';
import path from 'node:path';
import { PREVIOUS_SUFFIX } from './keys.ts';
import { TEXT } from './text.ts';

const isEmptyFolder = (folder: string): boolean => fs.existsSync(folder) && fs.lstatSync(folder).isDirectory() && fs.readdirSync(folder).length === 0;

export function installFolder({ staging, out, say }: { staging: string; out: string; say: (line: string) => void }): void {
  const previous = out + PREVIOUS_SUFFIX;
  if (isEmptyFolder(out)) {
    fs.rmdirSync(out);
  } else if (fs.existsSync(out)) {
    fs.rmSync(previous, { recursive: true, force: true });
    fs.renameSync(out, previous);
    say(TEXT.oldCopyMoved(path.basename(previous)));
  }
  fs.renameSync(staging, out);
}
