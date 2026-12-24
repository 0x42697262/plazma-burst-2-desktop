import { ROUTE_NAME } from '#shared/contract/keys.ts';
import { HTTP_METHOD, STATUS } from '#wrapper/http/keys.ts';
import { errorResponse, jsonResponse, notFound, textResponse } from '#wrapper/http/responses.ts';
import { typedResponse } from '#wrapper/platform/responses.ts';
import { HTML_TYPE } from '#wrapper/platform/keys.ts';
import { StatusError } from '#wrapper/http/status-error.ts';
import type { DevRoute, RequestContext } from '#wrapper/feature-types.ts';
import type { Logger } from '#kernel/log/logger.ts';
import { LOG_LEVEL } from '#kernel/log/constants.ts';
import { DUMP_LIMIT_DEFAULT, DUMP_LIMIT_MAX } from '../constants.ts';
import { MOVELOG_EVENT } from '../events.ts';
import { BLANK_PAGE, LINE_BREAK, QUERY, SLOT_WORD } from '../keys.ts';
import { FILE_TEXT, ROUTE_TEXT } from '../text.ts';
import { dumpLines } from '../domain/dump.ts';
import { infoOf } from '../domain/summary.ts';
import type { RecordingFiles } from '../adapters/recording-files.ts';

export type MovelogRouteDeps = Readonly<{ files: RecordingFiles; log: Logger; record?: boolean; read?: boolean; replay?: boolean }>;

type Handler = (request: Request, url: URL) => Promise<Response>;

const failure = (error: unknown): Response => errorResponse((error as Error).message, error instanceof StatusError ? error.status : STATUS.serverError);

const numberQuery = (url: URL, name: string): number | null => {
  const text = url.searchParams.get(name);
  return text !== null && SLOT_WORD.test(text) ? Number(text) : null;
};

const localOnly = (handle: Handler) => async (request: Request, url: URL, context: RequestContext): Promise<Response> => {
  if (context.remote) return errorResponse(ROUTE_TEXT.notAvailable, STATUS.forbidden);
  try {
    return await handle(request, url);
  } catch (error) {
    return failure(error);
  }
};

export function movelogRoutes({ files, log, record = true, read = true, replay = false }: MovelogRouteDeps): DevRoute[] {
  const fileOf = (url: URL): string => url.searchParams.get(QUERY.file) ?? '';

  async function append(request: Request, url: URL): Promise<Response> {
    if (request.method !== HTTP_METHOD.post) return notFound();
    const bytes = new Uint8Array(await request.arrayBuffer());
    try {
      const file = await files.append(url.searchParams.get(QUERY.recording) ?? '', url.searchParams.get(QUERY.map) ?? '', bytes);
      return jsonResponse({ file });
    } catch (error) {
      if (!(error instanceof StatusError)) log.event(LOG_LEVEL.warn, MOVELOG_EVENT.writeFailed, { message: FILE_TEXT.writeFailed((error as Error).message) });
      throw error;
    }
  }

  const list: Handler = async () => jsonResponse(await files.list());

  const info: Handler = async (_request, url) => {
    const file = fileOf(url);
    return jsonResponse(infoOf(file, await files.read(file)));
  };

  const dump: Handler = async (_request, url) => {
    const file = fileOf(url);
    const limit = Math.min(numberQuery(url, QUERY.limit) ?? DUMP_LIMIT_DEFAULT, DUMP_LIMIT_MAX);
    return textResponse(dumpLines(file, await files.read(file), { slot: numberQuery(url, QUERY.slot), limit }).join(LINE_BREAK));
  };

  const remove: Handler = async (request, url) => {
    if (request.method !== HTTP_METHOD.post) return notFound();
    const file = fileOf(url);
    await files.remove(file);
    return jsonResponse({ deleted: file });
  };

  const recordRoutes: DevRoute[] = [{ name: ROUTE_NAME.movelogAppend, handle: localOnly(append) }];
  const readRoutes: DevRoute[] = [
    { name: ROUTE_NAME.movelogList, handle: localOnly(list) },
    { name: ROUTE_NAME.movelogInfo, handle: localOnly(info) },
    { name: ROUTE_NAME.movelogDump, handle: localOnly(dump) },
    { name: ROUTE_NAME.movelogDelete, handle: localOnly(remove) },
  ];
  const blank: Handler = () => Promise.resolve(typedResponse(BLANK_PAGE, HTML_TYPE, false));
  const replayRoutes: DevRoute[] = [{ name: ROUTE_NAME.movelogBlank, handle: localOnly(blank) }];
  return [...(record ? recordRoutes : []), ...(read ? readRoutes : []), ...(replay ? replayRoutes : [])];
}
