// Lightweight typed event bus for Realm Quest systems.

export function createEventBus() {
  const listeners = new Map();

  function on(type, fn) {
    if (!listeners.has(type)) listeners.set(type, new Set());
    listeners.get(type).add(fn);
    return () => off(type, fn);
  }

  function once(type, fn) {
    const wrap = (payload) => {
      off(type, wrap);
      fn(payload);
    };
    return on(type, wrap);
  }

  function off(type, fn) {
    listeners.get(type)?.delete(fn);
  }

  function emit(type, payload) {
    const set = listeners.get(type);
    if (!set || set.size === 0) return;
    for (const fn of [...set]) {
      try { fn(payload); } catch (err) { console.error(`[realm:event:${type}]`, err); }
    }
  }

  function clear() {
    listeners.clear();
  }

  return { on, once, off, emit, clear };
}

/** Canonical event names — keep stable for mods / multiplayer bridges. */
export const RealmEvents = Object.freeze({
  READY: 'realm:ready',
  MODE: 'realm:mode',
  PROGRESS: 'realm:progress',
  MISSION_COMPLETE: 'realm:missionComplete',
  INTERACT: 'realm:interact',
  CHUNK_ENTER: 'realm:chunkEnter',
  CHUNK_LEAVE: 'realm:chunkLeave',
  PLAYER_SPAWN: 'realm:playerSpawn',
  PLAYER_DESPAWN: 'realm:playerDespawn',
  NET_STATUS: 'realm:netStatus',
  ENTITY_UPSERT: 'realm:entityUpsert',
  ENTITY_REMOVE: 'realm:entityRemove',
  BATTLE_START: 'realm:battleStart',
  BATTLE_END: 'realm:battleEnd',
  TOAST: 'realm:toast'
});
