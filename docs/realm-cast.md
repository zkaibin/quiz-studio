# Realm Quest character pipeline

Serve the repository over HTTP and visit `realm-cast.html` to view each character without loading the world. Use `?hero=ren_kai&move=roundhouse` to open a specific model and animation. The viewer supports pause, scrubbing, orbit, portrait, and direct downloads.

The GLBs contain articulated rigid meshes with local transform tracks, baked vertex colours and the glTF unlit material extension. Each has the same twenty named clips. Some names deliberately share motion, such as guard/block and special/blast. Root travel, landing, collision, cooldowns and hit detection stay in the game. The runtime applies palette overrides using triangle ranges in mesh node extras. The viewer shows original colours.

Run from the repository root with Python 3, NumPy and SciPy to regenerate the files.

    python scripts/build-realm-cast.py
    python scripts/build-realm-cast.py --only ren_kai
    python scripts/build-arena.py

Shared fighters live only in `assets/realm/cast/`. Realm Quest, Arena Clash and Motion Studio load that same GLB path.

Check clip playback, motion bounds and runtime loading with Node 24.

    npm run test:realm-cast
    npm run test:realm

Check the default game at `realm-adventure.html?debug=1`. The debug hero should have kind glb once loaded. All devices use the same GLBs. The previous lab URL redirects to Motion Studio.

For a new motion, add a duration and pose in the generator, bake the cast, then inspect it in the viewer before mapping the game action. For a new character, add a preset to the roster with matching ID, palettes and dimensions and update the generator if the design needs new geometry. Bosses share the appearance of their roster counterpart.
