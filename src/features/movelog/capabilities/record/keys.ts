import type { KeySpec } from '#console/kernel/state/schema.ts';
import { GROUP, SETTING_TYPE } from '#console/kernel/state/keys.ts';
import { CAPABILITY } from '#shared/features/keys.ts';
import { SETTING } from '../../keys.ts';

export const SETTINGS: Readonly<Record<string, KeySpec>> = Object.freeze({
  [SETTING.auto]: {
    capability: CAPABILITY.movelog.record, type: SETTING_TYPE.bool, group: GROUP.console, default: false,
    desc: 'Start the movement log by itself on the maps in movelog_maps ("movelog" shows it)',
    about: ['On a map listed in movelog_maps, "movelog start" runs by itself once per match or level.',
      'After "movelog stop" it waits for the next match.'],
  },
  [SETTING.maps]: {
    capability: CAPABILITY.movelog.record, type: SETTING_TYPE.text, group: GROUP.console, default: '', example: 'jeka01-selfboost,c31a',
    desc: 'The map ids movelog_auto records on, separated by commas',
    about: ['Map ids as "pos" or the map list shows them, separated by commas, no spaces.'],
  },
});

export const RECORD_COMMAND = Object.freeze({ start: 'start', stop: 'stop', mark: 'mark' });
