# Realm Quest phase 1 checks

Run from the repository root. Node 24 runs the campaign, controller, duel and GLB checks.

    npm run test:realm
    npm run test:realm-cast

For the browser checks install Python Playwright and Chromium. Set CHROMIUM to the browser executable if it is outside /usr/bin/chromium. Each run uses a fresh browser context. The forest check seeds a post-duel save and moves the player to three main-world relics using the debug view, then verifies the reward and Lake Dock waypoint.

    python scripts/check-realm-phase1.py
    python scripts/check-realm-phase1.py --forest

The default check starts a local server, opens the plaza, verifies the hero and guide, checks touch lesson visibility and skips to the guide. It records twelve animation frame intervals. Pass the deployed site base URL with a trailing slash as the first argument to check a deployment. Add --quick to skip frame sampling.

## Plaza baseline

At 390 × 844 CSS pixels with touch emulation, Chromium software WebGL and the initial camera, the first phase 1 sample reported 96 draw calls and 109,376 triangles. Sorted frame intervals in milliseconds were 1450, 1450, 1467, 1500, 1583, 1750, 1850, 1883, 2083, 2200, 2267 and 2400. Median was 1800 ms and nearest-rank p90 was 2267 ms. The mobile target is 33 ms. Repeat on physical devices and on the same software renderer before comparing graphics changes. The older results used a different viewport and scene.
