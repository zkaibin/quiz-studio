// Rise times in seconds. Release immediately so pedals never fight one another.
export function pedalResponse(previous, pressed, delta, rise) {
  return pressed ? Math.min(1, previous + delta / rise) : 0;
}

export function steeringResponse(current, target, speed, delta) {
  const returning = Math.abs(target) < 0.05 || current * target < 0;
  const rate = returning ? 17 : 13 - 4 * Math.min(1, Math.abs(speed) / 35);
  return current + (target - current) * -Math.expm1(-rate * delta);
}

// Measure frame intervals, not the clamped simulation clock. Require sustained
// headroom before raising resolution. CSS and HUD stay at native resolution.
export function createResolutionController(deviceRatio, mobile, cap = 1.6) {
  const ceiling = Math.min(deviceRatio || 1, cap);
  const floor = Math.min(ceiling, 0.7);
  const budget = mobile ? 1000 / 30 : 1000 / 60;
  let ratio = ceiling;
  let slow = 0;
  let fast = 0;
  return {
    get ratio() { return ratio; },
    sample(ms) {
      if (ms <= 0 || ms > 1000) {
        slow = fast = 0;
        return null;
      }
      slow = ms > budget * 1.2 ? slow + ms : Math.max(0, slow - ms);
      fast = ms < budget * 1.06 ? fast + ms : Math.max(0, fast - 4 * ms);
      if (slow < 1500 && fast < 8000) return null;
      const next = Math.min(ceiling, Math.max(floor, ratio + (slow >= 1500 ? -0.2 : 0.1)));
      slow = fast = 0;
      if (Math.abs(next - ratio) < 0.001) return null;
      ratio = next;
      return ratio;
    }
  };
}

// Damped chassis rotation integrated on the fixed 60 Hz physics clock.
export function chassisSpring() {
  let velocity = 0;
  let angle = 0;
  return {
    reset() { angle = velocity = 0; },
    step(target, dt) {
      velocity += (196 * (target - angle) - 21 * velocity) * dt;
      angle += velocity * dt;
      return angle;
    }
  };
}
