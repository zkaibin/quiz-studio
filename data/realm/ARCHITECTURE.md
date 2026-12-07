# Realm Quest — scalable architecture

Target: commercial-grade browser virtual world with room to grow features, map scale, and concurrent players.

## Layers

| Layer | Responsibility | Today | Next |
|---|---|---|---|
| Content (`data/realm/*.json`) | Missions, avatars, bosses, world markers | Versioned JSON | CMS / live ops packs |
| Kernel (`js/realm/*`) | Config, events, entities, chunks, net | Solo runtime | Shard-aware services |
| Presentation (`realm-*.js`, Three.js) | Rendering, input, HUD, battles | Local client | LOD / streaming meshes |
| Persistence | Progress schema v1 localStorage | Local | Cloud save + inventory |
| Network | `NetSession` adapter | Solo adapter | Authoritative websocket shard |

## Multiplayer path

1. Keep all gameplay intents flowing through `net.sendIntent(...)`.
2. Render remotes from `entities` tagged `remote` (presence upserts).
3. Use chunk interest (`createChunkStreamer`) as Area-of-Interest for who to replicate.
4. Flip `config.netMode` to `websocket` and deploy a shard server that:
   - authenticates players
   - validates movement / mission rewards
   - broadcasts presence within interested chunks
   - instances boss battles into private match rooms

Solo and multiplayer share the same client surface so features stay dual-mode.

## World scale path

- World params live in `world.json` (`size`, `chunkSize`, `streamRadiusChunks`).
- Height/biome sampling stays pure functions; mesh builds can move per-chunk.
- Chunk enter/leave events already fire for streaming hooks.

## Feature expansion path

- Add content files + schemaVersion bumps; loaders ignore unknown fields.
- Register new interactable kinds as entities (`makeInteractableEntity`).
- Subscribe to `RealmEvents` instead of hard-wiring UI to systems.
- Battles remain a mode swap; later they can be net-instanced rooms.

## Characters & combat

Realm Quest uses **native procedural characters** (`js/realm-character.js`) and
**native combat** (`js/realm-combat.js`). Arena Clash VRM/fighters are intentionally
not required. A future merge can adapt Arena kits through `adaptArenaFighterToRealm`
in `realm-roster.js` without rewriting the explore/battle loops.

## Mini Terra (~1/100 Earth)

Default world (`js/realm-planet.js`) is a continental playable surface sized like
Earth circumference / 100 (see `PLANET_META`). Biomes include city, forest, desert,
mountain, lake, river, beach, and sea. Locomotion supports walk, run, and flight.

## google/three-live Domain Kits

Mini Terra city/dock/industrial props reuse Apache-2.0 parametric parts from
[`google/three-live`](https://github.com/google/three-live) Domain Kits:

- Vendored: `js/vendor/three-live/kit-architecture.js`, `kit-industrial.js` (+ NOTICE/LICENSE)
- Assembler: `js/realm-three-live.js` → walls/roofs/doors/windows/columns, tanks/racks/barriers
- Fallback: simple box buildings if kits fail to install

## Google Photorealistic 3D Tiles (optional)

`js/realm-google-tiles.js` can attach a NASA-AMMOS `3d-tiles-renderer` preview when
a Maps Tile API key is provided (`?googleMapsKey=` or `window.REALM_GOOGLE_MAPS_KEY`).
Without a key, Mini Terra remains the sole world — no paid API required to play.

## Non-goals (for now)

- Full authoritative physics server
- Cross-shard seamless transfer
- Licensed character IP
- Hard dependency on Arena Clash assets
