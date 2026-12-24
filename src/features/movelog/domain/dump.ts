import {
  INPUT_VERSION, TASK_VERSION, CONTROL_DECIMALS, CONTROL_SCALE, CROUCH_SCALE, EVENT_TAG, FIELD_BIT, FRAME_FLAG_BIT, MILLISECONDS_PER_SECOND, NO_GUN, POSITION_DECIMALS, POSITION_SCALE,
  SECONDS_DECIMALS, SLOT_EVENT_TAGS, STEP_DECIMALS, STEP_SCALE, VELOCITY_DECIMALS, VELOCITY_SCALE,
} from '../constants.ts';
import { DUMP_TEXT, NAMES_TEXT, SESSION_TEXT } from '../text.ts';
import { sessionFactsOf } from './session.ts';
import { hasBit, type EventEntry, type PageState, type StartState } from './format.ts';
import { STORAGE_FLAG_BIT } from '../constants.ts';
import { inertSettingsOf } from './stock.ts';
import { streamCountsOf } from './summary.ts';
import { hexOf } from './login-hash.ts';
import type { DecodedFrame, DecodedRecord, ParsedLog } from './reader.ts';

export type DumpOptions = Readonly<{ slot: number | null; limit: number }>;

export const stockNames = (stock: number): string => NAMES_TEXT.stock.filter((_, bit) => hasBit(stock, bit)).join(NAMES_TEXT.listJoiner);
const fixed = (value: number, scale: number, decimals: number): string => (value / scale).toFixed(decimals);
const namesOfBits = (mask: number, names: readonly string[]): string => names.filter((_, bit) => hasBit(mask, bit)).join(NAMES_TEXT.joiner) || NAMES_TEXT.none;

function recordLine(record: DecodedRecord, strings: readonly string[]): string {
  const { sample, mask } = record;
  const parts = [DUMP_TEXT.position(fixed(sample.x, POSITION_SCALE, POSITION_DECIMALS), fixed(sample.y, POSITION_SCALE, POSITION_DECIMALS))];
  if (hasBit(mask, FIELD_BIT.velocity)) parts.push(DUMP_TEXT.velocity(fixed(sample.vx, VELOCITY_SCALE, VELOCITY_DECIMALS), fixed(sample.vy, VELOCITY_SCALE, VELOCITY_DECIMALS)));
  if (hasBit(mask, FIELD_BIT.aim)) parts.push(DUMP_TEXT.aim(sample.aimX, sample.aimY));
  if (hasBit(mask, FIELD_BIT.keys)) parts.push(DUMP_TEXT.keys(namesOfBits(sample.keys, NAMES_TEXT.keys)));
  if (hasBit(mask, FIELD_BIT.state)) parts.push(DUMP_TEXT.state(namesOfBits(sample.state, NAMES_TEXT.states)));
  if (hasBit(mask, FIELD_BIT.hp)) parts.push(DUMP_TEXT.hp(sample.hp));
  if (hasBit(mask, FIELD_BIT.gun)) parts.push(DUMP_TEXT.gun(sample.gun === NO_GUN ? DUMP_TEXT.noGun : strings[sample.gun] ?? NAMES_TEXT.unknown(sample.gun)));
  if (hasBit(mask, FIELD_BIT.control)) parts.push(DUMP_TEXT.control(fixed(sample.control, CONTROL_SCALE, CONTROL_DECIMALS)));
  if (hasBit(mask, FIELD_BIT.crouch)) parts.push(DUMP_TEXT.crouch(fixed(sample.crouch, CROUCH_SCALE, CONTROL_DECIMALS)));
  return DUMP_TEXT.record(record.slot, hasBit(mask, FIELD_BIT.position), parts);
}

function eventLine(event: EventEntry): string {
  const name = NAMES_TEXT.events[event.tag] ?? NAMES_TEXT.unknown(event.tag);
  if (SLOT_EVENT_TAGS.has(event.tag)) return DUMP_TEXT.slotEvent(name, event.slot ?? 0);
  if (event.tag === EVENT_TAG.mark) return DUMP_TEXT.markEvent(event.label ?? '');
  if (event.tag === EVENT_TAG.command) return DUMP_TEXT.commandEvent(event.label ?? '');
  return DUMP_TEXT.plainEvent(name);
}

const storedNote = (flags: number): string => {
  if (hasBit(flags, STORAGE_FLAG_BIT.notStored)) return DUMP_TEXT.storedNotKept;
  return hasBit(flags, STORAGE_FLAG_BIT.redacted) ? DUMP_TEXT.storedRedacted : '';
};

const startLine = (start: StartState): string => DUMP_TEXT.start(
  NAMES_TEXT.startKinds[start.kind] ?? NAMES_TEXT.unknown(start.kind), start.pageFrame, NAMES_TEXT.difficulties[start.difficulty] ?? NAMES_TEXT.unknown(start.difficulty),
  start.storage.map((stored) => DUMP_TEXT.storedText(stored.name, stored.bytes, storedNote(stored.flags))).join(NAMES_TEXT.listJoiner), hexOf(start.mapHash), start.mapBytes,
);

const pageLine = (page: PageState): string => DUMP_TEXT.page(
  page.path, page.timeOrigin, namesOfBits(page.observed, NAMES_TEXT.observed),
  page.storage.map((stored) => DUMP_TEXT.storedText(stored.name, stored.bytes, storedNote(stored.flags))).join(NAMES_TEXT.listJoiner),
);

function replayLines(log: ParsedLog): string[] {
  const { replay } = log;
  if (!replay) return [];
  const inert = inertSettingsOf(replay).map((setting) => DUMP_TEXT.inertSetting(setting.key, setting.owner)).join(NAMES_TEXT.listJoiner);
  const counts = streamCountsOf(log);
  const tasks = Object.entries(counts.tasks).map(([tag, count]) => DUMP_TEXT.inputCount(NAMES_TEXT.tasks[Number(tag)] ?? NAMES_TEXT.unknown(Number(tag)), count));
  const inputs = Object.entries(counts.inputs).map(([tag, count]) => DUMP_TEXT.inputCount(NAMES_TEXT.inputs[Number(tag)] ?? NAMES_TEXT.unknown(Number(tag)), count));
  return [
    DUMP_TEXT.replay(replay.seed, replay.firstRandoms.length, replay.complete, stockNames(replay.stock), replay.settings),
    ...(log.page ? [pageLine(log.page)] : []),
    ...(log.page?.session ? [DUMP_TEXT.session(SESSION_TEXT.describe(sessionFactsOf(log.page.session, log.page.storage)))] : []),
    ...(log.start ? [startLine(log.start)] : []),
    ...(replay.features || replay.capabilities ? [DUMP_TEXT.flagsOn(replay.features, replay.capabilities)] : []),
    ...(inert ? [DUMP_TEXT.inert(inert)] : []),
    ...(log.version >= INPUT_VERSION ? [DUMP_TEXT.inputCounts(inputs.join(NAMES_TEXT.listJoiner))] : []),
    ...(log.version >= TASK_VERSION ? [DUMP_TEXT.taskCounts(tasks.join(NAMES_TEXT.listJoiner), counts.resourceBytes)] : []),
  ];
}

export function headerLines(file: string, log: ParsedLog): string[] {
  const { header } = log;
  if (!header) return [DUMP_TEXT.noHeader];
  const present = NAMES_TEXT.fields.filter((_, bit) => hasBit(header.presentFields, bit));
  const missing = NAMES_TEXT.fields.filter((_, bit) => !hasBit(header.presentFields, bit));
  return [
    DUMP_TEXT.header(file, log.version, header.gameBuild, header.mapId, NAMES_TEXT.roles[header.role] ?? NAMES_TEXT.unknown(header.role), new Date(header.startTime).toISOString(), header.filter),
    DUMP_TEXT.match(header.matchId, header.ranked, header.localSlot),
    DUMP_TEXT.present(present.join(NAMES_TEXT.listJoiner), missing.join(NAMES_TEXT.listJoiner)),
    ...replayLines(log),
  ];
}

export function dumpLines(file: string, log: ParsedLog, { slot, limit }: DumpOptions): string[] {
  const lines = headerLines(file, log);
  const wanted = (eventOrRecord: { slot?: number }): boolean => slot === null || eventOrRecord.slot === undefined || eventOrRecord.slot === slot;
  const events = log.events.filter((event) => wanted(event));
  const players = log.players.filter((player) => slot === null || player.slot === slot);
  let eventAt = 0;
  let playerAt = 0;
  let shown = 0;
  const eventsUpTo = (frame: number, inclusive: boolean): void => {
    while (eventAt < events.length && ((events[eventAt]?.frame ?? 0) < frame || (inclusive && events[eventAt]?.frame === frame))) lines.push(eventLine(events[eventAt++] as EventEntry));
  };
  const frameLine = (frame: DecodedFrame, count: number): string => DUMP_TEXT.frame(
    frame.frame, fixed(frame.time, MILLISECONDS_PER_SECOND, SECONDS_DECIMALS), fixed(frame.step, STEP_SCALE, STEP_DECIMALS), frame.fps, hasBit(frame.flags, FRAME_FLAG_BIT.lowPhysics), count,
  );
  for (const frame of log.frames) {
    while (playerAt < players.length && (players[playerAt]?.afterFrame ?? 0) < frame.frame) {
      const player = players[playerAt++];
      if (player) lines.push(DUMP_TEXT.player(player.slot, hexOf(player.loginHash), player.team, player.isLocal));
    }
    eventsUpTo(frame.frame, false);
    const records = frame.records.filter((record) => wanted(record));
    const hasEvents = events[eventAt]?.frame === frame.frame;
    if (!records.length && !hasEvents) continue;
    if (shown >= limit) {
      lines.push(DUMP_TEXT.limited(limit));
      return lines;
    }
    lines.push(frameLine(frame, records.length));
    for (const record of records.slice(0, limit - shown)) lines.push(recordLine(record, log.strings));
    shown += Math.min(records.length, limit - shown);
    eventsUpTo(frame.frame, true);
  }
  eventsUpTo(Number.POSITIVE_INFINITY, true);
  if (log.truncated) lines.push(DUMP_TEXT.truncated);
  return lines;
}
