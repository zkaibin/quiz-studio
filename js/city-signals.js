/**
 * Intersection signal phases + soft traffic-rule enforcement for the player.
 */

const CYCLE = 40; // seconds full cycle
const GREEN = 16;
const AMBER = 2.2;
// remainder = red

function hashId(id) {
  let h = 2166136261;
  const s = String(id);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

/**
 * Create a signal controller bound to a road graph.
 * NS approaches share one phase; EW the opposing phase (simple 2-phase).
 */
export function createSignalController(graph) {
  const offsets = new Map();
  if (graph?.signalIds) {
    for (const id of graph.signalIds) {
      offsets.set(id, hashId(id) * CYCLE);
    }
  }

  function localTime(nodeId,approachHeading=0){
    const ns=Math.abs(Math.cos(approachHeading))>=Math.abs(Math.sin(approachHeading));
    return (_now+(offsets.get(nodeId)||0)+(ns?0:CYCLE/2))%CYCLE;
  }

  function crossingAt(id,heading){
    const local=localTime(id,heading);
    // Wait for vehicles to clear, then walk between opposite pavements.
    const trip=Math.floor((_now+(offsets.get(id)||0)+(Math.abs(Math.cos(heading))<0.7?CYCLE/2:0))/CYCLE);
    const progress=Math.min(1,Math.max(0,(local-21)/17));
    return trip%2?1-progress:progress;
  }

  function phaseAt(nodeId, approachHeading = 0) {
    if (!offsets.has(nodeId)) return 'green';
    const local=localTime(nodeId,approachHeading);
    if (local < GREEN) return 'green';
    if (local < GREEN + AMBER) return 'amber';
    return 'red';
  }

  let _now = 0;

  function setTime(clock) {
    _now = (Number(clock) || 0);
  }

  return {
    setTime,
    phaseAt,crossingAt,
    get size() { return offsets.size; }
  };
}

export function createRuleTracker() {
  return {
    redLights: 0,
    wrongWay: 0,
    speeding: 0,
    lastViolation: null,
    flash: 0,
    scorePenalty: 0
  };
}

export function resetRuleTracker(rules) {
  rules.redLights = 0;
  rules.wrongWay = 0;
  rules.speeding = 0;
  rules.lastViolation = null;
  rules.flash = 0;
  rules.scorePenalty = 0;
  rules._redCool=rules._wrongAcc=rules._speedAcc=0;
  return rules;
}

/**
 * Soft enforcement tick. Mutates `rules`. Returns optional HUD event.
 * @param {{
 *   rules: object,
 *   signals: object|null,
 *   graph: object|null,
 *   x: number, z: number, heading: number, speed: number,
 *   delta: number,
 *   speedLimit?: number,
 *   nearestNode?: object|null,
 *   onRoad?: boolean,
 *   roadHeading?: number|null
 * }} opts
 */
export function stepTrafficRules(opts) {
  const {
    rules,
    signals = null,
    x = 0,
    z = 0,
    heading = 0,
    speed = 0,
    delta = 0,
    speedLimit = 22, // ~80 km/h
    nearestNode = null,
    onRoad = true,
    roadHeading = null
  } = opts;

  rules.flash = Math.max(0, rules.flash - delta);
  const absSpeed = Math.abs(speed);
  let event = null;

  // Speeding (soft): only ticket when clearly over for a moment.
  if (onRoad && absSpeed > speedLimit * 1.35) {
    rules._speedAcc = (rules._speedAcc || 0) + delta;
    if (rules._speedAcc > 2.5) {
      rules._speedAcc = 0;
      rules.speeding += 1;
      rules.scorePenalty += 1;
      rules.lastViolation = 'speeding';
      rules.flash = 1.6;
      event = { type: 'speeding', label: 'Speed check' };
    }
  } else {
    rules._speedAcc = Math.max(0, (rules._speedAcc || 0) - delta * 0.5);
  }

  // Wrong-way: heading opposing road by > ~120°.
  if (onRoad && roadHeading != null && absSpeed > 6) {
    const d = Math.abs(Math.atan2(Math.sin(heading - roadHeading), Math.cos(heading - roadHeading)));
    if (d > 2.2) {
      rules._wrongAcc = (rules._wrongAcc || 0) + delta;
      if (rules._wrongAcc > 1.4) {
        rules._wrongAcc = 0;
        rules.wrongWay += 1;
        rules.scorePenalty += 2;
        rules.lastViolation = 'wrong-way';
        rules.flash = 1.8;
        event = { type: 'wrong-way', label: 'Wrong way' };
      }
    } else {
      rules._wrongAcc = 0;
    }
  }

  // Red light: approaching a signal node closely while moving into it on red.
  if (signals && nearestNode && absSpeed > 4) {
    const dist = Math.hypot(nearestNode.x - x, nearestNode.z - z);
    if (dist < 14) {
      const phase = signals.phaseAt(nearestNode.id, heading);
      if (phase === 'red') {
        // Entering the junction box.
        if (dist < 7) {
          rules._redCool = rules._redCool || 0;
          if (rules._redCool <= 0) {
            rules._redCool = 4;
            rules.redLights += 1;
            rules.scorePenalty += 3;
            rules.lastViolation = 'red-light';
            rules.flash = 2.2;
            event = { type: 'red-light', label: 'Red light' };
          }
        }
      }
    }
  }
  rules._redCool = Math.max(0, (rules._redCool || 0) - delta);

  return event;
}

export function rulesSummary(rules) {
  if (!rules) return '';
  const parts = [];
  if (rules.redLights) parts.push(`${rules.redLights} red`);
  if (rules.wrongWay) parts.push(`${rules.wrongWay} wrong-way`);
  if (rules.speeding) parts.push(`${rules.speeding} speed`);
  return parts.join(' · ');
}
