import { setTimeout as delay } from 'node:timers/promises';
import { WRAPPER_TEXT } from '../text.ts';
import { copiedValuesOf, type CopiedValue, type CopyRules } from '../domain/copy-in.ts';

export type EmptiableSession = Readonly<{ clearStorageData(): Promise<void>; clearCache(): Promise<void> }>;
export type ReaderWindow = Readonly<{
  loadURL(url: string): Promise<void>;
  webContents: Readonly<{ executeJavaScript(code: string): Promise<unknown> }>;
  isDestroyed(): boolean;
  destroy(): void;
}>;
export type FreshSessionDeps = Readonly<{
  session: EmptiableSession;
  openReader: () => ReaderWindow;
  readerUrl: string;
  readScript: string;
  rules: CopyRules;
  timeoutMs: number;
}>;
export type FreshPageLoad = Readonly<{ load: number; copied: readonly CopiedValue[]; problem: string | null }>;

async function withTimeout<Value>(work: Promise<Value>, timeoutMs: number): Promise<Value> {
  const abort = new AbortController();
  const timeout = delay(timeoutMs, null, { signal: abort.signal }).then(() => { throw new Error(WRAPPER_TEXT.readTimedOut(timeoutMs)); });
  try {
    return await Promise.race([work, timeout]);
  } finally {
    abort.abort();
    timeout.catch(() => undefined);
  }
}

export function createFreshSession({ session, openReader, readerUrl, readScript, rules, timeoutMs }: FreshSessionDeps) {
  let loads = 0;

  async function readNormalSession(): Promise<unknown> {
    const reader = openReader();
    try {
      return await withTimeout((async () => {
        await reader.loadURL(readerUrl);
        return reader.webContents.executeJavaScript(readScript);
      })(), timeoutMs);
    } finally {
      if (!reader.isDestroyed()) reader.destroy();
    }
  }

  async function beforePageLoad(): Promise<FreshPageLoad> {
    loads++;
    try {
      await session.clearStorageData();
      await session.clearCache();
      return { load: loads, copied: copiedValuesOf(await readNormalSession(), rules), problem: null };
    } catch (error) {
      return { load: loads, copied: [], problem: (error as Error).message };
    }
  }

  return Object.freeze({ beforePageLoad });
}

export type FreshSessionState = ReturnType<typeof createFreshSession>;
