# Agent notes

For HTML, CSS, and client-side JavaScript, use the Modern Web Guidance skill at `.agents/skills/modern-web-guidance` before writing UI or browser code. Search and retrieve guides with `npx modern-web-guidance@latest` (the skill fetches current guides; do not vendor them). Skip the chrome-extensions skill.

Do not use it for backend work, data or build scripts, or vendored libraries under `js/vendor`.

## Realm Quest visuals and animation

For Realm Quest visual and animation work, follow the measure, build, render, compare loop. Take screenshots from the same camera before calling something done. Change one cause per pass.

The stack is vanilla JavaScript, Three.js r164, VRM, and Spark splats on GitHub Pages. Stay on that renderer. Godot, Unity, and Blender pipeline skills are not installed.

| Skill | Use it when |
|---|---|
| `gamedev-visual-iteration` | A scene or character already exists and must get closer to a look. Rank one discrepancy, fix it, and re-render. Optional Pillow helpers are in `references/refmatch/`. |
| `gamedev-verification` | You are about to say the work is done. A process exiting 0 is not evidence. Open the page and look. |
| `gamedev-camera` | Framing, field of view, follow distance, or a camera that fights the player. |
| `gamedev-locomotion` | Walking or turning feels slippery, heavy, or late. Keep the numbers in the existing Three.js player. The samples are not GDScript to paste in. |
| `gamedev-lighting` | The realm reads flat, shadows cost too much, or a time of day needs a full preset. This is engine-agnostic key, fill, and rim, not a Godot settings pass. |
| `gamedev-vfx-impact` | A hit connects but has no weight. Time the flash, freeze, and shake in the first 250 ms. |
| `gamedev-performance` | Frame time is over budget, or a new effect needs a limit before it is added. Measure on the software WebGL path as well as a GPU. |
| `light-shallow-focus-groves` | The forest needs canopy gaps, depth bands, and sun shafts around the hero. |
| `3d-sky-rays` | Shafts should be cut by roofs or leaves. Fit the existing r164 renderer. |
| `build-ultra-realistic-game-interiors` | A walkable room must hold up when the camera moves. Lock the view, score it, and change one cause. |

Licenses and sources are in `.agents/skills/THIRD-PARTY-NOTICES.md`.
