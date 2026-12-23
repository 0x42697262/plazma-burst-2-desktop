import { EVENT_TAG, STREAM_FLAG_BIT, STREAM_KIND, STREAM_TAG } from '../constants.ts';
import { hasBit, type Header, type ReplayHeader, type StartState } from './format.ts';
import { inertSettingsOf, type InertSetting } from './stock.ts';
import type { ParsedLog } from './reader.ts';
import { hexOf } from './login-hash.ts';

export type Gap = Readonly<{ after: number; missing: number; ms: number }>;
export type Mark = Readonly<{ frame: number; label: string }>;
export type StreamCounts = {
  chunks: number; dateReads: number; performanceReads: number; gameRandomCalls: number; toolRandomCalls: number; commands: number; messages: number; messageBytes: number; restarts: number;
  firstDate: number | null; lastDate: number | null;
  inputs: Record<number, number>;
};
export type StartSummary = Omit<StartState, 'mapHash' | 'storage'> & Readonly<{ mapHash: string; storage: readonly Readonly<{ name: string; flags: number; bytes: number }>[] }>;
export type ReplaySummary = Readonly<ReplayHeader & { stream: StreamCounts; commands: readonly Mark[]; inert: readonly InertSetting[]; start: StartSummary | null }>;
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
  const counts: StreamCounts = {
    chunks: log.streams.length, dateReads: 0, performanceReads: 0, gameRandomCalls: 0, toolRandomCalls: 0, commands: 0, messages: 0, messageBytes: 0, restarts: 0, firstDate: null, lastDate: null, inputs: {},
  };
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
      else if (entry.kind === STREAM_KIND.tagged) {
        if (entry.tag === STREAM_TAG.command) counts.commands++;
        else counts.inputs[entry.tag] = (counts.inputs[entry.tag] ?? 0) + 1;
      } else {
        counts.messages++;
        counts.messageBytes += textBytes.encode(entry.text).length;
      }
    }
  }
  return counts;
}

export const startSummaryOf = (start: StartState): StartSummary => ({
  ...start,
  mapHash: hexOf(start.mapHash),
  storage: start.storage.map((stored) => ({ name: stored.name, flags: stored.flags, bytes: stored.bytes })),
});

const replaySummaryOf = (log: ParsedLog): ReplaySummary | null => (log.replay ? {
  ...log.replay,
  stream: streamCountsOf(log),
  commands: log.events.filter((event) => event.tag === EVENT_TAG.command).map((event) => ({ frame: event.frame, label: event.label ?? '' })),
  inert: inertSettingsOf(log.replay),
  start: log.start ? startSummaryOf(log.start) : null,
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
