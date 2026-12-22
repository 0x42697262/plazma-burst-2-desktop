import type { WrapperParts } from './feature-parts.ts';
import { netlogWrapper } from '#features/netlog/wrapper.ts';
import { movelogWrapper } from '#features/movelog/wrapper.ts';
import { movelogReplayPart } from '#features/movelog/wrapper.ts';
import { fingerprintWrapper } from '#features/fingerprint/wrapper.ts';
import { networkSaveWrapper } from '#features/network_save/wrapper.ts';
import { screenshotWrapper } from '#features/screenshot/wrapper.ts';
import { modsWrapper } from '#features/mods/wrapper.ts';
import { settingsGuardWrapper } from '#features/settings_guard/wrapper.ts';
import { createMapCacheWrapper } from '#features/map_cache/wrapper.ts';
import { createHooksWrapper } from '#features/hooks/wrapper.ts';
import { serverListPart } from '#features/server_list/wrapper.ts';
import { remotePlayPart } from '#features/remote_play/wrapper.ts';
import { p2pHostPart } from '#features/p2p_host/wrapper.ts';
import { gameSetupPart } from '#features/game_setup/wrapper.ts';
import { diagnosticsPart } from '#features/diagnostics/wrapper.ts';
import { userFoldersPart } from '#features/user_folders/wrapper.ts';

export const WRAPPER_PARTS: WrapperParts = Object.freeze({
  netlogWrapper,
  movelogWrapper,
  movelogReplayPart,
  fingerprintWrapper,
  networkSaveWrapper,
  screenshotWrapper,
  modsWrapper,
  settingsGuardWrapper,
  createMapCacheWrapper,
  createHooksWrapper,
  serverListPart,
  remotePlayPart,
  p2pHostPart,
  gameSetupPart,
  diagnosticsPart,
  userFoldersPart,
});
