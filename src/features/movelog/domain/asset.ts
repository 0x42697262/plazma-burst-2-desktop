import { STORED_RESULT } from '../constants.ts';
import { BLOB_URL_PROTOCOL, DATA_URL_PROTOCOL, DATA_URL_TYPE_END, DEVTOOLS_FRAME, LINE_BREAK, PATH_SEPARATOR, STACK_LOCATION } from '../keys.ts';

export type AssetPath = Readonly<{ path: string; hadQuery: boolean }>;
export type StackRules = Readonly<{ tapFile: string; appFolder: string }>;

const utf8 = new TextEncoder();

export function assetPathOf(url: string, base: string): AssetPath {
  let parsed: URL;
  let page: URL;
  try {
    parsed = new URL(url, base);
    page = new URL(base);
  } catch {
    return { path: '', hadQuery: false };
  }
  if (parsed.protocol === BLOB_URL_PROTOCOL) return { path: BLOB_URL_PROTOCOL, hadQuery: false };
  if (parsed.protocol === DATA_URL_PROTOCOL) return { path: DATA_URL_PROTOCOL + (DATA_URL_TYPE_END.exec(parsed.pathname)?.[1] ?? ''), hadQuery: false };
  const hadQuery = parsed.search !== '';
  const folder = page.pathname.slice(0, page.pathname.lastIndexOf(PATH_SEPARATOR) + 1);
  const isUnderPage = parsed.origin === page.origin && parsed.pathname.startsWith(folder);
  return { path: isUnderPage ? parsed.pathname.slice(folder.length) : parsed.origin + parsed.pathname, hadQuery };
}

export const delayOf = (timeout: unknown): number => (typeof timeout === 'number' ? Math.max(0, timeout | 0) : 0);

type Sized = Readonly<{ byteLength?: unknown; size?: unknown }>;

export function sizeOfValue(value: unknown): number | null {
  if (typeof value === 'string') return utf8.encode(value).length;
  if (typeof value !== 'object' || value === null) return null;
  const sized = value as Sized;
  if (typeof sized.byteLength === 'number') return sized.byteLength;
  return typeof sized.size === 'number' ? sized.size : null;
}

export function storedResultOf(value: unknown): number {
  if (value === undefined || value === null) return STORED_RESULT.none;
  if (typeof value === 'string') return STORED_RESULT.text;
  if (typeof value !== 'object') return STORED_RESULT.other;
  const sized = value as Sized;
  if (typeof sized.byteLength === 'number') return STORED_RESULT.bytes;
  return typeof sized.size === 'number' ? STORED_RESULT.blob : STORED_RESULT.other;
}

export function isAppStack(stack: string, { tapFile, appFolder }: StackRules): boolean {
  for (const line of stack.split(LINE_BREAK).slice(1)) {
    if (line.includes(tapFile)) continue;
    if (line.includes(DEVTOOLS_FRAME)) return true;
    if (!STACK_LOCATION.test(line)) continue;
    return line.includes(appFolder);
  }
  return false;
}
