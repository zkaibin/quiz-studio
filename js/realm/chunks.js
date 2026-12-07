// Chunk coordinate system + interest set for streaming / multiplayer AoI.

export function worldToChunk(x, z, chunkSize) {
  const size = Math.max(1, chunkSize | 0);
  return {
    cx: Math.floor(x / size),
    cz: Math.floor(z / size)
  };
}

export function chunkKey(cx, cz) {
  return `${cx},${cz}`;
}

export function parseChunkKey(key) {
  const [cx, cz] = String(key).split(',').map(Number);
  return { cx, cz };
}

export function chunkCenter(cx, cz, chunkSize) {
  return {
    x: (cx + 0.5) * chunkSize,
    z: (cz + 0.5) * chunkSize
  };
}

/** Chebyshev neighborhood around a chunk (square radius). */
export function interestedChunks(cx, cz, radius) {
  const out = [];
  const r = Math.max(0, radius | 0);
  for (let dz = -r; dz <= r; dz++) {
    for (let dx = -r; dx <= r; dx++) {
      out.push({ cx: cx + dx, cz: cz + dz, key: chunkKey(cx + dx, cz + dz) });
    }
  }
  return out;
}

/**
 * Tracks which chunks should be loaded given a focus point.
 * Does not own Three.js meshes — callers react to enter/leave.
 */
export function createChunkStreamer({
  chunkSize = 64,
  radius = 2,
  onEnter = null,
  onLeave = null
} = {}) {
  const loaded = new Set();
  let focus = { cx: 0, cz: 0 };

  function setFocus(x, z) {
    const next = worldToChunk(x, z, chunkSize);
    if (next.cx === focus.cx && next.cz === focus.cz && loaded.size) {
      return { entered: [], left: [] };
    }
    focus = next;
    return reconcile();
  }

  function reconcile() {
    const want = new Set(interestedChunks(focus.cx, focus.cz, radius).map((c) => c.key));
    const entered = [];
    const left = [];
    for (const key of want) {
      if (!loaded.has(key)) {
        loaded.add(key);
        entered.push(parseChunkKey(key));
        onEnter?.(parseChunkKey(key));
      }
    }
    for (const key of [...loaded]) {
      if (!want.has(key)) {
        loaded.delete(key);
        left.push(parseChunkKey(key));
        onLeave?.(parseChunkKey(key));
      }
    }
    return { entered, left, focus: { ...focus }, loaded: [...loaded] };
  }

  function getLoaded() {
    return [...loaded].map(parseChunkKey);
  }

  return {
    chunkSize,
    radius,
    setFocus,
    reconcile,
    getLoaded,
    worldToChunk: (x, z) => worldToChunk(x, z, chunkSize),
    interestedChunks: (cx, cz) => interestedChunks(cx, cz, radius)
  };
}
