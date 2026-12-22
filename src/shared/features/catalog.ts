import { ALL_MODES, CAPABILITY, CAPABILITY_SEPARATOR, CLIENT, FEATURE, FEATURE_OWNER, MODE, type ClientId, type FeatureId, type Mode } from './keys.ts';
import { FEATURE_DESCRIPTION } from './text.ts';
import type { CapabilityDefinition, FeatureDefinition } from './types.ts';

type FeatureSpec = Partial<Omit<FeatureDefinition, 'id' | 'owner' | 'description' | 'capabilities'>> & {
  capabilities?: Readonly<Record<string, readonly string[]>>;
  modules?: Readonly<Record<string, string>>;
  capabilitiesOff?: readonly string[];
};

const LOCAL_AND_SERVER: readonly Mode[] = Object.freeze([MODE.local, MODE.server]);
const LOCAL_ONLY: readonly Mode[] = Object.freeze([MODE.local]);
const LOBBY_SERVER_ONLY: readonly Mode[] = Object.freeze([MODE.lobby]);
const ONLY_OFFICIAL: readonly ClientId[] = Object.freeze([CLIENT.sadburst, CLIENT.sadburstErich5]);
const NEEDS_CONSOLE: readonly FeatureId[] = Object.freeze([FEATURE.devConsole]);

const capabilitiesOf = (feature: FeatureId, needs: Readonly<Record<string, readonly string[]>>, modules: Readonly<Record<string, string>>, off: readonly string[]): CapabilityDefinition[] =>
  Object.entries(needs).map(([id, requires]) => Object.freeze({
    id, feature, module: modules[id] ?? id.slice(feature.length + CAPABILITY_SEPARATOR.length), requires: Object.freeze([...requires]), defaultOn: !off.includes(id),
  }));

const noNeeds = (ids: Readonly<Record<string, string>>): Readonly<Record<string, readonly string[]>> => Object.fromEntries(Object.values(ids).map((id) => [id, []]));

const define = (id: FeatureId, { capabilities = {}, modules = {}, capabilitiesOff = [], ...spec }: FeatureSpec = {}): FeatureDefinition => Object.freeze({
  id,
  defaultOn: true,
  availableIn: ALL_MODES,
  requires: [],
  unavailableForClients: [],
  locked: false,
  owner: FEATURE_OWNER,
  description: FEATURE_DESCRIPTION[id],
  ...spec,
  capabilities: Object.freeze(capabilitiesOf(id, capabilities, modules, capabilitiesOff)),
});

const consoleFeature = (id: FeatureId, spec: FeatureSpec = {}): FeatureDefinition => define(id, { requires: NEEDS_CONSOLE, ...spec });

export const CATALOG: readonly FeatureDefinition[] = Object.freeze([
  define(FEATURE.devConsole),
  consoleFeature(FEATURE.consoleCore, { locked: true }),
  consoleFeature(FEATURE.consoleAutocomplete, { capabilities: noNeeds(CAPABILITY.consoleAutocomplete) }),
  consoleFeature(FEATURE.profiles, { capabilities: { [CAPABILITY.profiles.status]: [], [CAPABILITY.profiles.list]: [], [CAPABILITY.profiles.show]: [], [CAPABILITY.profiles.use]: [], [CAPABILITY.profiles.set]: [], [CAPABILITY.profiles.onload]: [], [CAPABILITY.profiles.delete]: [], [CAPABILITY.profiles.bind]: [CAPABILITY.binds.bind] } }),
  consoleFeature(FEATURE.teleport),
  consoleFeature(FEATURE.playerInfo, { capabilities: noNeeds(CAPABILITY.playerInfo) }),
  consoleFeature(FEATURE.reputation, { availableIn: LOCAL_AND_SERVER, capabilities: {
    [CAPABILITY.reputation.mine]: [], [CAPABILITY.reputation.relations]: [], [CAPABILITY.reputation.players]: [], [CAPABILITY.reputation.device]: [CAPABILITY.networkSave.watch],
    [CAPABILITY.reputation.entry]: [],
  } }),
  consoleFeature(FEATURE.networkSave, { availableIn: LOCAL_AND_SERVER, capabilities: noNeeds(CAPABILITY.networkSave) }),
  consoleFeature(FEATURE.wire, { capabilities: {
    [CAPABILITY.wire.send]: [], [CAPABILITY.wire.list]: [], [CAPABILITY.wire.help]: [],
    [CAPABILITY.wire.lobby]: [CAPABILITY.wire.send], [CAPABILITY.wire.match]: [CAPABILITY.wire.send],
  } }),
  consoleFeature(FEATURE.health, {
    capabilities: { [CAPABILITY.health.god]: [], [CAPABILITY.health.hp]: [], [CAPABILITY.health.heal]: [], [CAPABILITY.health.revive]: [] },
  }),
  consoleFeature(FEATURE.movement, { capabilities: noNeeds(CAPABILITY.movement) }),
  consoleFeature(FEATURE.guns, { capabilities: noNeeds(CAPABILITY.guns) }),
  consoleFeature(FEATURE.weaponSwap, { capabilities: noNeeds(CAPABILITY.weaponSwap) }),
  consoleFeature(FEATURE.binds, { capabilities: noNeeds(CAPABILITY.binds) }),
  consoleFeature(FEATURE.triggers, { capabilities: noNeeds(CAPABILITY.triggers) }),
  consoleFeature(FEATURE.trace),
  define(FEATURE.mapCache, { capabilities: noNeeds(CAPABILITY.mapCache) }),
  consoleFeature(FEATURE.mapEditor, { requires: [FEATURE.devConsole, FEATURE.mapCache, FEATURE.triggers] }),
  consoleFeature(FEATURE.gameChat, { capabilities: noNeeds(CAPABILITY.gameChat) }),
  consoleFeature(FEATURE.zoom),
  consoleFeature(FEATURE.freeCamera),
  consoleFeature(FEATURE.fps),
  consoleFeature(FEATURE.screenshot, { capabilities: { [CAPABILITY.screenshot.screenshot]: [], [CAPABILITY.screenshot.key]: [CAPABILITY.screenshot.screenshot] } }),
  consoleFeature(FEATURE.netlog, { capabilities: { [CAPABILITY.netlog.status]: [], [CAPABILITY.netlog.show]: [], [CAPABILITY.netlog.runs]: [], [CAPABILITY.netlog.record]: [], [CAPABILITY.netlog.all]: [CAPABILITY.netlog.record], [CAPABILITY.netlog.state]: [CAPABILITY.netlog.record] } }),
  consoleFeature(FEATURE.movelog, {
    availableIn: LOCAL_AND_SERVER,
    capabilities: { [CAPABILITY.movelog.record]: [], [CAPABILITY.movelog.files]: [], [CAPABILITY.movelog.replay]: [CAPABILITY.movelog.record] },
    capabilitiesOff: [CAPABILITY.movelog.replay],
  }),
  consoleFeature(FEATURE.fingerprint, { availableIn: LOCAL_AND_SERVER, capabilities: noNeeds(CAPABILITY.fingerprint) }),
  define(FEATURE.lobbyTaskGuard, { availableIn: LOCAL_ONLY }),
  consoleFeature(FEATURE.scanBypass, { availableIn: LOCAL_AND_SERVER, capabilities: noNeeds(CAPABILITY.scanBypass) }),
  consoleFeature(FEATURE.jsEval, { availableIn: LOCAL_AND_SERVER }),
  define(FEATURE.hooks),
  define(FEATURE.mods, { availableIn: LOCAL_ONLY }),
  define(FEATURE.userFolders, { availableIn: LOCAL_ONLY }),
  define(FEATURE.serverList, { availableIn: LOCAL_ONLY, capabilities: noNeeds(CAPABILITY.serverList) }),
  define(FEATURE.login, { capabilities: { [CAPABILITY.login.accounts]: [], [CAPABILITY.login.site]: [CAPABILITY.login.accounts] } }),
  define(FEATURE.certPinning, { availableIn: LOCAL_ONLY }),
  define(FEATURE.remotePlay, { availableIn: [MODE.remote], unavailableForClients: ONLY_OFFICIAL }),
  define(FEATURE.p2pHost, { availableIn: [MODE.server], unavailableForClients: ONLY_OFFICIAL, capabilities: noNeeds(CAPABILITY.p2pHost) }),
  define(FEATURE.clientSadburst),
  define(FEATURE.clientSadburstErich5),
  define(FEATURE.settingsGuard, { requires: NEEDS_CONSOLE }),
  define(FEATURE.gameSetup),
  define(FEATURE.diagnostics, { capabilities: noNeeds(CAPABILITY.diagnostics) }),
  define(FEATURE.webClient, { availableIn: LOBBY_SERVER_ONLY }),
  define(FEATURE.mapBot, { availableIn: LOBBY_SERVER_ONLY }),
  define(FEATURE.mapUpdate, { availableIn: LOBBY_SERVER_ONLY }),
]);

export const CATALOG_BY_ID: ReadonlyMap<FeatureId, FeatureDefinition> = new Map(CATALOG.map((definition) => [definition.id, definition]));
export const isFeatureId = (value: string): value is FeatureId => CATALOG_BY_ID.has(value as FeatureId);

export const CAPABILITIES: readonly CapabilityDefinition[] = Object.freeze(CATALOG.flatMap((definition) => definition.capabilities));
export const CAPABILITY_BY_ID: ReadonlyMap<string, CapabilityDefinition> = new Map(CAPABILITIES.map((capability) => [capability.id, capability]));
export const isCapabilityId = (value: string): boolean => CAPABILITY_BY_ID.has(value);
