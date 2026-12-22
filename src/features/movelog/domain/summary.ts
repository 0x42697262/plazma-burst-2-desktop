import { EVENT_TAG, STREAM_FLAG_BIT, STREAM_KIND } from '../constants.ts';
import { hasBit, type Header, type ReplayHeader } from './format.ts';
import type { ParsedLog } from './reader.ts';
import { hexOf } from './login-hash.ts';

export type Gap = Readonly<{ after: number; missing: number; ms: number }>;
export type Mark = Readonly<{ frame: number; label: string }>;
export type StreamCounts = {
  chunks: number; dateReads: number; performanceReads: number; gameRandomCalls: number; toolRandomCalls: number; commands: number; messages: number; messageBytes: number; restarts: number;
  firstDate: number | null; lastDate: number | null;
};
export type ReplaySummary = Readonly<ReplayHeader & { stream: StreamCounts; commands: readonly Mark[] }>;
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
  replay: ReplaySummary | null;
  ended: boolean;
  truncated: boolean;
}>;

const textBytes = new TextEncoder();

export function streamCountsOf(log: ParsedLog): StreamCounts {
  const counts: StreamCounts = { chunks: log.streams.length, dateReads: 0, performanceReads: 0, gameRandomCalls: 0, toolRandomCalls: 0, commands: 0, messages: 0, messageBytes: 0, restarts: 0, firstDate: null, lastDate: null };
  for (const stream of log.streams) {
    if (hasBit(stream.flags, STREAM_FLAG_BIT.restart)) counts.restarts++;
    for (const entry of stream.entries) {
      if (entry.kind === STREAM_KIND.date) {
        counts.dateReads++;
        counts.firstDate ??= entry.value;
        counts.lastDate = entry.value;
      } else if (entry.kind === STREAM_KIND.performance) counts.performanceReads++;
      else if (entry.kind === STREAM_KIND.random) counts.gameRandomCalls += entry.count;
      else if (entry.kind === STREAM_KIND.toolRandom) counts.toolRandomCalls += entry.count;
      else if (entry.kind === STREAM_KIND.command) counts.commands++;
      else {
        counts.messages++;
        counts.messageBytes += textBytes.encode(entry.text).length;
      }
    }
  }
  return counts;
}

const replaySummaryOf = (log: ParsedLog): ReplaySummary | null => (log.replay ? {
  ...log.replay,
  stream: streamCountsOf(log),
  commands: log.events.filter((event) => event.tag === EVENT_TAG.command).map((event) => ({ frame: event.frame, label: event.label ?? '' })),
} : null);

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
    replay: replaySummaryOf(log),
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
