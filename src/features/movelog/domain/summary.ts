import { EVENT_TAG } from '../constants.ts';
import type { Header } from './format.ts';
import type { ParsedLog } from './reader.ts';
import { hexOf } from './login-hash.ts';

export type Gap = Readonly<{ after: number; missing: number; ms: number }>;
export type Mark = Readonly<{ frame: number; label: string }>;
export type LogSummary = Readonly<{
  version: number;
  header: Header | null;
  bytes: number;
  frames: number;
  firstFrame: number | null;
  lastFrame: number | null;
  durationMs: number;
  records: number;
  slots: readonly number[];
  playerChunks: number;
  gaps: readonly Gap[];
  eventCounts: Readonly<Record<number, number>>;
  marks: readonly Mark[];
  ended: boolean;
  truncated: boolean;
}>;

export function summarize(log: ParsedLog): LogSummary {
  const gaps: Gap[] = [];
  let records = 0;
  log.frames.forEach((frame, index) => {
    records += frame.records.length;
    const previous = log.frames[index - 1];
    if (previous && frame.frame > previous.frame + 1) gaps.push({ after: previous.frame, missing: frame.frame - previous.frame - 1, ms: frame.time - previous.time });
  });
  const eventCounts: Record<number, number> = {};
  for (const event of log.events) eventCounts[event.tag] = (eventCounts[event.tag] ?? 0) + 1;
  const first = log.frames[0];
  const last = log.frames.at(-1);
  return {
    version: log.version,
    header: log.header,
    bytes: log.bytes,
    frames: log.frames.length,
    firstFrame: first?.frame ?? null,
    lastFrame: last?.frame ?? null,
    durationMs: last?.time ?? 0,
    records,
    slots: [...new Set(log.players.map((player) => player.slot))].sort((first, second) => first - second),
    playerChunks: log.players.length,
    gaps,
    eventCounts,
    marks: log.events.filter((event) => event.tag === EVENT_TAG.mark).map((event) => ({ frame: event.frame, label: event.label ?? '' })),
    ended: log.events.some((event) => event.tag === EVENT_TAG.end),
    truncated: log.truncated,
  };
}

export function infoOf(file: string, log: ParsedLog) {
  return {
    file,
    ...summarize(log),
    players: log.players.map((player) => ({ slot: player.slot, loginHash: hexOf(player.loginHash), team: player.team, isLocal: player.isLocal, afterFrame: player.afterFrame })),
  };
}
