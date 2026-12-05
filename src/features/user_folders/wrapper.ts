import type { Logger } from '#kernel/log/logger.ts';
import { makeFolder } from './adapters/folders.ts';
import { namesToCreate } from './domain/names.ts';
import { ensureFolders } from './services/ensure-folders.ts';

export type EnsureUserFolders = Readonly<{ root: string; listed: readonly string[] | undefined; isOn: boolean; log: Logger }>;

function ensure({ root, listed, isOn, log }: EnsureUserFolders): void {
  ensureFolders({ root, names: namesToCreate(isOn, listed), make: makeFolder, info: (message) => log.info(message), warn: (message) => log.warn(message) });
}

export const userFoldersPart = Object.freeze({ ensure });

export type UserFoldersPart = typeof userFoldersPart;
