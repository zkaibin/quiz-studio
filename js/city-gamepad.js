/**
 * Gamepad poller for City Driving — analog steer + triggers.
 */

const DEADZONE = 0.12;

function applyDeadzone(v, dz = DEADZONE) {
  const a = Math.abs(v);
  if (a < dz) return 0;
  const sign = v < 0 ? -1 : 1;
  return sign * ((a - dz) / (1 - dz));
}

/** Mild response curve so fine steer stays precise. */
function steerCurve(v) {
  const a = Math.abs(v);
  const shaped = a * a * (3 - 2 * a); // smoothstep
  return Math.sign(v) * (0.35 * a + 0.65 * shaped);
}

export function createGamepad() {
  let index = null;
  let lastSteer = 0;

  function pickPad() {
    const pads = typeof navigator !== 'undefined' && navigator.getGamepads
      ? navigator.getGamepads()
      : [];
    if (index != null && pads[index]) return pads[index];
    for (let i = 0; i < pads.length; i++) {
      if (pads[i]) {
        index = i;
        return pads[i];
      }
    }
    index = null;
    return null;
  }

  function sample() {
    const pad = pickPad();
    if (!pad) {
      lastSteer = 0;
      return {
        connected: false,
        steer: 0,
        gas: false,
        brake: false,
        reverse: false,
        nitro: false,
        gasAxis: 0,
        brakeAxis: 0
      };
    }

    const ax0 = applyDeadzone(pad.axes[0] || 0);
    // Some pads expose triggers as axes 2/5 or buttons 6/7.
    let gasAxis = 0;
    let brakeAxis = 0;
    if (pad.buttons[7]) gasAxis = pad.buttons[7].value || (pad.buttons[7].pressed ? 1 : 0);
    if (pad.buttons[6]) brakeAxis = pad.buttons[6].value || (pad.buttons[6].pressed ? 1 : 0);
    if (!gasAxis && pad.axes.length > 2) {
      const t = pad.axes[2];
      if (typeof t === 'number') gasAxis = Math.max(0, (t + 1) * 0.5);
    }
    if (!brakeAxis && pad.axes.length > 5) {
      const t = pad.axes[5];
      if (typeof t === 'number') brakeAxis = Math.max(0, (t + 1) * 0.5);
    }

    const dpadLeft = pad.buttons[14]?.pressed;
    const dpadRight = pad.buttons[15]?.pressed;
    const dpadSteer = (dpadRight ? 1 : 0) - (dpadLeft ? 1 : 0);
    const steer = steerCurve(ax0 || dpadSteer);
    lastSteer = steer;

    const faceA = !!pad.buttons[0]?.pressed; // A / cross — gas fallback
    const faceB = !!pad.buttons[1]?.pressed; // B — brake/reverse
    const faceX = !!pad.buttons[2]?.pressed;
    const lb = !!pad.buttons[4]?.pressed;
    const rb = !!pad.buttons[5]?.pressed;

    return {
      connected: true,
      steer,
      gas: gasAxis > 0.15 || faceA,
      brake: brakeAxis > 0.15 || faceB,
      reverse: faceB && gasAxis < 0.1 && brakeAxis < 0.15,
      nitro: rb || faceX || lb,
      gasAxis,
      brakeAxis,
      rumble: (mag = 0.4, ms = 80) => {
        try {
          pad.vibrationActuator?.playEffect?.('dual-rumble', {
            startDelay: 0,
            duration: ms,
            weakMagnitude: mag * 0.5,
            strongMagnitude: mag
          });
        } catch (error) { /* no haptics */ }
      }
    };
  }

  return {
    sample,
    get lastSteer() { return lastSteer; }
  };
}
