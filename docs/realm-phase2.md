# Realm Quest phase 2 graphics checks

Run the [phase 1 checks](realm-phase1.md) and then capture the plaza, portrait, city and lake views from the repository root.

    python scripts/render-realm.py /tmp/realm-views

The capture uses the game page, local Chromium and Python Playwright. It freezes the animation loop after loading both characters, sets a pixel ratio of 1 and a 54° vertical field of view, and records the same camera positions for each revision. It checks for shader errors, trees on the dock and obstacles along the avenue.

| View | Phase 1 calls | Phase 2 calls | Phase 1 triangles | Phase 2 triangles |
| --- | ---: | ---: | ---: | ---: |
| Plaza | 152 | 87 | 131,078 | 51,702 |
| Portrait | 96 | 61 | 109,376 | 48,474 |
| City | 173 | 86 | 134,812 | 50,826 |
| Lake | 101 | 38 | 132,614 | 48,568 |

The separate 390 × 844 touch test uses normal adaptive resolution. SwiftShader starts at a pixel ratio of 0.7 with no touch MSAA. The twelve sorted frame intervals in milliseconds were 283, 283, 300, 300, 317, 333, 367, 400, 417, 433, 450 and 850. Median was 350 ms and nearest-rank p90 was 450 ms, compared with 1,800 and 2,267 ms in phase 1. This timing sample preceded the removal of a tree from the dock. Both workload and drawing resolution changed. Software rendering still misses the 33 ms target. No hardware GPU was available for measurement.

Hardware starts at up to 1.4 device pixels per CSS pixel. Twenty-frame windows above 38 ms reduce resolution. Four consecutive windows below 23 ms raise it. The HUD stays at CSS resolution. Scenery shadows refresh after six world units of movement. A separate ground shadow follows the player. The [surface credits](../assets/realm/CREDITS.md) list the five local WebP assets.
