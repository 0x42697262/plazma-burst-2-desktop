import { print } from '#console/kernel/ui/log.ts';
import { COLOR } from '#console/kernel/core/keys.ts';
import { isToolTime } from '#console/kernel/core/tool-time.ts';
import { onCommandRun } from '#console/kernel/dispatch.ts';
import { gameNetwork } from '#console/kernel/game/network.ts';
import { isUi } from '#console/kernel/ui/theme.ts';
import { COMMAND } from '../../keys.ts';
import { NAMES_TEXT, SESSION_TEXT, SIZE_TEXT } from '../../text.ts';
import { isFresh, sessionFactsOf } from '../../domain/session.ts';
import { hasBit } from '../../domain/format.ts';
import { pageReplayTap, recorder } from '../../services/page-recorder.ts';
import { createNetworkCapture } from '../../services/network-capture.ts';
import { REPLAY_COMMAND } from './keys.ts';
import { REPLAY_TEXT as TEXT } from './text.ts';

let capture: ReturnType<typeof createNetworkCapture> | null = null;

export function startReplayCapture(): void {
  const tap = pageReplayTap();
  if (!tap) return;
  tap.setToolCheck(isToolTime);
  capture = createNetworkCapture(gameNetwork, tap);
  capture.start();
  const inputs = tap.inputs();
  inputs?.setAppTargetCheck(isUi);
  queueMicrotask(() => { inputs?.watchDelivery(document); });
  onCommandRun((line) => {
    tap.command(line);
    recorder.command(line);
  });
}

function showReplay(args: readonly string[]): void {
  if (args.length) throw new Error(SIZE_TEXT.usage(TEXT.usage));
  const tap = pageReplayTap();
  if (!tap) {
    print(TEXT.off, COLOR.notice);
    return;
  }
  print(TEXT.on(tap.seed), COLOR.ok);
  print(TEXT.randoms(tap.firstRandoms().length, tap.randomCalls()), COLOR.hint);
  print(TEXT.stream(SIZE_TEXT.size(tap.length()), tap.epoch() === 0, tap.epoch()), COLOR.hint);
  print(TEXT.network(capture?.isCapturing() ?? false), COLOR.hint);
  print(TEXT.inputs(tap.inputs() !== null, tap.inputs()?.isWatching() ?? false), COLOR.hint);
  const page = tap.pageState();
  print(TEXT.tasks(NAMES_TEXT.observed.filter((_, bit) => hasBit(page?.observed ?? 0, bit)).join(NAMES_TEXT.listJoiner)), COLOR.hint);
  if (page?.session) print(TEXT.session(SESSION_TEXT.describe(sessionFactsOf(page.session, page.storage))), isFresh(page.session) ? COLOR.hint : COLOR.warn);
}

export const replayCommands = Object.freeze([
  { parent: COMMAND.name, name: REPLAY_COMMAND.replay, usage: TEXT.usage, desc: TEXT.description, help: { about: TEXT.about, examples: TEXT.examples, see: TEXT.see }, run: showReplay },
]);
