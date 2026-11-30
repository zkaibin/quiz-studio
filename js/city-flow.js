/**
 * Living traffic on a road graph for open / real city modes.
 * Agents path along edges, gap-keep, and recycle outside a player bubble.
 */
import * as THREE from './vendor/three/three.module.min.js';
import { buildVehicle, disposeVehicle, VEHICLE_TYPES } from './city-vehicles.js';
import {
  nearestGraphNode,
  pickForwardEdge,
  pointOnEdge
} from './city-road-graph.js';

const TYPE_WEIGHTS = Object.entries(VEHICLE_TYPES).map(([id, t]) => [id, t.weight || 1]);

function pickWeighted(rand, list) {
  const total = list.reduce((s, [, w]) => s + w, 0);
  let r = rand() * total;
  for (const [item, w] of list) {
    r -= w;
    if (r <= 0) return item;
  }
  return list[0][0];
}

function wrapDelta(d, size) {
  if (!size) return d;
  let v = d;
  if (Math.abs(v) > size * 0.5) v -= size * Math.round(v / size);
  return v;
}

function wrapCoord(v, size) {
  if (!size) return v;
  return ((v % size) + size) % size;
}

export function createCityFlow({ scene, rand = Math.random }) {
  const agents = [];
  let graph = null;
  let driveSide = 'left';
  let wrapSize = 0;
  let active = false;
  const BUBBLE = 520;
  const KEEP = 380;
  const TARGET_COUNT = 28;

  function laneOffset() {
    // Left-hand: drive on the left of centre (negative lateral in our +right convention).
    const mag = 3.6 + rand() * 1.4;
    return driveSide === 'left' ? -mag : mag;
  }

  function clear() {
    for (const a of agents) {
      scene.remove(a.model);
      disposeVehicle(a.model);
    }
    agents.length = 0;
  }

  function setGraph(next, { drive = 'left', wrap = 0 } = {}) {
    clear();
    graph = next;
    driveSide = drive || 'left';
    wrapSize = wrap || 0;
    active = !!(graph && graph.nodes.size > 4);
  }

  function setActive(on) {
    active = !!on && !!graph;
    if (!active) {
      for (const a of agents) a.model.visible = false;
    }
  }

  function spawnNear(px, pz) {
    if (!graph) return null;
    // Prefer a random node inside the bubble.
    const ids = [...graph.nodes.keys()];
    let node = null;
    for (let attempt = 0; attempt < 12; attempt++) {
      const cand = graph.nodes.get(ids[Math.floor(rand() * ids.length)]);
      if (!cand?.edges?.length) continue;
      let dx = cand.x - px;
      let dz = cand.z - pz;
      dx = wrapDelta(dx, wrapSize);
      dz = wrapDelta(dz, wrapSize);
      const d = Math.hypot(dx, dz);
      if (d > 60 && d < BUBBLE) { node = cand; break; }
    }
    if (!node) node = nearestGraphNode(graph, px + (rand() - 0.5) * 200, pz + (rand() - 0.5) * 200, BUBBLE);
    if (!node?.edges?.length) return null;

    const edge = pickForwardEdge(node, rand() * Math.PI * 2, rand);
    if (!edge) return null;
    const type = pickWeighted(rand, TYPE_WEIGHTS);
    const info = VEHICLE_TYPES[type];
    const color = info.colors[Math.floor(rand() * info.colors.length)];
    const model = buildVehicle(type, color);
    scene.add(model);
    const cruise = (info.speed?.[0] || 12) + rand() * ((info.speed?.[1] || 18) - (info.speed?.[0] || 12));
    const t = rand() * 0.7;
    const lane = laneOffset();
    const pose = pointOnEdge(graph, edge, t, lane);
    model.position.set(pose.x, 0, pose.z);
    model.rotation.y = -pose.heading;
    const agent = {
      model,
      type,
      edge,
      t,
      lane,
      cruise: cruise * 0.85,
      speed: cruise * 0.7,
      heading: pose.heading,
      x: pose.x,
      z: pose.z,
      halfLen: model.userData.halfLen || 2.2,
      halfWidth: model.userData.halfWidth || 0.9,
      cooldown: 0,
      wait: 0,
      kind: 'flow'
    };
    agents.push(agent);
    return agent;
  }

  function ensurePopulation(px, pz) {
    if (!active || !graph) return;
    while (agents.length < TARGET_COUNT) spawnNear(px, pz);
  }

  function recycleFar(px, pz) {
    for (let i = agents.length - 1; i >= 0; i--) {
      const a = agents[i];
      let dx = a.x - px;
      let dz = a.z - pz;
      dx = wrapDelta(dx, wrapSize);
      dz = wrapDelta(dz, wrapSize);
      if (Math.hypot(dx, dz) > BUBBLE + 80) {
        scene.remove(a.model);
        disposeVehicle(a.model);
        agents.splice(i, 1);
      }
    }
    ensurePopulation(px, pz);
  }

  function gapAhead(agent) {
    let best = Infinity;
    for (const o of agents) {
      if (o === agent) continue;
      if (o.edge?.id !== agent.edge?.id) continue;
      const dt = o.t - agent.t;
      if (dt > 0.002 && dt < best) best = dt;
    }
    if (best === Infinity) return 40;
    return best * (agent.edge?.length || 40);
  }

  function advanceAgent(a, delta, signals) {
    a.cooldown = Math.max(0, a.cooldown - delta);
    a.wait = Math.max(0, a.wait - delta);
    const gap = gapAhead(a);
    let target = a.cruise;
    if (gap < 14) target = Math.min(target, Math.max(0, (gap - 4) * 1.1));
    if (gap < 5) target = 0;

    // Approach signal at destination node.
    if (signals && a.t > 0.72) {
      const light = signals.phaseAt?.(a.edge.to, a.edge.heading);
      if (light && (light === 'red' || light === 'amber')) {
        target = Math.min(target, a.t > 0.9 ? 0 : target * 0.25);
        if (a.t > 0.92 && light === 'red') a.wait = Math.max(a.wait, 0.2);
      }
    }
    if (a.wait > 0) target = 0;

    a.speed += Math.sign(target - a.speed) * Math.min(Math.abs(target - a.speed), 6 * delta);
    const dist = a.speed * delta;
    const len = Math.max(4, a.edge.length);
    a.t += dist / len;

    while (a.t >= 1) {
      a.t -= 1;
      const node = graph.nodes.get(a.edge.to);
      if (!node) { a.t = 0.5; break; }
      // Signal hard stop — wait for green before leaving the junction.
      if (signals) {
        const light = signals.phaseAt?.(node.id, a.edge.heading);
        if (light === 'red') {
          a.t = 0.98;
          a.speed = 0;
          a.wait = 0.4;
          break;
        }
      }
      const next = pickForwardEdge(node, a.heading, rand, a.edge.from);
      if (!next) break;
      a.edge = next;
    }

    const pose = pointOnEdge(graph, a.edge, a.t, a.lane);
    a.x = wrapCoord(pose.x, wrapSize);
    a.z = wrapCoord(pose.z, wrapSize);
    a.heading = pose.heading;
    a.model.visible = true;
    a.model.position.set(a.x, 0, a.z);
    a.model.rotation.y = -a.heading;
  }

  function update(delta, { x = 0, z = 0, signals = null } = {}) {
    if (!active || !graph) return;
    recycleFar(x, z);
    for (const a of agents) advanceAgent(a, delta, signals);
  }

  /** Simple circle vs AABB-ish player collision. */
  function findCollision(px, pz, heading, halfLen = 2.3, halfWidth = 0.95) {
    const sx = Math.sin(heading);
    const cz = Math.cos(heading);
    for (const a of agents) {
      if (!a.model.visible) continue;
      let dx = a.x - px;
      let dz = a.z - pz;
      dx = wrapDelta(dx, wrapSize);
      dz = wrapDelta(dz, wrapSize);
      const localZ = dx * sx + dz * (-cz); // along heading
      const localX = dx * cz + dz * sx;
      const limZ = halfLen + a.halfLen;
      const limX = halfWidth + a.halfWidth;
      if (Math.abs(localZ) < limZ && Math.abs(localX) < limX) return a;
    }
    return null;
  }

  function resolveCollision(agent, px) {
    if (!agent) return;
    agent.speed *= 0.3;
    agent.cooldown = 1.2;
    agent.t = Math.max(0, agent.t - 0.04);
  }

  return {
    get agents() { return agents; },
    get ready() { return active && !!graph; },
    setGraph,
    setActive,
    clear,
    update,
    findCollision,
    resolveCollision,
    ensurePopulation
  };
}
