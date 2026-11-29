import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bootConsole } from '#console/testing/fake-game.fixture.ts';

for (const zoom of [1, 0.5, 2]) {
  test(`tp moves the camera by the whole jump at zoom ${zoom}, so it lands at once instead of sliding`, async () => {
    const game = await bootConsole();
    game.globals[game.names.zoom] = zoom;
    const camera = game.globals.game as { x: number; y: number };
    game.run('tp 100 -50');
    const before = { x: camera.x, y: camera.y };
    game.run('tp 400 -250');
    assert.equal(camera.x, before.x - 300 * zoom);
    assert.equal(camera.y, before.y + 200 * zoom);
  });
}
