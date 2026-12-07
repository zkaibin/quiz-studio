// Optional Google Photorealistic 3D Tiles integration (NASA-AMMOS 3d-tiles-renderer).
// Requires a Maps Tile API key. Without a key, Mini Terra remains the default world.
//
// Enable with: ?googleMapsKey=YOUR_KEY  or window.REALM_GOOGLE_MAPS_KEY
// Docs: https://developers.google.com/maps/documentation/tile/3d-tiles

export function resolveGoogleMapsKey(search = typeof location !== 'undefined' ? location.search : '') {
  try {
    if (typeof window !== 'undefined' && window.REALM_GOOGLE_MAPS_KEY) {
      return String(window.REALM_GOOGLE_MAPS_KEY);
    }
  } catch { /* ignore */ }
  const params = new URLSearchParams(search);
  return params.get('googleMapsKey') || params.get('mapsKey') || '';
}

/**
 * Attempt to mount a Google Photorealistic tiles preview near the player.
 * Returns null when unavailable (no key / CDN failure) — callers keep Mini Terra.
 */
export async function tryCreateGoogleTilesLayer({ scene, camera, renderer, key }) {
  const apiToken = key || resolveGoogleMapsKey();
  if (!apiToken) {
    return {
      ok: false,
      reason: 'missing_key',
      message: 'Mini Terra active. Add ?googleMapsKey=… to preview Google Photorealistic 3D Tiles.'
    };
  }

  try {
    const mod = await import('https://esm.sh/3d-tiles-renderer@0.4.7/three');
    const plugins = await import('https://esm.sh/3d-tiles-renderer@0.4.7/core/plugins');
    const { TilesRenderer } = mod;
    const { GoogleCloudAuthPlugin } = plugins;

    const tiles = new TilesRenderer();
    tiles.registerPlugin(new GoogleCloudAuthPlugin({
      apiToken,
      autoRefreshToken: true,
      useRecommendedSettings: true
    }));
    tiles.setCamera(camera);
    tiles.setResolutionFromRenderer(camera, renderer);
    scene.add(tiles.group);

    // Place a local preview patch east of spawn (does not replace Mini Terra).
    tiles.group.position.set(80, -8, -40);
    tiles.group.scale.setScalar(0.0015);

    return {
      ok: true,
      tiles,
      update() {
        camera.updateMatrixWorld();
        tiles.setCamera(camera);
        tiles.setResolutionFromRenderer(camera, renderer);
        tiles.update();
      },
      dispose() {
        scene.remove(tiles.group);
        tiles.dispose?.();
      },
      message: 'Google Photorealistic 3D Tiles preview attached (experimental).'
    };
  } catch (err) {
    console.warn('Google 3D Tiles unavailable', err);
    return {
      ok: false,
      reason: 'load_failed',
      message: 'Could not load 3d-tiles-renderer — continuing on Mini Terra.',
      error: String(err?.message || err)
    };
  }
}
