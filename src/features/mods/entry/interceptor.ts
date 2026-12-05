import { HTTP_METHOD, NO_STORE, STATUS } from '#wrapper/http/keys.ts';
import type { Interceptor } from '#wrapper/feature-types.ts';
import { CACHE_HEADER, CONTENT_TYPE_HEADER, COUNT_SEPARATOR, NAME_SEPARATOR } from '../keys.ts';
import { TEXT } from '../text.ts';
import { BYTES_PER_MEGABYTE } from '../constants.ts';
import type { ModFiles } from '../adapters/mod-files.ts';
import { isSkipped, type createModServer } from '../services/serve-mod.ts';

export type ModsInterceptorDeps = Readonly<{
  host: string;
  gamePrefix: string;
  files: ModFiles;
  serveMod: ReturnType<typeof createModServer>;
  folderLabel: string;
  info: (message: string) => void;
  warn: (message: string) => void;
}>;

export function modsInterceptor({ host, gamePrefix, files, serveMod, folderLabel, info, warn }: ModsInterceptorDeps): Interceptor {
  const announced = new Set<string>();
  let isPrepared = false;

  async function prepare(): Promise<void> {
    isPrepared = true;
    try {
      if (!await files.ensureFolders()) return;
    } catch (error) {
      warn(TEXT.notCreated(folderLabel, (error as Error).message));
      return;
    }
    const counts = await files.countByCategory();
    const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
    const perCategory = Object.entries(counts).filter(([, count]) => count > 0).map(([category, count]) => category + COUNT_SEPARATOR + count).join(NAME_SEPARATOR);
    if (total > 0) info(TEXT.found(folderLabel, total, perCategory));
  }

  function gamePathOf(request: Request, url: URL): string | null {
    const isGameRequest = request.method === HTTP_METHOD.get && gamePrefix !== '' && url.hostname === host && url.pathname.startsWith(gamePrefix);
    if (!isGameRequest) return null;
    try {
      return decodeURIComponent(url.pathname.slice(gamePrefix.length));
    } catch {
      return null;
    }
  }

  return async (request, url) => {
    const gamePath = gamePathOf(request, url);
    if (gamePath === null) return null;
    if (!isPrepared) await prepare();
    try {
      const served = await serveMod(gamePath);
      if (!served) return null;
      const isFirstTime = !announced.has(gamePath);
      announced.add(gamePath);
      if (isSkipped(served)) {
        if (isFirstTime) warn(TEXT.tooLarge(served.category, served.modFile, served.tooLarge / BYTES_PER_MEGABYTE));
        return null;
      }
      if (isFirstTime) info(TEXT.served(served.category, gamePath, served.modFile));
      return new Response(served.data, { status: STATUS.ok, headers: { [CONTENT_TYPE_HEADER]: served.contentType, [CACHE_HEADER]: NO_STORE } });
    } catch (error) {
      warn(TEXT.notRead(gamePath, (error as Error).message));
      return null;
    }
  };
}
