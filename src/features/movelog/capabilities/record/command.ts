import { print } from '#console/kernel/ui/log.ts';
import { COLOR } from '#console/kernel/core/keys.ts';
import { oneOf, takeValueOptions } from '#console/kernel/core/args.ts';
import { settings } from '#console/kernel/state/store.ts';
import { COMMAND, FILTER_MODE, RECORDING_STATE, SETTING, START_OPTION, WORD_JOIN } from '../../keys.ts';
import { NAMES_TEXT, SIZE_TEXT } from '../../text.ts';
import { START_KIND } from '../../constants.ts';
import { EVERYONE, parseSelectors, showFilter, type Filter } from '../../domain/filter.ts';
import { mapListOf } from '../../domain/scope.ts';
import { recorder } from '../../services/page-recorder.ts';
import { RECORD_COMMAND } from './keys.ts';
import { RECORD_TEXT as TEXT } from './text.ts';

type SettingsStore = { effective(key: string): unknown };
const store = settings as unknown as SettingsStore;

const START_FLAGS: readonly string[] = Object.freeze([START_OPTION.keep, START_OPTION.replay, START_OPTION.now]);
const START_VALUES: Readonly<Record<string, number>> = Object.freeze({ [START_OPTION.only]: 1, [START_OPTION.except]: 1 });

function stateLine(): string {
  const status = recorder.status();
  if (status.state === RECORDING_STATE.recording) return TEXT.state.recording(status.keep);
  return status.state === RECORDING_STATE.waiting ? TEXT.state.waiting : TEXT.state.off;
}

function showStatus(args: readonly string[]): void {
  if (args.length) throw new Error(SIZE_TEXT.usage(TEXT.status.usage));
  const status = recorder.status();
  const isRecording = status.state === RECORDING_STATE.recording;
  print(stateLine(), isRecording ? COLOR.ok : COLOR.notice);
  if (isRecording) {
    print(TEXT.file(status.file), COLOR.hint);
    print(TEXT.size(SIZE_TEXT.size(status.written), SIZE_TEXT.size(status.made), status.frames), COLOR.hint);
    print(TEXT.players(status.players, String(Math.round(status.recordsPerSecond)), TEXT.roles[status.role ?? 0] ?? NAMES_TEXT.none), COLOR.hint);
    if (status.replay) print(status.replayStart === START_KIND.midLevel ? TEXT.replayMidLevel : TEXT.replayOn, COLOR.hint);
  } else if (status.file) {
    print(TEXT.lastFile(status.file, SIZE_TEXT.size(status.made)), COLOR.hint);
  }
  if (status.state !== RECORDING_STATE.off) print(TEXT.who(showFilter(status.filter)), COLOR.hint);
  if (status.dropped) print(TEXT.dropped(status.dropped), COLOR.warn);
  if (status.error) print(TEXT.error(status.error), COLOR.error);
  print(TEXT.auto(store.effective(SETTING.auto) === true, mapListOf(store.effective(SETTING.maps)).join(NAMES_TEXT.listJoiner)), COLOR.hint);
}

function filterOf(values: ReadonlyMap<string, string[]>, options: ReadonlySet<string>): Filter {
  const mode = oneOf(options, [START_OPTION.only, START_OPTION.except]);
  if (mode === undefined) return EVERYONE;
  const [text = ''] = values.get(mode) ?? [];
  return { mode: mode === START_OPTION.only ? FILTER_MODE.only : FILTER_MODE.except, selectors: parseSelectors(text) };
}

function start(args: readonly string[]): void {
  const { options, values, rest } = takeValueOptions(args, START_FLAGS, START_VALUES);
  if (rest.length) throw new Error(SIZE_TEXT.usage(TEXT.start.usage));
  const filter = filterOf(values, options);
  const keep = options.has(START_OPTION.keep);
  const replay = options.has(START_OPTION.replay);
  const now = options.has(START_OPTION.now);
  if (now && !replay) throw new Error(TEXT.nowNeedsReplay);
  const inLevel = recorder.inLevel();
  const state = recorder.start({ keep, filter, replay, now });
  if (state === RECORDING_STATE.waiting) print(replay ? TEXT.replayWaiting(showFilter(filter), inLevel) : TEXT.waiting(showFilter(filter)), COLOR.ok);
  else print(TEXT.started(keep, showFilter(filter)), COLOR.ok);
  if (replay) print(state === RECORDING_STATE.recording ? TEXT.replayMidLevel : TEXT.replayOn, COLOR.hint);
}

function stop(args: readonly string[]): void {
  if (args.length) throw new Error(SIZE_TEXT.usage(TEXT.stop.usage));
  const stopped = recorder.stop();
  if (!stopped) print(TEXT.notRecording, COLOR.notice);
  else if (!stopped.made) print(TEXT.stoppedWaiting, COLOR.ok);
  else print(TEXT.stopped(stopped.file, SIZE_TEXT.size(stopped.made)), COLOR.ok);
}

function mark(args: readonly string[]): void {
  const label = args.join(WORD_JOIN).trim();
  if (!label) throw new Error(TEXT.needsLabel);
  print(TEXT.marked(label, recorder.mark(label)), COLOR.ok);
}

export const statusCommand = Object.freeze({
  parent: COMMAND.name, ownRun: true, usage: TEXT.status.usage, desc: TEXT.status.description,
  help: { about: TEXT.status.about, examples: TEXT.status.examples, see: TEXT.status.see }, run: showStatus,
});

export const recordCommands = Object.freeze([
  { parent: COMMAND.name, name: RECORD_COMMAND.start, usage: TEXT.start.usage, desc: TEXT.start.description, help: { about: TEXT.start.about, args: TEXT.start.args, examples: TEXT.start.examples, see: TEXT.start.see }, run: start },
  { parent: COMMAND.name, name: RECORD_COMMAND.stop, usage: TEXT.stop.usage, desc: TEXT.stop.description, help: { about: TEXT.stop.about, see: TEXT.stop.see }, run: stop },
  { parent: COMMAND.name, name: RECORD_COMMAND.mark, usage: TEXT.mark.usage, desc: TEXT.mark.description, help: { about: TEXT.mark.about, examples: TEXT.mark.examples, see: TEXT.mark.see }, run: mark },
]);
