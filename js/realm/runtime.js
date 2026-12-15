// Realm Quest runtime — composes config, content, entities, chunks, and net.
import { createRealmConfig, configFromLocation } from './config.js';
import { createEventBus, RealmEvents } from './events.js';
import {
  createEntityRegistry, makePlayerEntity, makeInteractableEntity, transformComponent
} from './entities.js';
import { createChunkStreamer } from './chunks.js';
import { createNetSession } from './net.js';
import { loadRealmContent, getMissionFromPack, getAvatarFromPack, getBossFromPack } from './content.js?cast2';

export {
  RealmEvents,
  createRealmConfig,
  configFromLocation,
  getMissionFromPack,
  getAvatarFromPack,
  getBossFromPack
};

/**
 * Boot the scalable realm kernel (no rendering). UI / Three layers subscribe to events.
 */
export async function createRealmRuntime(options = {}) {
  const config = options.config || configFromLocation();
  const bus = createEventBus();
  const entities = createEntityRegistry();
  const content = await loadRealmContent(config.contentBase);

  // Merge world-driven streaming knobs
  if (content.world?.chunkSize) config.chunkSize = content.world.chunkSize;
  if (content.world?.streamRadiusChunks != null) {
    config.streamRadiusChunks = content.world.streamRadiusChunks;
  }

  const chunks = createChunkStreamer({
    chunkSize: config.chunkSize,
    radius: config.streamRadiusChunks,
    onEnter: (chunk) => bus.emit(RealmEvents.CHUNK_ENTER, chunk),
    onLeave: (chunk) => bus.emit(RealmEvents.CHUNK_LEAVE, chunk)
  });

  const net = createNetSession(config, {
    onEvent: (evt) => {
      if (evt.type === 'status') bus.emit(RealmEvents.NET_STATUS, evt.payload);
      if (evt.type === 'presence') {
        if (evt.payload.op === 'upsert') {
          const p = evt.payload.presence;
          const ent = entities.upsert({
            id: `remote_${p.netId}`,
            type: 'player',
            tags: ['player', 'remote'],
            components: {
              transform: { ...p.transform },
              avatar: p.avatar,
              net: { netId: p.netId, authority: 'remote' },
              anim: { moving: !!p.moving, name: p.anim || 'idle' }
            }
          });
          bus.emit(RealmEvents.ENTITY_UPSERT, ent);
          bus.emit(RealmEvents.PLAYER_SPAWN, ent);
        }
        if (evt.payload.op === 'remove') {
          const id = `remote_${evt.payload.netId}`;
          entities.remove(id);
          bus.emit(RealmEvents.ENTITY_REMOVE, { id });
          bus.emit(RealmEvents.PLAYER_DESPAWN, { id, netId: evt.payload.netId });
        }
      }
    }
  });

  function registerWorldInteractables() {
    for (const m of content.world?.markers || []) {
      entities.add(makeInteractableEntity({
        id: `marker_${m.id}`,
        kind: m.kind || 'landmark',
        transform: transformComponent(m.x, 0, m.z),
        meta: { markerId: m.id, label: m.label, bossId: m.bossId || null, color: m.color }
      }));
    }
    for (const r of content.world?.relics || []) {
      entities.add(makeInteractableEntity({
        id: `relic_${r.id}`,
        kind: 'relic',
        transform: transformComponent(r.x, 0, r.z),
        meta: { relicId: r.id }
      }));
    }
  }

  function spawnLocalPlayer({ avatar, transform } = {}) {
    const spawn = transform || {
      x: content.world?.spawn?.x || 0,
      y: 0,
      z: content.world?.spawn?.z || 2,
      yaw: 0
    };
    const player = makePlayerEntity({
      id: 'local_player',
      netId: net.netId,
      local: true,
      transform: transformComponent(spawn.x, spawn.y || 0, spawn.z, spawn.yaw || 0),
      avatar: avatar || null
    });
    entities.upsert(player);
    bus.emit(RealmEvents.PLAYER_SPAWN, player);
    bus.emit(RealmEvents.ENTITY_UPSERT, player);
    net.sendIntent({
      type: 'avatar',
      avatar,
      displayName: avatar?.name || 'Traveler'
    });
    return player;
  }

  function publishLocalMove(transform, { moving = false, anim = 'idle' } = {}) {
    const player = entities.get('local_player');
    if (player) {
      player.components.transform = { ...player.components.transform, ...transform };
      player.components.anim = { moving, name: anim };
      bus.emit(RealmEvents.ENTITY_UPSERT, player);
    }
    net.sendIntent({ type: 'move', transform, moving, anim });
    const diff = chunks.setFocus(transform.x, transform.z);
    return diff;
  }

  async function start() {
    registerWorldInteractables();
    await net.connect();
    net.startTicks();
    bus.emit(RealmEvents.READY, {
      config,
      contentSummary: {
        missions: content.missions.length,
        avatars: content.avatars.length,
        bosses: content.bosses.length,
        worldSize: content.world?.size,
        fromFallback: !!content.fromFallback
      },
      net: net.getSnapshot()
    });
    return true;
  }

  function dispose() {
    net.disconnect();
    entities.clear();
    bus.clear();
  }

  return {
    config,
    bus,
    entities,
    chunks,
    net,
    content,
    events: RealmEvents,
    start,
    dispose,
    spawnLocalPlayer,
    publishLocalMove,
    getMission: (id) => getMissionFromPack(content, id),
    getAvatar: (id) => getAvatarFromPack(content, id),
    getBoss: (id) => getBossFromPack(content, id)
  };
}
