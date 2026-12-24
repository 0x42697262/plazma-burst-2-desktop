import { print } from '#console/kernel/ui/log.ts';
import { COLOR } from '#console/kernel/core/keys.ts';
import { takeValueOptions } from '#console/kernel/core/args.ts';
import { MILLISECONDS_PER_SECOND, SECONDS_DECIMALS } from '../../constants.ts';
import { COMMAND, DUMP_OPTION, ID_LIST_JOIN, LINE_BREAK, LIST_NUMBER, SLOT_WORD } from '../../keys.ts';
import { NAMES_TEXT, SESSION_TEXT, SIZE_TEXT } from '../../text.ts';
import { sessionFactsOf } from '../../domain/session.ts';
import { deleteRecording, dumpRecording, listRecordings, recordingInfo, type RecordingEntry, type RecordingInfo } from '../../adapters/wrapper-client.ts';
import { listedRecording, rememberRecordings } from '../../services/file-list.ts';
import { stockNames } from '../../domain/dump.ts';
import { isFresh } from '../../domain/session.ts';
import type { ReplaySummary, StartSummary } from '../../domain/summary.ts';
import { HASH_SHOWN_CHARACTERS, START_KIND } from '../../constants.ts';
import { FILES_COMMAND } from './keys.ts';
import { FILES_TEXT as TEXT } from './text.ts';

const DUMP_VALUES: Readonly<Record<string, number>> = Object.freeze({ [DUMP_OPTION.slot]: 1, [DUMP_OPTION.limit]: 1 });

const seconds = (ms: number): string => (ms / MILLISECONDS_PER_SECOND).toFixed(SECONDS_DECIMALS);
const failed = (error: unknown): void => { print(TEXT.failed((error as Error).message), COLOR.error); };

function fileOf(word: string | undefined, usage: string): string {
  if (!word) throw new Error(SIZE_TEXT.usage(usage));
  if (!LIST_NUMBER.test(word)) return word;
  const entry = listedRecording(Number(word));
  if (!entry) throw new Error(TEXT.noSuchNumber(Number(word)));
  return entry.file;
}

function tagsOf(entry: RecordingEntry): string {
  if (entry.problem) return TEXT.problemTag(entry.problem);
  if (entry.active) return TEXT.recordingTag;
  return entry.ended ? '' : TEXT.cutTag;
}

function printList(entries: RecordingEntry[]): void {
  rememberRecordings(entries);
  if (!entries.length) {
    print(TEXT.none, COLOR.notice);
    return;
  }
  print(TEXT.title(entries.length), COLOR.title);
  const fileWidth = Math.max(...entries.map((entry) => entry.file.length));
  const mapWidth = Math.max(...entries.map((entry) => entry.mapId.length));
  const indexWidth = String(entries.length).length;
  entries.forEach((entry, index) => {
    print(TEXT.row(
      String(index + 1).padStart(indexWidth), entry.file.padEnd(fileWidth), entry.mapId.padEnd(mapWidth), TEXT.seconds(seconds(entry.durationMs)),
      SIZE_TEXT.size(entry.size), entry.players, tagsOf(entry),
    ), entry.problem ? COLOR.warn : COLOR.plain);
  });
}

function printReplay(replay: ReplaySummary): void {
  const { stream } = replay;
  print(TEXT.replay(replay.seed, replay.firstRandoms.length, replay.complete, replay.randomCallsBefore));
  print(TEXT.replayStock(stockNames(replay.stock), replay.settings), replay.stock ? COLOR.warn : COLOR.plain);
  print(TEXT.replayStream(stream.dateReads, stream.performanceReads, stream.gameRandomCalls, stream.toolRandomCalls, stream.messages, SIZE_TEXT.size(stream.messageBytes), stream.restarts));
  const inputs = Object.entries(stream.inputs ?? {}).map(([tag, count]) => TEXT.inputCount(NAMES_TEXT.inputs[Number(tag)] ?? NAMES_TEXT.unknown(Number(tag)), count));
  if (inputs.length) print(TEXT.replayInputs(inputs.join(NAMES_TEXT.listJoiner)));
  const tasks = Object.entries(stream.tasks ?? {}).map(([tag, count]) => TEXT.inputCount(NAMES_TEXT.tasks[Number(tag)] ?? NAMES_TEXT.unknown(Number(tag)), count));
  if (tasks.length) print(TEXT.replayTasks(tasks.join(NAMES_TEXT.listJoiner), SIZE_TEXT.size(stream.resourceBytes ?? 0)));
  if (replay.page) print(TEXT.page(replay.page.path, replay.page.storage.map((stored) => TEXT.stored(stored.name, SIZE_TEXT.size(stored.bytes))).join(NAMES_TEXT.listJoiner)));
  if (replay.page?.session) print(TEXT.session(SESSION_TEXT.describe(sessionFactsOf(replay.page.session, replay.page.storage))), isFresh(replay.page.session) ? COLOR.plain : COLOR.warn);
  if (replay.start) printStart(replay.start);
  if (replay.features || replay.capabilities) print(TEXT.flagsOn(replay.features.split(ID_LIST_JOIN).length, replay.capabilities.split(ID_LIST_JOIN).length));
  if (replay.binds) print(TEXT.binds(replay.binds), COLOR.warn);
  if (replay.inert.length) print(TEXT.inert(replay.inert.map((setting) => TEXT.inertSetting(setting.key, setting.owner)).join(NAMES_TEXT.listJoiner)));
  for (const command of replay.commands) print(TEXT.command(command.frame, command.label));
}

function printStart(start: StartSummary): void {
  const isMidLevel = start.kind === START_KIND.midLevel;
  print(TEXT.start(NAMES_TEXT.startKinds[start.kind] ?? NAMES_TEXT.unknown(start.kind), start.pageFrame, NAMES_TEXT.difficulties[start.difficulty] ?? NAMES_TEXT.unknown(start.difficulty)), isMidLevel ? COLOR.warn : COLOR.plain);
  print(TEXT.startMap(start.mapBytes, start.mapHash.slice(0, HASH_SHOWN_CHARACTERS), start.storage.map((stored) => TEXT.stored(stored.name, SIZE_TEXT.size(stored.bytes))).join(NAMES_TEXT.listJoiner)));
}

function printInfo(info: RecordingInfo): void {
  print(TEXT.header(info.file, info.version, SIZE_TEXT.size(info.bytes)), COLOR.title);
  const { header } = info;
  if (header) {
    print(TEXT.details(header.gameBuild, header.mapId, NAMES_TEXT.roles[header.role] ?? NAMES_TEXT.unknown(header.role), new Date(header.startTime).toISOString(), header.filter));
    print(TEXT.match(header.matchId, header.ranked, header.localSlot));
  } else {
    print(TEXT.noHeader, COLOR.warn);
  }
  print(TEXT.frames(info.frames, String(info.firstFrame ?? TEXT.unknownValue), String(info.lastFrame ?? TEXT.unknownValue), seconds(info.durationMs), info.records));
  for (const player of info.players) print(TEXT.player(player.slot, player.loginHash, player.team, player.isLocal, player.afterFrame));
  if (info.gaps.length) {
    print(TEXT.gaps(info.gaps.length), COLOR.warn);
    for (const gap of info.gaps) print(TEXT.gap(gap.after, gap.missing, gap.ms), COLOR.warn);
  } else {
    print(TEXT.noGaps);
  }
  const counts = Object.entries(info.eventCounts).map(([tag, count]) => TEXT.eventCount(NAMES_TEXT.events[Number(tag)] ?? NAMES_TEXT.unknown(Number(tag)), count));
  print(TEXT.events(counts.join(NAMES_TEXT.listJoiner)));
  for (const mark of info.marks) print(TEXT.mark(mark.frame, mark.label));
  if (info.replay) printReplay(info.replay);
  print(TEXT.ended(info.ended, info.truncated), info.ended && !info.truncated ? COLOR.ok : COLOR.warn);
}

function numberValue(values: ReadonlyMap<string, string[]>, name: string, usage: string): number | null {
  const [text] = values.get(name) ?? [];
  if (text === undefined) return null;
  if (!SLOT_WORD.test(text)) throw new Error(SIZE_TEXT.usage(usage));
  return Number(text);
}

function list(args: readonly string[]): void {
  if (args.length) throw new Error(SIZE_TEXT.usage(TEXT.list.usage));
  listRecordings().then(printList).catch(failed);
}

function info(args: readonly string[]): void {
  if (args.length !== 1) throw new Error(SIZE_TEXT.usage(TEXT.info.usage));
  recordingInfo(fileOf(args[0], TEXT.info.usage)).then(printInfo).catch(failed);
}

function dump(args: readonly string[]): void {
  const { values, rest } = takeValueOptions(args, [], DUMP_VALUES);
  if (rest.length !== 1) throw new Error(SIZE_TEXT.usage(TEXT.dump.usage));
  const file = fileOf(rest[0], TEXT.dump.usage);
  const slot = numberValue(values, DUMP_OPTION.slot, TEXT.dump.usage);
  const limit = numberValue(values, DUMP_OPTION.limit, TEXT.dump.usage);
  dumpRecording(file, slot, limit).then((text) => { for (const line of text.split(LINE_BREAK)) print(line); }).catch(failed);
}

function remove(args: readonly string[]): void {
  if (args.length !== 1) throw new Error(SIZE_TEXT.usage(TEXT.delete.usage));
  const file = fileOf(args[0], TEXT.delete.usage);
  deleteRecording(file).then(() => { print(TEXT.deleted(file), COLOR.ok); }).catch(failed);
}

const commandOf = (name: string, text: { usage: string; description: string; about: readonly string[]; examples?: readonly (readonly string[])[]; args?: readonly (readonly string[])[]; see: readonly string[] }, run: (args: readonly string[]) => void) => ({
  parent: COMMAND.name, name, remote: false, usage: text.usage, desc: text.description, help: { about: text.about, args: text.args, examples: text.examples, see: text.see }, run,
});

export const filesCommands = Object.freeze([
  commandOf(FILES_COMMAND.list, TEXT.list, list),
  commandOf(FILES_COMMAND.info, TEXT.info, info),
  commandOf(FILES_COMMAND.dump, TEXT.dump, dump),
  commandOf(FILES_COMMAND.delete, TEXT.delete, remove),
]);
