// Entity registry — shared for local props, players, and future remote actors.

let nextLocalId = 1;

export function createEntityId(prefix = 'e') {
  return `${prefix}_${nextLocalId++}_${Math.random().toString(36).slice(2, 7)}`;
}

export function createEntityRegistry() {
  const byId = new Map();
  const byTag = new Map();

  function add(entity) {
    if (!entity?.id) throw new Error('entity requires id');
    byId.set(entity.id, entity);
    for (const tag of entity.tags || []) {
      if (!byTag.has(tag)) byTag.set(tag, new Set());
      byTag.get(tag).add(entity.id);
    }
    return entity;
  }

  function remove(id) {
    const ent = byId.get(id);
    if (!ent) return false;
    byId.delete(id);
    for (const tag of ent.tags || []) {
      byTag.get(tag)?.delete(id);
    }
    return true;
  }

  function get(id) {
    return byId.get(id) || null;
  }

  function all() {
    return [...byId.values()];
  }

  function withTag(tag) {
    const ids = byTag.get(tag);
    if (!ids) return [];
    return [...ids].map((id) => byId.get(id)).filter(Boolean);
  }

  function upsert(partial) {
    const existing = byId.get(partial.id);
    if (!existing) return add({ tags: [], components: {}, ...partial });
    Object.assign(existing, partial);
    if (partial.components) {
      existing.components = { ...existing.components, ...partial.components };
    }
    return existing;
  }

  function clear() {
    byId.clear();
    byTag.clear();
  }

  /** Snapshot for net replication / save checkpoints. */
  function serialize(filterFn = null) {
    const list = all().filter((e) => (filterFn ? filterFn(e) : true));
    return list.map((e) => ({
      id: e.id,
      type: e.type,
      tags: [...(e.tags || [])],
      components: { ...(e.components || {}) }
    }));
  }

  return { add, remove, get, all, withTag, upsert, clear, serialize };
}

/** Helpers for common component shapes. */
export function transformComponent(x = 0, y = 0, z = 0, yaw = 0) {
  return { x, y, z, yaw };
}

export function makePlayerEntity({ id, netId = null, local = true, transform, avatar = null }) {
  return {
    id: id || createEntityId('player'),
    type: 'player',
    tags: local ? ['player', 'local'] : ['player', 'remote'],
    components: {
      transform: transform || transformComponent(),
      avatar: avatar || null,
      net: { netId, authority: local ? 'client' : 'remote', lastAck: 0 },
      anim: { moving: false, name: 'idle' }
    }
  };
}

export function makeInteractableEntity({ id, kind, transform, meta = {} }) {
  return {
    id: id || createEntityId('fx'),
    type: 'interactable',
    tags: ['interactable', kind].filter(Boolean),
    components: {
      transform: transform || transformComponent(),
      interact: { kind, ...meta }
    }
  };
}
