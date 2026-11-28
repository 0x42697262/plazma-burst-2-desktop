import { FEATURE } from '#shared/features/keys.ts';
export const TEXT = Object.freeze({
  usage: 'features',
  description: 'Every feature flag: on or off, and why (read-only)',
  about: [
    'Feature flags are set before the game starts: data/features.json, or PB2_FEATURES=+id,-id.',
    'The page cannot change them. "npm start -- --features" prints the same list in the terminal.',
  ],
  noArguments: 'usage: features',
  title: 'Feature flags',
});

export const REGISTRY_TEXT = Object.freeze({
  subcommandTwice: (command: string, word: string) => `subcommand word "${command} ${word}" is defined twice`,
  shellUsage: (command: string, ownUsage: string | null, subcommands: readonly string[]) => {
    const subcommandUsage = `${command} [${subcommands.join(' | ')}]`;
    if (!subcommands.length) return ownUsage ?? command;
    return ownUsage === null || ownUsage === command ? subcommandUsage : `${ownUsage} | ${subcommandUsage}`;
  },
  onlySubcommands: (command: string, subcommands: readonly string[]) => `this app has only ${subcommands.map((subcommand) => `"${command} ${subcommand}"`).join(', ')}`,
  commandTwice: (word: string) => `command word "${word}" is defined twice`,
  subcommandId: (command: string, subcommand: string) => `${command} ${subcommand}`,
});

export const COMMAND_TEXT = Object.freeze({
  unknownStart: (first: string, part: string) => `unknown command "${first}"${part !== first ? ` in "${part}"` : ''}. Type "help".`,
  hotkeyWins: (key: string, what: string, setting: string) => `  ${key} is ${what}, which wins: "${setting} <other key>" or "${setting} off" frees it.`,
  gameKey: (key: string, base: string, use: string) => `  ${key} is also a game key (${base ? `${base}: ` : ''}${use}). In levels the bind runs instead.`,
});

export const HELP_TEXT = Object.freeze({
  clientTag: '  WARNING: client-only',
  clientOnlyLine: (reason: string) => `  WARNING: client-only: ${reason}.`,
  indent: (text: string) => `  ${text}`,
  padTo: (text: string, column: number) => `${' '.repeat(column)}${text}`,
  deepIndent: (text: string) => `      ${text}`,
  arguments: 'Arguments:',
  examples: 'Examples:',
  related: (topics: readonly string[]) => `Related: ${topics.join('  |  ')}`,
  also: (spellings: readonly string[]) => `  Also: ${spellings.join(', ')}`,
  onOff: (extraValues: readonly string[]) => ['on', 'off', ...extraValues].join(' / '),
  keyName: 'a key name (as in "bind"), or off',
  textValue: 'text, one word',
  wholeNumber: 'whole number',
  number: 'number',
  range: (min: number, max: number | undefined) => ` from ${min} to ${max ?? ''}`,
  keyUsage: (key: string) => `${key} <value>`,
  keyGroup: (group: string, range: string, defaultText: string) => `  key in group ${group}, ${range}${defaultText}`,
  defaultIs: (shown: string) => `, default ${shown}`,
  profileVia: (profile: string, yours: string) => `  (profile ${profile}${yours})`,
  yoursValue: (shown: string) => `; yours: ${shown}`,
  now: (shown: string, via: string) => `  now: ${shown}${via}`,
  defaultWord: 'default',
  setIt: 'set it',
  toggleIt: 'toggle it',
  backToDefault: 'back to the game default',
  unsetExample: (key: string) => `unset ${key}`,
  exampleOf: (key: string, value: string) => `${key} ${value}`,
  valuePlaceholder: '<value>',
  onWord: 'on',
  appliesInLevel: '  Applies while you are in a level.',
  noSubcommandHelp: (raw: string, command: string) => `no help for "${raw}". "help ${command}" lists what ${command} can do.`,
  noHelp: (raw: string, near: readonly string[]) => `no help for "${raw}".${near.length ? ` Did you mean: ${near.join(', ')}?` : ''} Type "help" for everything.`,
  commandsTitle: 'Commands:',
  overviewLine: (usage: string, description: string, width: number) => `  ${usage.padEnd(width)} ${description}`,
  keysTitle: 'Keys (use "list" for values):',
  keysLine: (keys: readonly string[]) => `  ${keys.join(', ')}`,
  clientOnlyCount: (count: number, total: number) => `  ${count} of ${total} keys are client-only (see "list")`,
  clientOnlyMeaning: 'client-only = runs in your own game client, not through the server.',
  quickExamples: Object.freeze([
    { feature: FEATURE.health, line: 'Examples: god on | max_hp 500 | hp +100 | unset god' },
    { feature: FEATURE.movement, line: 'Moving: speed 1.8 | jump 2 | fly on | swords off | unset speed' },
    { feature: FEATURE.guns, line: 'Guns: guns | guns rail | give 12 | give gun_railgun 2 | penetration 1' },
  ]),
  savedTo: 'Overrides are saved to data/dev-overrides.json.',
  moreHelp: '"help <command>" or "help <key>" explains one in full, e.g. "help help".',
  usage: 'help [command | key]',
  description: 'List every command and key, or explain one in full (also "<command> help")',
  about: Object.freeze([
    'With no topic: every command, every key, and a few examples.',
    'With a topic: everything known about one command or key.',
  ]),
  helpExamples: Object.freeze([
    ['help tp', 'the whole tp command'],
    ['help speed', 'what the speed key does, and its range'],
    ['help triggers find', 'the trigger search syntax'],
    ['tp help', 'the same as "help tp"'],
  ] as const),
});

export const SETTINGS_TEXT = Object.freeze({
  padTo: (text: string, column: number) => `${' '.repeat(column)}${text}`,
  defaultWord: 'default',
  profileTag: (profile: string, yours: string) => `[profile ${profile}${yours}]`,
  yoursTag: (shown: string) => `, yours: ${shown}`,
  profileWins: (profile: string, key: string, shown: string) => `  but profile "${profile}" sets ${key} = ${shown} on this map, which wins ("profile unset ${profile} ${key}" to drop it)`,
  unknownKey: (word: string) => `unknown key "${word}"`,
  keyValue: (key: string, shown: string) => `${key} = ${shown}`,
  keyValueTagged: (key: string, shown: string, tag: string) => `${key} = ${shown}${tag ? `  ${tag}` : ''}`,
  refusedWhat: (key: string, shown: string) => `${key} ${shown}`,
  appliesInLevel: '  (applies when you are in a level)',
  defaultWithNote: (key: string, note: string) => `${key} = default${note}`,
  nothingIn: (section: string) => `[${section}] nothing`,
  sectionTitle: (title: string) => `[${title}]`,
  noGroup: (group: string, groups: readonly string[]) => `No group "${group}". Groups: ${groups.join(', ')}`,
  keyRow: (key: string, shown: string, description: string, keyWidth: number, valueWidth: number) => `  ${key.padEnd(keyWidth)} ${shown.padEnd(valueWidth)} ${description}`,
  tag: (tag: string) => `  ${tag}`,
  setUsage: (key: string) => `usage: set ${key} <value>`,
  allRemoved: 'All overrides removed (binds and profiles kept; "unbind --all" removes binds)',
  list: Object.freeze({
    usage: 'list [group]',
    desc: 'Show every key and its value, then what else you changed (binds, traces, zoom …, as this app has them)',
    about: Object.freeze([
      'Every key with its current value and what it does. Keys you have set are',
      'green, the rest show "default". A value from this map\'s profile is tagged',
      '[profile <name>, yours: <value>]. After the keys, everything else you changed,',
      'one section per feature that has something to show.',
    ]),
    groupArgument: (groups: readonly string[]) => [['[group]', `only this group: ${groups.join(', ')}`]] as const,
    examples: Object.freeze([
      ['list', 'all keys, then binds and the rest'],
      ['list bullets', 'just the bullet keys'],
      ['list vars', 'just the variables you changed'],
    ] as const),
    see: Object.freeze(['set', 'get', 'unset', 'reset']),
  }),
  set: Object.freeze({
    usage: 'set <key> <value>',
    desc: 'Set an override (or just "<key> <value>")',
    about: Object.freeze(['The key name on its own works too, so "speed 1.8" is "set speed 1.8".']),
    args: Object.freeze([
      ['<key>', 'a key name or one of its aliases (see "list")'],
      ['<value>', 'on/off/1/0 for a bool key, a number in range for the rest'],
    ] as const),
    examples: Object.freeze([
      ['set speed 1.8', 'run 1.8x faster'],
      ['speed 1.8', 'the same, without "set"'],
      ['god', 'a bool key on its own toggles it'],
      ['speed default', 'the same as "unset speed"'],
    ] as const),
    notes: Object.freeze([
      'Overrides are saved to data/dev-overrides.json and survive a restart.',
      'Keys outside the console and maps groups only apply while you are in a level.',
    ]),
    see: Object.freeze(['list', 'get', 'unset', 'reset']),
  }),
  get: Object.freeze({
    usage: 'get <key>',
    desc: 'Show one value',
    args: Object.freeze([['<key>', 'a key name or alias']] as const),
    examples: Object.freeze([
      ['get speed', 'the value, or "default"'],
      ['speed', 'a number key on its own shows it too'],
    ] as const),
    see: Object.freeze(['list', 'set']),
  }),
  unset: Object.freeze({
    usage: 'unset <key>',
    desc: 'Remove an override (back to game default)',
    about: Object.freeze(['Removes one override, so the game\'s own value is used again.']),
    examples: Object.freeze([
      ['unset speed', 'back to the game default'],
      ['speed default', 'the same'],
    ] as const),
    see: Object.freeze(['reset', 'set']),
  }),
  reset: Object.freeze({
    usage: 'reset',
    desc: 'Remove all overrides',
    about: Object.freeze([
      'Removes every override at once. Key binds are kept: "unbind --all" clears those.',
      'Profiles are kept too: "profile" shows them.',
    ]),
    see: Object.freeze(['unset', 'unbind']),
  }),
});

export const DISPATCH_TEXT = Object.freeze({
  clientOnlyNote: (subject: string, reason: string) => `Note: "${subject}" is client-only: ${reason}.`,
  unknownCommand: (word: string) => `unknown command "${word}". Type "help".`,
  error: (message: string) => `error: ${message}`,
  echoSourced: (source: string, line: string) => `[${source}] > ${line}`,
  echo: (line: string) => `> ${line}`,
  chainStep: (step: number, steps: number, part: string) => `[${step}/${steps}] ${part}`,
  stopped: (skipped: string) => `Stopped: ${skipped} after this one did not run.`,
  commandNoun: 'command',
});

export const CONSOLE_TEXT = Object.freeze({
  more: Object.freeze({
    usage: 'more | page <n>',
    desc: 'Next page of the last long list, or jump to page n',
    about: Object.freeze([
      '"more" is the next page of the last long list, "page <n>" jumps to one, and',
      '"page 1" goes back to the top. Long lists also take "page n" directly, e.g.',
      '"triggers find god page 2".',
    ]),
    see: Object.freeze(['page_size', 'triggers']),
  }),
  chain: Object.freeze({
    usage: '<command> ; <command> ...',
    desc: 'Run commands one after another in a single go, so nothing from the game can land between them',
    about: Object.freeze([
      'Commands separated by ";" run in order, and the whole line runs in one go:',
      'nothing from the game or the network can happen between them.',
      'That matters when something else writes what you just set. A chat message runs',
      'the map\'s "player says" trigger, which overwrites SkinChatVar, so a "vars set"',
      'and the "vars sync" meant to send it have to be on one line or the sync can send',
      'whatever was chatted in between.',
      'A ";" inside double quotes is part of the value. "js" lines are never split,',
      'because JavaScript uses ";" itself.',
      'If one command fails the rest do not run, and the console says how many it skipped.',
    ]),
    examples: Object.freeze([
      ['vars set SkinChatVar "-kick 3" ; vars sync SkinChatVar r', 'set and send with no gap'],
      ['set speed 2 ; get speed', 'any commands, left to right'],
      ['vars set x "a;b"', 'a quoted ";" is just text'],
      ['bind f "heal ; revive"', 'a bind holds a chain when you quote it'],
    ] as const),
    see: Object.freeze(['vars sync', 'bind']),
  }),
  clear: Object.freeze({ usage: 'clear', desc: 'Clear this log', about: Object.freeze(['Empties this log. Overrides and binds are untouched.']) }),
  close: Object.freeze({ usage: 'close', desc: 'Close the console (or press Shift+` / Esc)', about: Object.freeze(['Closes the console. Shift+` and Esc do the same.']) }),
});
