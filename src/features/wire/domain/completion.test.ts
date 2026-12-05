import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MESSAGES } from './constants.ts';
import { completeHelp, completeSend } from './completion.ts';
import { DEFAULT_RULE } from '../keys.ts';

test('completion offers every sendable message and every writable field from the schema', () => {
  const eligible = (message: typeof MESSAGES[number]) => message.sendable;
  const names = completeSend([], '', eligible);
  const help = completeHelp([], '');
  for (const message of MESSAGES) {
    const name = message.name.toLowerCase();
    assert.ok(help.includes(name), name);
    assert.equal(names.includes(name), message.sendable, name);
    if (!message.sendable) continue;
    const fields = completeSend([name], '', eligible);
    for (const field of [...message.fields, ...(message.group ?? [])]) {
      assert.equal(fields.includes(field.name + '='), field.default !== DEFAULT_RULE.replyId, name + ' ' + field.name);
    }
  }
});
