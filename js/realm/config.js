// Realm Quest runtime config + feature flags (commercial expansion surface).

export const REALM_SCHEMA_VERSION = 1;
export const CONTENT_BASE = 'data/realm';

/** Tunable defaults; override via createRealmConfig(partial). */
export const DEFAULT_REALM_CONFIG = Object.freeze({
  schemaVersion: REALM_SCHEMA_VERSION,
  contentBase: CONTENT_BASE,
  // Networking: 'solo' today; future 'websocket' | 'webrtc'
  netMode: 'solo',
  netUrl: '',
  maxPlayersPerShard: 32,
  // World scale / streaming
  chunkSize: 64,
  streamRadiusChunks: 2,
  // Simulation
  tickHz: 20,
  clientPredict: true,
  // Persistence
  progressKey: 'realmQuestProgress',
  cloudSave: false,
  // Features
  features: Object.freeze({
    multiplayer: false,
    chunkStreaming: true,
    battles: true,
    avatarCreator: true,
    remoteAvatars: true
  })
});

export function createRealmConfig(overrides = {}) {
  const features = {
    ...DEFAULT_REALM_CONFIG.features,
    ...(overrides.features || {})
  };
  return {
    ...DEFAULT_REALM_CONFIG,
    ...overrides,
    features
  };
}

/** Query string overrides for playtests: ?realmNet=solo&realmMp=1 */
export function configFromLocation(search = typeof location !== 'undefined' ? location.search : '') {
  const params = new URLSearchParams(search);
  const overrides = {};
  if (params.has('realmNet')) overrides.netMode = params.get('realmNet');
  if (params.get('realmMp') === '1') {
    overrides.features = { multiplayer: true, remoteAvatars: true };
  }
  if (params.has('realmChunks')) {
    overrides.streamRadiusChunks = Math.max(1, Number(params.get('realmChunks')) || 2);
  }
  return createRealmConfig(overrides);
}
