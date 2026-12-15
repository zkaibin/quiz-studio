// Versioned content loader for Realm Quest (JSON under data/realm).

function hexToNum(v) {
  if (typeof v === 'number') return v >>> 0;
  if (typeof v !== 'string') return 0xffffff;
  const s = v.trim().replace('#', '');
  return parseInt(s, 16) >>> 0;
}

function normalizeVisual(visual = {}) {
  const out = { ...visual };
  for (const key of Object.keys(out)) {
    if (typeof out[key] === 'string' && /^#?[0-9a-fA-F]{6}$/.test(out[key].trim())) {
      out[key] = hexToNum(out[key]);
    }
  }
  return out;
}

async function fetchJson(url) {
  const res = await fetch(url, {cache: "no-cache"});
  if (!res.ok) throw new Error(`Failed to load ${url}: ${res.status}`);
  return res.json();
}

/** Fallback embedded content if fetch fails (file:// or offline). */
function embeddedFallback() {
  return {
    manifest: {
      schemaVersion: 1,
      id: 'realm-quest',
      features: { multiplayer: false, chunkStreaming: true, battles: true, avatarCreator: true }
    },
    world: {
      schemaVersion: 1,
      size: 220,
      segment: 128,
      chunkSize: 64,
      streamRadiusChunks: 2,
      spawn: { x: 0, z: 2 },
      markers: [],
      relics: [],
      buildings: []
    },
    missions: { schemaVersion: 1, missions: [] },
    avatars: { schemaVersion: 1, presets: [] },
    bosses: { schemaVersion: 1, bosses: [] },
    fromFallback: true
  };
}

let cache = null;

export async function loadRealmContent(base = 'data/realm') {
  if (cache && cache.base === base) return cache.pack;
  try {
    const manifest = await fetchJson(`${base}/manifest.json`);
    const files = manifest.content || {};
    const [world, missions, avatars, bosses] = await Promise.all([
      fetchJson(`${base}/${files.world || 'world.json'}`),
      fetchJson(`${base}/${files.missions || 'missions.json'}`),
      fetchJson(`${base}/${files.avatars || 'avatars.json'}`),
      fetchJson(`${base}/${files.bosses || 'bosses.json'}`)
    ]);

    const presets = (avatars.presets || []).map((p) => ({
      ...p,
      visual: normalizeVisual(p.visual)
    }));
    const bossList = (bosses.bosses || []).map((b) => ({
      ...b,
      visual: normalizeVisual(b.visual)
    }));

    const pack = {
      manifest,
      world,
      missions: missions.missions || [],
      avatars: presets,
      bosses: bossList,
      fromFallback: false
    };
    cache = { base, pack };
    return pack;
  } catch (err) {
    console.warn('Realm content fetch failed; using module fallbacks.', err);
    const pack = embeddedFallback();
    cache = { base, pack };
    return pack;
  }
}

export function clearContentCache() {
  cache = null;
}

export function getMissionFromPack(pack, id) {
  const list = pack.missions || [];
  return list.find((m) => m.id === id) || list[0] || null;
}

export function getAvatarFromPack(pack, id) {
  const list = pack.avatars || [];
  return list.find((p) => p.id === id) || list[0] || null;
}

export function getBossFromPack(pack, id) {
  return (pack.bosses || []).find((b) => b.id === id) || null;
}
