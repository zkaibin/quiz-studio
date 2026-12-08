# Realm Quest quality analysis

Analysis only. Nothing in this file was committed or pushed.

Realm Quest is a playable prototype with a clean content/kernel sketch wrapped around a single-file toy world. It is far from the two art targets (anime characters, real landscapes) for structural reasons, and the first minute of play is harder and less fun than the mission list suggests. Download size is already fine for GitHub Pages. Draw-call count, a world-sized shadow map, and the lack of collision are the performance and playability limits. A full-planet Gaussian splat would miss both the camera scale and the phone budget. The useful path is: fix play first, put one original VRM character through the existing character interface, then replace one plaza-sized place with a captured scene and an invisible collision mesh, and keep today’s Mini Terra as the fallback.

I read the realm modules, the vendored three.js / three-vrm / three-live kits, and `data/realm/*`. I ran the page locally (`node dev-server.js`), entered as the default avatar, walked with W, and repeated that at a 390×844 phone viewport. This VM has no GPU, so Chrome rendered with SwiftShader. Frame times below are software-rasterizer times and are not desktop or phone fps. Draw calls, triangle counts, texture uploads, buffer sizes, and the CPU time to enter the world are real.

## Architecture

The page is `realm-adventure.html`. It is a static overlay shell (welcome, avatar form, mission list, battle HUD, minimap, touch stick) plus one module, `js/realm-adventure.js`. Three.js r164 is loaded through an import map (`js/vendor/three/three.module.min.js`, 659 KB). Realm Quest does not import `three-vrm`, `GLTFLoader`, or any `.vrm`. Those exist for Arena Clash.

| Piece | Lines | What it actually does |
|---|---:|---|
| `realm-adventure.js` | 798 | Mode machine, HUD, mission completion, the explore `requestAnimationFrame` |
| `realm-explore.js` | 1,039 | Keyboard, touch stick, pinch, hold-to-steer, fly, orbit, camera |
| `realm-character.js` | 1,477 | Procedural body, hair, clothes, sine-wave animation |
| `realm-planet.js` | 684 | The whole Mini Terra mesh. `realm-world.js` is an 8-line re-export |
| `realm-three-live.js` | 397 | Assembles Apache-2.0 google/three-live building parts |
| `realm-combat.js` / `realm-battle.js` | 392 + 167 | A second scene: side-view duel, own renderer, own loop |
| `realm-minimap.js` | 410 | Canvas map aligned to camera yaw |
| `realm-browser-zoom.js` | 311 | Stops iOS Safari from zooming the page |
| `realm-missions.js`, `realm-roster.js`, `realm-progress.js` | 106 + 249 + 147 | Mission list, avatar presets, `localStorage` |
| `realm-google-tiles.js` | 75 | Optional Google Photorealistic 3D Tiles |
| `js/realm/*` | ~830 | Config, events, entities, chunks, solo net, JSON loader |

Content lives in `data/realm/` (`world.json`, `missions.json`, `avatars.json`, `bosses.json`, `manifest.json`). The same missions, presets, and markers are copied again as `FALLBACK_*` arrays inside the JS. `scripts/test-realm-quest.js` is a Node smoke test (no WebGL). It locks the procedural mesh (neck length, outline object names) and the Dragon Ball preset ids.

### How a frame works

`boot()` fetches the JSON pack, starts a solo net adapter, and shows the welcome card. The 3D scene does not exist yet.

Choosing an avatar calls `startExplore()` once:

1. `WebGLRenderer` with antialias, ACES filmic tone mapping, shadows, pixel ratio capped at 1.75.
2. `createRealmWorld()` builds the entire 800×800 map on the click stack.
3. `createExplorer()` binds keyboard, pointer, wheel, and gesture listeners to `window`.
4. The loop `exploreFrame` starts.

Each explore frame caps `dt` at 50 ms, runs locomotion and the camera, animates ocean/clouds/beacons, auto-completes some missions, writes player position into the entity registry and the solo net adapter, saves position every 5 seconds, then renders. Chunk focus is updated every frame. Nothing in the presentation layer listens for `CHUNK_ENTER` / `CHUNK_LEAVE`, so the streamer only bookkeeps a set of keys.

A boss fight cancels that loop, hides the explore canvas, and mounts a second renderer in `#battle-scene`. The fight is a 90-second side-view match. When it ends, that renderer is disposed and explore resumes. The explore world is kept.

The kernel (`js/realm/runtime.js`) is a real, small event bus plus an entity map and a solo WebSocket-shaped adapter. Gameplay does not read it back. Movement, combat, and missions mutate Three objects and `localStorage` directly, then mirror a copy into `publishLocalMove` for a future server. Remote players, if any ever arrived, are drawn as a blue capsule, not as `buildRealmCharacter`.

## Characters

People are procedural meshes. `buildRealmCharacter` stacks spheres, capsules, cones, and boxes under pivot `Group`s named hips, torso, head, arms, and legs. There is no skeleton, no skinning, and no morph targets.

Shading is Three’s `MeshToonMaterial` with one shared 3×1 nearest-filter ramp (dark / mid / white). Every body part calls `mat()`, which allocates a new material even when the color repeats. A black “outline” is a second mesh on the same geometry, `BackSide`, scaled to 1.06. That is the inverted-hull trick. It doubles draws, z-fights at the joints, and cannot follow a skinned mesh later.

Counts for one character, measured by building the meshes in Node:

| Preset | Meshes | Triangles | Outline meshes | Materials | Shadow casters |
|---|---:|---:|---:|---:|---:|
| Default scout | 81 | 15,288 | 34 | 71 | 37 |
| Goku kit | 105 | 14,874 | 46 | 86 | 49 |
| Android 18 kit | 90 | 16,540 | 34 | 81 | 44 |

The face is a sphere skull plus sphere eyes (sclera, iris, pupil, highlight), capsule brows, a sphere nose, and a squashed sphere for lips. Feminine and “glam” presets add a lash box and a blush circle. Hair is a bowl of spheres plus cones. The Goku preset is 14 hand-placed cones. Clothes are extra boxes and toruses (`gi`, `saiyan_armor`, `android18`, `namekian`, `frieza`). Color pickers in the UI recolor hair, outfit, and aura only.

Animation is `animate(dt)` resetting every pivot, then adding sines. Walk and run swing thighs and arms from a stride phase that does scale with speed, so the cycle is not a fixed cartoon loop, but the feet are boxes with no plant and no inverse kinematics. Attack, guard, hit, and victory are the same pivots driven by a timer. Explore calls this every frame. Battle calls `setAnim('punch'|'kick'|'special'|'dash'|'hit'|'guard')` and the same function.

In the live session the default avatar, seen from behind at the default camera, reads as a segmented toy: helmet hair, tube arms, box feet, a cyan additive blob. The walk is a stiff march. Nothing on screen is close to a cel-shaded anime face.

### Assets and licences that are actually in the repo

- **three.js r164** (`js/vendor/three/`), MIT. Realm loads the core bundle only.
- **@pixiv/three-vrm 2.1.2** (`js/vendor/three-vrm/three-vrm.module.min.js`, 144 KB, MIT). The header says it bundles `three-vrm-core`, `three-vrm-materials-mtoon`, the VRM 0.x compat layer, and node constraints. Realm does not import it. Arena Clash does, in `js/arena-vrm.js`.
- **Arena’s runtime VRM** is Seed-san, fetched from the vrm-c CDN, under the VRM Public License 1.0 for model use. It is not stored in the repo. The local fallback `models/arena/anime-base.vrm` is 11 MB, a pixiv sample (`VRM1_Constraint_Twist_Sample.vrm`) under MIT via three-vrm. Realm never requests it.
- **google/three-live** Architecture and Industrial kits, v1.5.1, Apache-2.0, with `NOTICE` and `LICENSE` under `js/vendor/three-live/`. These are parametric wall, roof, window, tank, and dock geometries. Realm does use them.
- **Avatar presets** in `data/realm/avatars.json` are original meshes wearing other people’s identities. Five presets are named Goku, Vegeta, Android 18, Piccolo, and Frieza, with the signature props (widow’s peak, scouter, blonde bob, antennae, cranial horns). `scripts/test-realm-quest.js` asserts those object names. `data/realm/ARCHITECTURE.md` lists “licensed character IP” as a non-goal, and the JSON ships the names anyway. Arena’s README says the fighter kits are recolors, not official models. The names and the silhouettes are still the copyrighted characters. Making these look more like the real designs, in VRoid or otherwise, raises the legal risk on a public kids’ site. Original names and original faces should come before any modeling spend.

`adaptArenaFighterToRealm` in `realm-roster.js` returns `null`. The comment that Arena can be merged later is a stub.

## Terrain and the world

Mini Terra is one `PlaneGeometry(800, 800, 192, 192)`: 37,249 vertices, 73,728 triangles, rotated flat, with `sampleHeight` written into the Y attribute and a vertex color per corner. Biomes are analytic. `continentMask` is a few Gaussians (a home continent, a west blob, an east blob, an archipelago). `sampleBiomes` mixes mountain, forest, desert, lake, river, city, sea, and beach with value noise. `sampleHeight` weights those and flattens a 28-unit plaza at the origin. The mesh is built once, up front. Sampling every vertex took 127 ms in Node on this machine, and the color pass samples biomes a second time, so the click that enters the world pays that twice plus geometry upload.

The slogan in code is “1 world unit ≈ 0.5 km, 800 units ≈ Earth circumference / 100.” The character is 1.7 units tall and buildings are about 10–20 units tall. At 0.5 km per unit the avatar would be 850 m tall. Gameplay scale is a person standing among buildings. The 400 km figure is a theme, not a metric. Walk speed is 8.5 units/s, run 17.5, fly 32–52. Relics sit around 60–80 units from spawn, the shrine near `(18, 92)`. The map the camera can actually use is a small diorama, and most of the 800 square is empty.

What gets scattered, from the same RNG the game uses:

- 79 trees out of 380 attempts (forest weight above 0.22). Each tree is a 7-side cylinder plus 4 spheres, about 460 triangles, and a new `MeshStandardMaterial` per tree.
- 9 rocks out of 140 attempts.
- 14 buildings from `world.json`, each a three-live kit assembly (a sample 12×10×18 building was 13 meshes and 4,092 triangles). If the kit throws, the code falls back to a textured box.
- 3 industrial yards (a sample yard was 8 meshes and 14,588 triangles) and one dock.
- A paver cylinder plaza, three flat lake discs, two river ribbons stuck at `y = -0.15`, 48 cloud spheres, a sky dome, and a decorative globe past the map edge.

Ground appearance is vertex color multiplied by a 256×256 canvas grass texture. The vertex UVs are already `(x + 400) / 16` (about 0–50 across the map) and the material `repeat` is also 50, so the texture tiles on the order of thousands of times. Up close it is speckle, which matches the gray, grid-like plaza in the live view. Rock, sand, and water are the same kind of 256² canvas. Facades are generated per building and then ignored when the kit succeeds, so that work is startup waste.

There is no collision mesh. The player Y is the analytic `sampleHeight`, not a raycast onto the triangles. Between vertices (about 4.2 units apart) the mesh is linear and the function still has high-frequency noise, so feet float or sink. Buildings are planted at the height of their center point and do not follow the slope. Rivers and desert discs are flat cards. The player walks through walls, trees, and water. Lakes are a circle the player stands 0.2 units above.

Markers are a ring, a 14-unit transparent beam, an emissive sphere, and a cone. Spawn is `(0, 2)` and the Realm Guide marker is `(2, 4)`, about 2.8 units away, inside the 12-unit interact radius. In the live session the avatar loaded already standing inside that cyan beam, with the prompt `E · Realm Guide` up, and the beam covering a large part of the first view. The first mission can be completed without walking, and the first impression is a blue column.

The optional Google tiles path (`?googleMapsKey=` or `window.REALM_GOOGLE_MAPS_KEY`) dynamically imports `3d-tiles-renderer@0.4.7` from `esm.sh`, drops the tiles at `(80, -8, -40)` with scale `0.0015`, and does not hide Mini Terra or provide collision. With no key it still returns a message, and `startExplore` toasts that message, so a normal entry tells the player to add a Maps API key. Photorealistic 3D Tiles are a paid, keyed, non-cacheable stream with Google’s attribution rules. They are a poor fit for an offline-capable GitHub Pages game, and the current transform would not line a geocentric tileset up with this flat map anyway.

## Performance

Measured after entering the world and letting the loop settle.

| | Desktop viewport 1440×900, dpr 1 | Phone viewport 390×844, dpr 2 |
|---|---|---|
| Backing store | 1440×900 | 682×1477 (the 1.75 cap) |
| `drawElements` + `drawArrays` | 837 + 19 | 760 + 13 |
| Triangles submitted per frame | ~267,000 | ~249,000 |
| Median frame time | ~620 ms | ~500 ms |

Those frame times are SwiftShader on a machine with no GPU (`ANGLE (Google, Vulkan 1.3.0 (SwiftShader…))`). They mean the scene was animating and drawing, and they are not a prediction of a laptop or a phone. What transfers to real hardware is the submission count.

About 267k triangles is comfortable on a desktop GPU and acceptable on a recent phone. About 800 draw calls is the problem, and the phone viewport only got rid of about 80 of them. The directional shadow camera covers ±320 units at 2048², so casters stay inside the shadow frustum even when the view camera cannot see them, and they are drawn a second time. At 2048 texels across 640 units that is about 3 texels per unit. A 1.7-unit character gets a shadow a few pixels wide, which is why the live view looks unshadowed and flat. Every tree part and almost every limb is its own mesh and, for characters, its own material, so the renderer cannot merge them. There is no `InstancedMesh`.

GPU buffer uploads were about 8.7 MB. The only large `texImage2D` observed was the 2048² shadow map, plus a handful of 1×1 placeholders. Albedo maps are 256² canvases (grass, rock, sand, water, pavers, a 4×256 sky). Texture memory is modest. JS heap after load was about 22 MB at the desktop size and about 39 MB at the phone size.

Load size, cold, from the dev server (it does not gzip):

- HTML 9.6 KB, CSS 19 KB, realm JS and JSON and `city-gfx.js` and the two three-live kits, plus three.js.
- **1.00 MB** decoded for the local resources. Three.js is 674 KB of that, 66%.
- Three.js gzips to **167 KB**. The realm sources gzip to well under 100 KB. On GitHub Pages a realistic transfer is on the order of **250–350 KB** plus Google Fonts (Fraunces and Sora, tens of KB of woff2).
- `three-vrm` and the 11 MB Arena VRM are not on this page.

Entering the world, including the synchronous mesh build, took **374–439 ms** on this CPU. A low-end phone CPU at a few times that cost is a one-to-two-second freeze on the “Save & enter” click, then a scene that still submits ~760 draws at 1.75× MSAA. Desktop discrete GPUs should hold 60 fps on this triangle count. Integrated laptops and phones will spend the frame on driver overhead and the shadow pass. The practical mobile risk is CPU submission and the 2048 shadow map, not the 1 MB download and not the triangle total.

Battle is the cheap scene: two characters and a small stage, and the 800-unit world is not rendered. Explore is the heavy scene.

## Gameplay, controls, camera, bugs

The campaign is seven missions: talk to the guide, collect 3 relics, walk to the lake, walk to the shrine, then three side-view boss fights. XP and level are a bar. That loop can be fun for a few minutes once the verbs are obvious. Right now the verbs are a paragraph.

The welcome card, on both desktop and a phone-shaped window, spends its body on “content packs, chunk interest, net session” and a single run-on control list (WASD, Shift, Space-to-fly, pinch, Q/R, hold-anywhere, minimap steering, and the fight keys). There is no 3D preview of the avatar. The creator is a name field and three color inputs. You see the body only after the world has already built.

What I saw after entering, and what the input code does:

- **The player spawns inside the first objective.** The guide beam fills the view and `E` is already valid. The mission text says “meet the guide in the plaza”; the game has already put you there, inside a translucent cylinder.
- **Hold Space does not hover.** After 260 ms, Space calls `enterFly`, which teleports the body up by 12 units. While Space stays down, vertical wish is `+0.7 * flySpeed`, so the player climbs. The following line that was meant to hover is unreachable because the wish is already non-zero. Releasing Space calls `exitFly` and drops. The toast says “keep holding Jump/Space to stay up.” Holding climbs, and letting go lands. The `F` key toggles flight and can actually hover, and the help text does not mention `F`.
- **Left-click on the world walks.** Hold-to-steer is bound to the canvas. Right-drag orbits. Q and R orbit at a fixed rate. The camera does not follow the avatar’s facing, which avoids a steer feedback loop and also means the view stays wherever it was. There is no camera collision. On a slope or against a kit building the camera passes through geometry. The fly camera jumps to roughly distance 34 and height 22 and looks ahead of the body, which is a hard cut from the on-foot camera (distance about 4.7 at the default zoom).
- **Nothing stops the body.** Buildings, trees, and lake planes are decorative. Combined with fly, the fastest way to “play” is to leave the ground and ignore the map.
- **Mobile explore has a stick, Jump, and E. Mobile battle has nothing.** `beginBattle` hides `#touch-controls`. Fight input is J/K/I/O/U and WASD only. A phone cannot finish the campaign. The phone-sized layout also stacks the minimap, the mission card, and the Missions/Avatar buttons on top of each other, and the zoom chip sits on the interact prompt.
- **Mission rules disagree with the copy, and one path can stick.** Relics auto-collect inside 6 units during the collect mission, and `E` can collect them during any mission. The counter `progress.relics` is never reset. Completion only runs inside the pickup. Collect all five before that mission starts and the mission has nothing left to pick up, so it cannot complete. Reach missions complete by themselves inside 12 units, so “ring the ferry bell” never happens. The collect waypoint aims at the centroid of remaining relics, which can be empty ground between them. The result toast says “rematch from Missions,” and mission rows have no click handler.
- **Overlays do not share one pause.** Opening the avatar card stops the loop. Opening the mission list does not. WASD still moves the player under the modal, because explorer listeners sit on `window`.
- **Boss markers and boss records disagree.** `world.json` places Street Phantom at `(20, 14)`; `bosses.json` says `(18, 8)`. Forest and peak differ too. The fight ignores both and happens in an empty arena, so the world never shows an opponent, but the data is already drifting.
- **The API-key toast fires on every entry** when no key is set, and it replaces the “press E near markers” toast.

The fight itself is readable on a keyboard: punch, kick, dash, special, guard, a stamina bar, a simple CPU. Hits are a number plus a short pose and a few spark spheres. There is no combo, no telegraph you can learn, and no relationship to the place you walked through. For a kids’ quiz site the explore fantasy (walk to a shrine, then a duel) is the right shape. The control surface and the empty map are what make it feel unfinished.

## Code health

Extending art is harder than adding a mission, and extending play is harder than either, because the risky logic is concentrated.

The character return value is already the right seam: `{ root, setAnim, animate, setFacing, dispose }`. Explore and combat only call that. A VRM view can sit behind the same object. That is the first refactor, and it is small.

`realm-explore.js` is the file that will fight back. Keyboard, stick, pinch, iOS `pointercancel` workarounds, hold-to-steer, fly, and the camera are one closure with listeners on `window`. Several of the bugs above live in that closure. Split input, locomotion, and camera before adding a new camera or a new move mode. The iOS comments are there because this already regressed once.

`realm-planet.js` knows how to generate a map and does not know how to collide, stream, or instance. The chunk module is ready and unused. Wiring `CHUNK_ENTER` to load meshes is a project. Using the existing footprints as AABBs, instancing the 79 trees, and sharing materials is a change inside this file and is the performance refactor to do first.

Content is stored twice, and the tests prefer the copy. `test-realm-quest.js` asserts neck dimensions, outline mesh names, and `goku` / `vegeta` / `android18` / `piccolo` / `frieza` part names. A VRM body will fail those assertions until the procedural checks are limited to the fallback builder. The kernel tests (chunks, solo net, entity serialize) pass without the renderer, which is why the architecture doc can describe shards the game does not have.

`realm-adventure.js` is the place missions, HUD, and the loop meet. It is 800 lines and still understandable. It does not need a framework. It does need one “paused” state so overlays, battles, and the explore loop stop arguing.

I would not split the kernel further, and I would not start by merging Arena Clash. Copy the VRM loader pattern from `arena-vrm.js`. Leave Arena’s pose tables and its Seed-san recolors there.

## Recommendations

### Anime characters: VRM or Blender, through the seam that already exists

Keep Three r164 and the vendored `@pixiv/three-vrm` 2.1.2. They match. MToon is already inside that bundle. Add `@pixiv/three-vrm-animation` beside it (it is not vendored today) for VRMA clips. Do not bump Three without bumping three-vrm; MToon breaks across Three revisions.

Model original characters in VRoid Studio and export VRM 1.0, or build in Blender and export with the VRM add-on so the file carries a humanoid rig and MToon. VRoid Hub downloads are per-model licences and do not belong in this public repo. A file the project authors and owns does. One shared body plus swappable hair meshes and MToon color multipliers will carry a roster cheaper than six full files.

Loader, following what Arena already does with `GLTFLoader` + `VRMLoaderPlugin`:

1. `VRMUtils.removeUnnecessaryVertices` / combine morphs, and `rotateVRM0` if a file is still VRM 0.x.
2. Scale the scene so height matches the current ~1.7 units. VRM units are meters, and gameplay units already behave like meters. Ignore `kmPerUnit`.
3. Leave MToon materials alone, including `outlineWidthMode`. That outline is one skinned pass and survives joints. Delete the inverted hull for VRM characters. The current hull is a non-skinned `Mesh` and will not move with a skeleton.
4. Drive **normalized** humanoid bones with `AnimationMixer`, then `vrm.update(dt)` so constraints and spring bones run. Do not aim the sine-wave poser at a VRM. The pivots are not the same.
5. Clips: idle, walk, run, jump, fly, hit, guard, punch, kick, special, victory. VRMA exported from Blender is the clean path. Mixamo FBX can be retargeted in Blender onto the VRM humanoid and exported as VRMA or as a glTF clip. Adobe’s Mixamo licence has historically allowed use inside a project and restricted redistributing the raw library; read the current licence before committing FBX into this public repo. Authoring the dozen clips in Blender avoids that question. Retarget time goes into twist bones and foot sliding, not into the runtime.
6. Expressions: `expressionManager` for blink and a hit face. That is the difference between a sphere eye and an anime face, and it is already in the VRM file.
7. Return the same `{ root, setAnim, animate, dispose }` object. `setAnim` crossfades mixer actions. `animate` does `mixer.update` and `vrm.update`. Explore and battle stay as they are.
8. Keep `buildRealmCharacter` as the `catch` path when the file 404s, the parser throws, or a `prefers-reduced-data` / save-data client skips the download. Arena already has this shape (VRM, then a sprite fallback).

Budget per hero: under about 3 MB, 20–40k triangles, one or two 1024 maps, a handful of MToon draws. The 11 MB pixiv sample already in `models/arena/` is what not to copy. Two such heroes in the battle scene are cheap next to today’s 800 explore draws. Spring bones on a crowd are not required; one player and one boss are enough. On a phone, turn spring bones off if frame time slips, and keep shadows off the VRM (a blob shadow on the ground reads better than the current 3-texel shadow).

A glTF from Blender without MToon can use the existing 3-stop `gradientMap` on a `SkinnedMesh`, plus MToon-style outlines only if you add a material that extrudes along skinned normals. A scaled duplicate mesh will not skin. Prefer exporting VRM so outline, face, and bones arrive together.

Replace the five borrowed names in `avatars.json` and the tests that require their mesh names before anyone models “a better Goku.”

### A landscape that looks real: one place, with a proxy, not a planet

The camera is third-person on a 1.7 m body looking at buildings tens of meters away. A realistic environment at that camera is a plaza, a street, or a park. It is a few million gaussians at most, usually far fewer if you crop it. An 800-unit continent of splats is tens of millions of gaussians and hundreds of megabytes, and this repo’s whole game is 1 MB of script.

Use splats as a hero site the player actually stands in. Keep Mini Terra, or a cheaper mesh, everywhere else.

Practical runtimes, all Three.js friendly:

- **[@sparkjsdev/spark](https://github.com/sparkjsdev/spark)** (World Labs). A splat is an object in the Three scene graph, parented and scaled like a mesh. Compressed `.spz` is the format to ship. It has a WebGL path and a WebGPU path. This is the integration that matches the current renderer most closely: one renderer, the splat under the plaza group, the VRM drawn with the rest of the scene.
- **[mkkellogg/GaussianSplats3D](https://github.com/mkkellogg/GaussianSplats3D)**. MIT, the most widely used Three drop-in, `.ksplat` / `.splat` / `.ply`. Same idea (add a splat scene to the existing renderer). Prefer its GPU sort. The CPU sort will miss a phone frame budget immediately.
- **Luma** (and similar capture tools: Polycam, Postshot, Kiri). Use them to capture and to export. Ship the file yourself as `.spz` or `.ksplat`. Avoid a runtime that depends on their CDN.

Authoring loop: capture a real plaza or park, export a splat and a mesh from the same tool, align them in Blender, decimate the mesh, scale so a door is about 2 units, drop both at the spawn plaza with the same transform.

Collision stays on the mesh. Splats have no surface.

- Invisible decimated mesh (well under 20k triangles) in a layer the camera does not draw, or `visible = false` while staying in the raycast list.
- Each frame, raycast down from the body onto that mesh and set Y from the hit. Where the ray misses, use today’s `sampleHeight`.
- Buildings and tree trunks the player can touch should be boxes or cylinders on that same raycast list, taken from `world.json` footprints for the procedural world.
- Do not use the analytic height as the visual ground and the splat as a different visual ground. That is the current feet-versus-mesh mismatch, made photographic.

Depth compositing is the risk that decides whether the splat is the ground or only the distance. A gaussian cloud sorted back-to-front will pop where it intersects a skinned character. Spark and GaussianSplats3D can test against the mesh depth buffer, and it is still the thing to test on an iPhone before betting the plaza on it. The robust composition is: splat for the shells and facades the body does not intersect, mesh (or the decimated proxy with a baked texture) for the ground and the doorway the body walks through, blob shadow under the character. If the depth composite fails on a device, unload the splat and show Mini Terra. The mission loop does not need the splat.

Size and phone limits, for this kind of site:

- GitHub warns around 100 MB per file. Stay far under that. Extra art budget for the whole game: about **8–15 MB** compressed, not a second 11 MB VRM times six.
- One plaza splat: **300k–800k gaussians**, `.spz` or `.ksplat`, target **4–8 MB**. Uncompressed `.ply` is often 50–150 MB for the same scene and should not be committed.
- Decoded GPU cost is on the order of tens of megabytes for that range (roughly 50–100 bytes resident per gaussian, depending on the renderer). Treat **about 1 million splats, or ~100 MB extra GPU memory, as the line where iOS Safari starts crashing** tab-by-tab. Default the splat off when `navigator.deviceMemory <= 2`, `navigator.connection.saveData`, or `(pointer: coarse)` combined with a small screen. Offer it as a quality toggle on desktop.
- Sort cost dominates. A few hundred thousand splats, GPU-sorted, can fit in a 16 ms desktop frame beside a VRM. On a phone, budget the splat at a few milliseconds and keep the 2048 shadow map off while it is on. Two full-screen effects (splat sort + world shadow + MSAA at 1.75 dpr) will not all fit.
- Do not also leave the 73k-triangle terrain, 79 unique trees, and the splat all visible in the same plaza. Hide or stencil the procedural ground under the capture.

A baked photogrammetry glTF (50–150k triangles, lightmaps, 1–3 MB) is the better ground plane if splat/mesh depth is unreliable, with the splat used only as the far shell. That still looks like a real place at this camera, and collision is the mesh itself.

Google 3D Tiles should stay behind the key, should stop toasting when the key is absent, and should not be the plan for “real landscapes.”

### Fallback so the game still plays

Three independent switches, all defaulting to what already ships:

1. **Character.** Try the VRM. On failure or save-data, `buildRealmCharacter`. Battle and explore already share the interface.
2. **Place.** Try the plaza splat (and its proxy) only if the device gate passes and the file loads and the shader links. Otherwise `createRealmWorld` as it is today. Missions, markers, and relics stay on the gameplay coordinates either way. The proxy and `sampleHeight` must agree at the plaza boundary so the player does not step off a cliff at the edge of the capture.
3. **Shadows and springs.** Off on coarse pointers and whenever the splat is on. The blob shadow under the character stays.

No CDN in the critical path. Seed-san, `esm.sh`, and a Maps key are all current ways the related code leaves the static site. A Pages deploy should play with the network blocked.

## Order and effort

These are implementation sizes for someone who already has this repo open, one change at a time, with the existing Node smoke test updated as the assertions move. They are not a calendar.

**Phase A — make the current game pleasant. About 4–7 engineer-days.** `realm-explore.js`, `realm-adventure.js`, `realm-planet.js`, `realm-combat.js`, the CSS.

- Move spawn out of the guide beam and shrink beacons so they read as markers.
- One control story: WASD and the stick move relative to the camera, right-drag or a second finger orbits, Space jumps, a Fly button toggles hover, climb and descend are separate. Delete hold-to-walk on every pixel, or keep it only on the minimap.
- Raycast the camera against buildings and terrain. Raycast the feet onto the terrain mesh.
- AABB collision from `world.json` footprints and a radius on trees.
- Battle buttons for punch, kick, special, guard, dash. Fix the phone HUD overlaps.
- One paused flag for every overlay. Fix the relic counter so pre-collected relics cannot stall Forest Relics, and either make mission rows start a rematch or remove that toast. Stop toasting the Maps key.
- Instance the trees, share character materials by color, and make the shadow frustum a small map that follows the player (1024 is enough) or turn shadows off on phones.

This phase changes how the game feels, and it removes the draw-call pile that would otherwise sit under any new art.

**Phase B — one original anime character. About 5–9 engineer-days plus VRoid/Blender time.** New `realm-vrm.js`, vendored `three-vrm-animation`, one `.vrm` under ~3 MB, a few VRMA clips.

- Wrapper with the existing return shape, procedural fallback, idle/walk/run/jump/fly good enough that the explore loop looks animated. Blink via expressions. MToon outlines, no hull.
- Tests assert the interface and the fallback builder, not a neck radius and not a scouter mesh.

**Phase C — a small original roster and fight clips. About 8–14 engineer-days plus art.** Four characters, one shared clip set, hit and attack clips, borrowed names removed from JSON and tests. Still one rig scale, so battle AI does not change.

**Phase D — one real place. About 6–10 engineer-days plus capture and cleanup.** A plaza-sized `.spz` (or a baked glTF if the device matrix says so), aligned proxy, device gate, Mini Terra everywhere outside that rect and on failure. Re-measure draw calls and a phone GPU before adding a second site.

**Phase E — only after the game is fun to finish.** Either listen to `CHUNK_ENTER` and actually stream props, or delete the unused multiplayer surface so the next editor does not build on it. Larger than A–D, and players will not feel it until there is more than 79 trees to stream.

## Risks

- **Licences.** A more accurate Goku is a worse legal position than the current cones. VRoid Hub models and Mixamo source files need a pass before they land in a public repo. three-vrm and three-live are fine (MIT and Apache-2.0). Seed-san’s VRM Public License is for Arena’s CDN load, not a default avatar to redistribute.
- **Version lock.** three-vrm 2.1.2 with Three r164 is a matched pair. An unrelated Three upgrade will break MToon.
- **Phones.** MToon outlines, spring bones, an 800-draw world, a 2048 shadow map, and a splat sort will not fit together. Phase A has to land before Phase D, and the device gate has to default closed.
- **Splat depth and memory.** Intersections pop, and iOS kills the tab when the decode is too big. The proxy mesh and the Mini Terra fallback are the mitigation, and they have to be tested on a real phone. This VM cannot show that fps.
- **Scale fiction.** Building a 400 km splat because `kmPerUnit` says 0.5 produces an asset that cannot be the ground the 1.7-unit character stands on.
- **Input regressions.** `realm-explore.js` is full of iOS exception cases. A control cleanup needs a pass on a phone, not only Chrome’s device metrics.
- **Tests that freeze the prototype.** Shipping a VRM without narrowing `test-realm-quest.js` will fail CI on purpose.
- **Google tiles as a shortcut.** Cost, key handling, licensing, the `esm.sh` import, and the `0.0015` scale. Leave the hook, and do not build the world on it.

The quality gap is real, and it is mostly that the picture on screen is still the procedural prototype: capsule people, a vertex-color continent, a shadow map the size of the map, and a first camera placed inside a mission beam. The download is small, the character API is ready for a real rig, and a single captured plaza is the right size for “a landscape that looks real” on GitHub Pages. Playability survives if every new asset has the current builder and the current planet underneath it.
