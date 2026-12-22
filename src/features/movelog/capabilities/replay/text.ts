export const REPLAY_TEXT = Object.freeze({
  usage: 'movelog replay',
  description: 'Replay capture: the random seed, the first random values and the clock and network stream',
  about: [
    'With movelog.replay on, the app starts the game with a random seed chosen for this run and',
    'notes every clock read, random call count and received network message from page load.',
    '"movelog start --replay" writes them into the recording, so a match or level can be replayed',
    'exactly from the file. Alone, "movelog replay" shows what was noted so far.',
  ],
  examples: [['movelog replay', 'the seed, the stream size and whether it covers the whole page']],
  see: ['movelog start'],
  off: 'Replay capture is off in this page: start the app with PB2_FEATURES=+movelog.replay.',
  on: (seed: number) => `Replay capture: on, random seed ${seed}.`,
  randoms: (kept: number, calls: number) => `  First random values kept: ${kept}; random calls so far: ${calls}`,
  stream: (size: string, complete: boolean, cuts: number) => `  Stream: ${size}, ${complete ? 'from page load' : `cut ${cuts} time${cuts === 1 ? '' : 's'} (over its size limit): a recording can no longer start from page load`}`,
  network: (isCapturing: boolean) => `  Network messages: ${isCapturing ? 'captured' : 'not captured (the game\'s connection was not found)'}`,
});
