// First-session lesson. Stored on progress.flags so it survives reload and can be skipped.

export const TUTORIAL_STEPS = [
  {
    id: 'walk',
    kicker: '1 of 5',
    title: 'Walk to the ring',
    body: 'Press W, or hold the ground ahead. Walk into the golden ring.',
    touch: 'Push the MOVE stick, or hold the ground ahead. Walk into the golden ring.'
  },
  {
    id: 'run',
    kicker: '2 of 5',
    title: 'Run',
    body: 'Hold Shift and move. On a phone, push the stick all the way.',
    touch: 'Push the MOVE stick all the way.'
  },
  {
    id: 'jump',
    kicker: '3 of 5',
    title: 'Jump',
    body: 'Tap Space, or the JUMP button.',
    touch: 'Tap the JUMP button.'
  },
  {
    id: 'fly',
    kicker: '4 of 5',
    title: 'Fly where you look',
    body: 'Hold Space to take off. You fly the way the camera looks. A and D turn. Tap Space to land.',
    touch: 'Hold JUMP to take off. You fly the way the camera looks. Drag the stick to turn. Tap JUMP to land.'
  },
  {
    id: 'dummy',
    kicker: '5 of 5',
    title: 'Hit the dummy',
    body: 'Stand next to the training dummy and press J, or PUNCH.',
    touch: 'Stand next to the training dummy and tap PUNCH.'
  }
];

export function tutorialCopy(id, touch) {
  const info = tutorialInfo(id);
  return touch && info.touch ? info.touch : info.body;
}

export function tutorialSkipped(progress) {
  return !!progress?.flags?.tutorialDone;
}

export function tutorialStep(progress) {
  const id = progress?.flags?.tutorialStep;
  if (TUTORIAL_STEPS.some((s) => s.id === id)) return id;
  return TUTORIAL_STEPS[0].id;
}

export function tutorialInfo(id) {
  return TUTORIAL_STEPS.find((s) => s.id === id) || TUTORIAL_STEPS[0];
}

export function nextTutorialStep(id) {
  const i = TUTORIAL_STEPS.findIndex((s) => s.id === id);
  if (i < 0 || i >= TUTORIAL_STEPS.length - 1) return null;
  return TUTORIAL_STEPS[i + 1].id;
}

/**
 * Put the training dummy upright, about 3.2 U in front of the camera.
 * Do not use lookAt: that rolls the dummy onto its side and hides it in the ground.
 */
export function placeTrainingDummy(dummy, player, yaw, groundY) {
  const dist = 3.2;
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  const x = player.x + fx * dist;
  const z = player.z + fz * dist;
  const y = typeof groundY === 'function' ? groundY(x, z) : (groundY || 0);
  dummy.visible = true;
  dummy.scale?.set?.(1, 1, 1);
  if (dummy.position?.set) dummy.position.set(x, y, z);
  else {
    dummy.position = { x, y, z };
  }
  if (dummy.rotation?.set) dummy.rotation.set(0, Math.atan2(player.x - x, player.z - z), 0);
  else if (dummy.rotation) {
    dummy.rotation.x = 0;
    dummy.rotation.y = Math.atan2(player.x - x, player.z - z);
    dummy.rotation.z = 0;
  }
  return { x, y, z };
}

/** Slide the dummy sideways until it is not inside a building. */
export function placeTrainingDummyClear(dummy, player, yaw, groundY, overlaps) {
  let spot = placeTrainingDummy(dummy, player, yaw, groundY);
  if (typeof overlaps !== 'function') return spot;
  for (let i = 0; i < 10 && overlaps(spot.x, spot.z, spot.y); i++) {
    spot = placeTrainingDummy(dummy, player, yaw + (i + 1) * 0.5, groundY);
  }
  return spot;
}

/** First lesson always begins at the plaza spawn. A saved spot is only for after the lesson. */
export function exploreStart(progress, saved, worldSpawn = { x: 0, z: -2 }, goal = null) {
  const plaza = {
    x: Number.isFinite(+worldSpawn?.x) ? +worldSpawn.x : 0,
    z: worldSpawn?.z == null || Number.isNaN(+worldSpawn.z) ? -2 : +worldSpawn.z,
    yaw: +worldSpawn?.yaw || 0
  };
  if (!tutorialSkipped(progress)) return plaza;
  const dist = (point) => {
    if (!point || !Number.isFinite(+point.x) || !Number.isFinite(+point.z)) return Infinity;
    if (!saved || !Number.isFinite(+saved.x) || !Number.isFinite(+saved.z)) return Infinity;
    return Math.hypot(+saved.x - +point.x, +saved.z - +point.z);
  };
  if (saved && Number.isFinite(+saved.x) && Number.isFinite(+saved.z) && (dist(goal) <= 48 || dist(plaza) <= 90)) {
    return { x: +saved.x, z: +saved.z, yaw: +saved.yaw || 0 };
  }
  if (goal && Number.isFinite(+goal.x) && Number.isFinite(+goal.z)) {
    return { x: +goal.x, z: +goal.z - 6, yaw: 0 };
  }
  return plaza;
}

export function markTutorial(progress, step, done = false) {
  const flags = { ...(progress.flags || {}) };
  flags.tutorialStep = step;
  if (done) flags.tutorialDone = true;
  return { ...progress, flags };
}
