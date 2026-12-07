// Network session abstraction — solo today, websocket/webrtc adapters later.
import { createEntityId } from './entities.js';
import { worldToChunk, chunkKey, interestedChunks } from './chunks.js';

/**
 * @typedef {object} NetPresence
 * @property {string} netId
 * @property {string} displayName
 * @property {object} transform
 * @property {object|null} avatar
 * @property {string} anim
 * @property {boolean} moving
 */

export function createLocalPlayerId() {
  try {
    const key = 'realmQuestPlayerId';
    let id = localStorage.getItem(key);
    if (!id) {
      id = createEntityId('pid');
      localStorage.setItem(key, id);
    }
    return id;
  } catch {
    return createEntityId('pid');
  }
}

function emptyRemoteMap() {
  return new Map();
}

/**
 * Solo / offline adapter — same surface as a future multiplayer backend.
 * Simulates tick + presence so the client path stays identical.
 */
export function createSoloNetAdapter({
  playerId,
  displayName = 'Traveler',
  chunkSize = 64,
  interestRadius = 2,
  tickHz = 20,
  onEvent = null
} = {}) {
  const netId = playerId || createLocalPlayerId();
  let status = 'disconnected';
  let self = {
    netId,
    displayName,
    transform: { x: 0, y: 0, z: 0, yaw: 0 },
    avatar: null,
    anim: 'idle',
    moving: false,
    chunk: '0,0'
  };
  const remotes = emptyRemoteMap();
  let tickTimer = null;
  let seq = 0;

  function emit(type, payload) {
    onEvent?.({ type, payload, seq: ++seq });
  }

  async function connect() {
    status = 'connecting';
    emit('status', { status });
    status = 'ready';
    emit('status', { status, netId, mode: 'solo' });
    emit('hello', { netId, displayName, authority: 'client' });
    return { netId, mode: 'solo' };
  }

  function disconnect() {
    if (tickTimer) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
    status = 'disconnected';
    remotes.clear();
    emit('status', { status });
  }

  function startTicks() {
    if (tickTimer) return;
    const ms = Math.max(50, Math.floor(1000 / Math.max(1, tickHz)));
    tickTimer = setInterval(() => {
      emit('tick', {
        t: Date.now(),
        self,
        remotes: [...remotes.values()],
        interest: interestedChunks(
          worldToChunk(self.transform.x, self.transform.z, chunkSize).cx,
          worldToChunk(self.transform.x, self.transform.z, chunkSize).cz,
          interestRadius
        )
      });
    }, ms);
  }

  /** Client → server intent (movement, interact, battle challenge). */
  function sendIntent(intent) {
    emit('intent', { netId, intent, t: Date.now() });
    // Solo: apply locally as acknowledged
    if (intent?.type === 'move' && intent.transform) {
      self.transform = { ...self.transform, ...intent.transform };
      self.moving = !!intent.moving;
      self.anim = intent.anim || (self.moving ? 'walk' : 'idle');
      const c = worldToChunk(self.transform.x, self.transform.z, chunkSize);
      self.chunk = chunkKey(c.cx, c.cz);
      emit('ack', { kind: 'move', transform: self.transform });
    }
    if (intent?.type === 'avatar') {
      self.avatar = intent.avatar || null;
      self.displayName = intent.displayName || self.displayName;
      emit('ack', { kind: 'avatar' });
    }
    if (intent?.type === 'interact') {
      emit('worldEvent', { kind: 'interact', ...intent });
    }
    if (intent?.type === 'battle') {
      emit('worldEvent', { kind: 'battle', ...intent });
    }
  }

  /** Inject a simulated remote (for harness / future bots). */
  function debugSpawnRemote(presence) {
    if (!presence?.netId) return;
    remotes.set(presence.netId, presence);
    emit('presence', { op: 'upsert', presence });
  }

  function debugRemoveRemote(remoteId) {
    remotes.delete(remoteId);
    emit('presence', { op: 'remove', netId: remoteId });
  }

  function getSnapshot() {
    return {
      mode: 'solo',
      status,
      netId,
      self: { ...self },
      remotes: [...remotes.values()]
    };
  }

  return {
    mode: 'solo',
    connect,
    disconnect,
    startTicks,
    sendIntent,
    getSnapshot,
    debugSpawnRemote,
    debugRemoveRemote,
    get netId() { return netId; },
    get status() { return status; }
  };
}

/**
 * Placeholder for commercial multiplayer.
 * Keep signature identical to solo adapter so runtime can swap by config.netMode.
 */
export function createWebsocketNetAdapter({
  url,
  playerId,
  onEvent = null
} = {}) {
  const netId = playerId || createLocalPlayerId();
  let status = 'disconnected';
  let socket = null;

  function emit(type, payload) {
    onEvent?.({ type, payload });
  }

  async function connect() {
    if (!url) {
      throw new Error('Websocket net adapter requires config.netUrl');
    }
    status = 'connecting';
    emit('status', { status, mode: 'websocket' });
    // Intentionally not opening a socket yet — commercial backend TBD.
    // Callers should gate on config.features.multiplayer && netUrl.
    status = 'unavailable';
    emit('status', {
      status,
      mode: 'websocket',
      message: 'Multiplayer backend not deployed. Use netMode=solo.'
    });
    return { netId, mode: 'websocket', status };
  }

  function disconnect() {
    socket?.close?.();
    socket = null;
    status = 'disconnected';
    emit('status', { status });
  }

  function startTicks() {}
  function sendIntent(intent) {
    emit('intentDropped', { reason: 'unavailable', intent });
  }
  function getSnapshot() {
    return { mode: 'websocket', status, netId, self: null, remotes: [] };
  }

  return {
    mode: 'websocket',
    connect,
    disconnect,
    startTicks,
    sendIntent,
    getSnapshot,
    get netId() { return netId; },
    get status() { return status; }
  };
}

export function createNetSession(config, handlers = {}) {
  const playerId = createLocalPlayerId();
  const onEvent = (evt) => handlers.onEvent?.(evt);
  if (config.netMode === 'websocket' && config.features?.multiplayer) {
    return createWebsocketNetAdapter({
      url: config.netUrl,
      playerId,
      onEvent
    });
  }
  return createSoloNetAdapter({
    playerId,
    chunkSize: config.chunkSize,
    interestRadius: config.streamRadiusChunks,
    tickHz: config.tickHz,
    onEvent
  });
}
