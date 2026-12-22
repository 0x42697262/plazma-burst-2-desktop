import { ROUTE, withQuery } from '#shared/contract/routes.ts';
import { HTTP_METHOD, NO_STORE_CACHE } from '#shared/contract/keys.ts';
import { CONTENT_TYPE_HEADER, OCTET_STREAM, PAGE_HIDE_EVENT, QUERY } from '../keys.ts';
import type { ChunkSink } from '../services/recorder.ts';
import type { ReplaySummary } from '../domain/summary.ts';

export type RecordingEntry = Readonly<{
  file: string; size: number; mapId: string; durationMs: number; players: number; frames: number; ended: boolean; truncated: boolean; active: boolean; problem: string | null;
}>;
export type PlayerInfo = Readonly<{ slot: number; loginHash: string; team: number; isLocal: boolean; afterFrame: number }>;
export type GapInfo = Readonly<{ after: number; missing: number; ms: number }>;
export type RecordingInfo = Readonly<{
  file: string; bytes: number; version: number;
  header: Readonly<{ gameBuild: string; mapId: string; matchId: string; role: number; ranked: boolean; startTime: number; localSlot: number; filter: string; presentFields: number }> | null;
  frames: number; firstFrame: number | null; lastFrame: number | null; durationMs: number; records: number;
  players: readonly PlayerInfo[]; gaps: readonly GapInfo[]; eventCounts: Readonly<Record<string, number>>;
  marks: readonly Readonly<{ frame: number; label: string }>[]; ended: boolean; truncated: boolean;
  replay: ReplaySummary | null;
}>;

const NO_STORE: RequestInit = { cache: NO_STORE_CACHE };

async function okOrThrow(response: Response): Promise<Response> {
  if (!response.ok) throw new Error(await response.text());
  return response;
}

const appendUrl = (recording: string, mapId: string): string => withQuery(ROUTE.movelogAppend, { [QUERY.recording]: recording, [QUERY.map]: mapId });
const bodyOf = (body: Uint8Array): ArrayBuffer => body.slice().buffer;

export const wrapperChunkSink: ChunkSink = {
  async send(recording, mapId, body) {
    const response = await okOrThrow(await fetch(appendUrl(recording, mapId), { method: HTTP_METHOD.post, headers: { [CONTENT_TYPE_HEADER]: OCTET_STREAM }, body: bodyOf(body) }));
    return await response.json() as { file: string };
  },
  beacon(recording, mapId, body) {
    const canBeacon = typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function';
    if (!canBeacon) return false;
    return navigator.sendBeacon(appendUrl(recording, mapId), new Blob([bodyOf(body)], { type: OCTET_STREAM }));
  },
};

export async function listRecordings(): Promise<RecordingEntry[]> {
  return await (await okOrThrow(await fetch(ROUTE.movelogList, NO_STORE))).json() as RecordingEntry[];
}

export async function recordingInfo(file: string): Promise<RecordingInfo> {
  return await (await okOrThrow(await fetch(withQuery(ROUTE.movelogInfo, { [QUERY.file]: file }), NO_STORE))).json() as RecordingInfo;
}

export async function dumpRecording(file: string, slot: number | null, limit: number | null): Promise<string> {
  const query: Record<string, string> = { [QUERY.file]: file };
  if (slot !== null) query[QUERY.slot] = String(slot);
  if (limit !== null) query[QUERY.limit] = String(limit);
  return (await okOrThrow(await fetch(withQuery(ROUTE.movelogDump, query), NO_STORE))).text();
}

export async function deleteRecording(file: string): Promise<void> {
  await okOrThrow(await fetch(withQuery(ROUTE.movelogDelete, { [QUERY.file]: file }), { method: HTTP_METHOD.post }));
}

export function onPageHide(handler: () => void): void {
  try {
    const canListen = typeof window !== 'undefined' && typeof EventTarget !== 'undefined';
    if (canListen) EventTarget.prototype.addEventListener.call(window, PAGE_HIDE_EVENT, handler);
  } catch {
    return;
  }
}
