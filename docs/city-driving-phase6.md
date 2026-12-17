# City Driving graphics

To compare the two main views, start a Singapore District drive with the Civic, select Night and Rain, then press C to switch between Chase, Cockpit and Aerial. The pause menu and drive setup share the same preferences. Weather changes visibility and highlights without changing tyre physics.

| Preset | Maximum device pixel ratio | Shadow texture | Wet-road reflections |
|---|---:|---:|---|
| Battery saver | 0.85 | 512 | Environment |
| Balanced | 1.15 | 1024 | Environment |
| Automatic (default) | 1.6 | 1024 for coarse pointers, otherwise 2048 | Environment |
| High detail | 2 | 2048 | Live near the ground on wet District and Open City streets |

All presets retain adaptive resolution. Battery saver also reduces rain streaks and disables layered cloud noise. Live reflections render an extra camera pass capped at 768 × 640. They assume the flat road height of the current Earth maps. Disable this pass or provide a local road plane before introducing sloped roads in Phase 7. The other modes retain environment reflections.

## Vehicle assets

The showroom and game use the GLBs in `assets/city-cars`. The geometry generator also provides the fallback during loading. Keep wheel names, front pivots, paint and tail materials intact. Flying effects remain in the runtime model.

From the repository root, with Node 22 and the matching Three.js exporter in a temporary directory, run the following.

```sh
npm install --prefix /tmp/city-export --ignore-scripts three@0.164.1
node scripts/build-city-cars.mjs /tmp/city-export/node_modules/three
npm run test:city-driving
npm run test:city-osm
```

Inspect the showroom in front and rear views and test color changes. Check wet roads, camera cycling, pause and resume, switching to dry conditions, and portrait and landscape controls. Use real hardware for performance measurements. Software rendering can verify shader output but cannot establish phone or laptop frame rates.
