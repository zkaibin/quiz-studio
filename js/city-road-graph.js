/**
 * Road network graphs for open-city grids and OSM polyline packs.
 * Used by living traffic + signal systems.
 */

import {
  PITCH, GRID, SIZE, currentCity, avenueX, streetZ, usesOrganicLayout
} from './city-map.js';

function nodeKey(i, j) {
  return `${i},${j}`;
}

function dist2(ax, az, bx, bz) {
  const dx = ax - bx;
  const dz = az - bz;
  return dx * dx + dz * dz;
}

/**
 * Build a directed-ish undirected grid graph for the current free city.
 * Nodes sit at avenue×street intersections; edges follow organic centre lines.
 */
export function buildGridRoadGraph(city = currentCity()) {
  const grid = city.grid ?? GRID;
  const pitch = PITCH;
  const nodes = new Map();
  const edges = [];

  const addNode = (i, j) => {
    const id = nodeKey(i, j);
    if (nodes.has(id)) return nodes.get(id);
    // Solve organic intersection approximately.
    let x = i * pitch;
    let z = j * pitch;
    if (usesOrganicLayout(city)) {
      z = streetZ(j, x, city);
      x = avenueX(i, z, city);
      z = streetZ(j, x, city);
      x = avenueX(i, z, city);
    }
    const n = { id, i, j, x, z, edges: [] };
    nodes.set(id, n);
    return n;
  };

  for (let i = 0; i <= grid; i++) {
    for (let j = 0; j <= grid; j++) addNode(i, j);
  }

  const link = (a, b, axis) => {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const length = Math.hypot(dx, dz) || pitch;
    const heading = Math.atan2(dx, -dz);
    const e = {
      id: `${a.id}->${b.id}`,
      from: a.id,
      to: b.id,
      axis,
      length,
      heading,
      width: 28
    };
    a.edges.push(e);
    edges.push(e);
    // Reverse
    const er = {
      id: `${b.id}->${a.id}`,
      from: b.id,
      to: a.id,
      axis,
      length,
      heading: Math.atan2(-dx, dz),
      width: 28
    };
    b.edges.push(er);
    edges.push(er);
  };

  for (let i = 0; i <= grid; i++) {
    for (let j = 0; j < grid; j++) {
      link(nodes.get(nodeKey(i, j)), nodes.get(nodeKey(i, j + 1)), 'ns');
    }
  }
  for (let j = 0; j <= grid; j++) {
    for (let i = 0; i < grid; i++) {
      link(nodes.get(nodeKey(i, j)), nodes.get(nodeKey(i + 1, j)), 'ew');
    }
  }

  return {
    kind: 'grid',
    terrain:usesOrganicLayout(city)?city:null,
    cityId: city.id,
    wrap: !!city.wrap,
    size: city.wrap ? SIZE : pitch * grid,
    drive: city.drive || 'left',
    nodes,
    edges,
    signalIds: [...nodes.keys()]
  };
}

/**
 * Build a graph from OSM-style roads: [{ w, p: [x,z,x,z,…] }, …].
 * Nearby vertices within `snap` metres are welded so crossings connect.
 */
export function buildPolylineRoadGraph(roads = [], { snap = 10 } = {}) {
  const nodes = new Map();
  const edges = [];
  const buckets = new Map();
  const cell = Math.max(4, snap);
  let seq = 0;

  const bucketKey = (x, z) => `${Math.floor(x / cell)},${Math.floor(z / cell)}`;

  const findNear = (x, z) => {
    const bi = Math.floor(x / cell);
    const bj = Math.floor(z / cell);
    let best = null;
    let bestD = snap * snap;
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        const list = buckets.get(`${bi + di},${bj + dj}`);
        if (!list) continue;
        for (const id of list) {
          const n = nodes.get(id);
          const d = dist2(n.x, n.z, x, z);
          if (d < bestD) { bestD = d; best = n; }
        }
      }
    }
    return best;
  };

  const ensureNode = (x, z) => {
    const hit = findNear(x, z);
    if (hit) return hit;
    const id = `n${seq++}`;
    const n = { id, i: 0, j: 0, x, z, edges: [] };
    nodes.set(id, n);
    const bk = bucketKey(x, z);
    if (!buckets.has(bk)) buckets.set(bk, []);
    buckets.get(bk).push(id);
    return n;
  };

  for (const r of roads) {
    const p = r.p;
    if (!p || p.length < 4) continue;
    const w = Math.max(4, r.w || 8);
    let prev = null;
    for (let i = 0; i + 1 < p.length; i += 2) {
      const n = ensureNode(p[i], p[i + 1]);
      if (prev && prev.id !== n.id) {
        const dx = n.x - prev.x;
        const dz = n.z - prev.z;
        const length = Math.hypot(dx, dz);
        if (length < 2) { prev = n; continue; }
        const heading = Math.atan2(dx, -dz);
        const e = {
          id: `${prev.id}->${n.id}`,
          from: prev.id,
          to: n.id,
          axis: Math.abs(dx) >= Math.abs(dz) ? 'ew' : 'ns',
          length,
          heading,
          width: w
        };
        prev.edges.push(e);
        edges.push(e);
        const er = {
          id: `${n.id}->${prev.id}`,
          from: n.id,
          to: prev.id,
          axis: e.axis,
          length,
          heading: Math.atan2(-dx, dz),
          width: w
        };
        n.edges.push(er);
        edges.push(er);
      }
      prev = n;
    }
  }

  // Signal candidates: degree ≥ 3 junctions.
  const signalIds = [];
  for (const n of nodes.values()) {
    const uniq = new Set(n.edges.map((e) => e.to));
    if (uniq.size >= 3) signalIds.push(n.id);
  }

  return {
    kind: 'poly',
    cityId: null,
    wrap: false,
    size: 0,
    drive: 'left',
    nodes,
    edges,
    signalIds
  };
}

/** Nearest graph node to a world point (linear scan — graphs are modest). */
export function nearestGraphNode(graph, x, z, maxDist = 80) {
  if (!graph) return null;
  let best = null;
  let bestD = maxDist * maxDist;
  for (const n of graph.nodes.values()) {
    const d = dist2(n.x, n.z, x, z);
    if (d < bestD) { bestD = d; best = n; }
  }
  return best;
}

/** Pick a forward edge from node roughly matching `heading`. */
export function pickForwardEdge(node, heading, rand = Math.random, excludeTo = null) {
  if (!node?.edges?.length) return null;
  const candidates = node.edges.filter((e) => e.to !== excludeTo);
  const pool = candidates.length ? candidates : node.edges;
  let best = pool[0];
  let bestScore = -Infinity;
  for (const e of pool) {
    const d = Math.atan2(Math.sin(e.heading - heading), Math.cos(e.heading - heading));
    const align = 1 - Math.min(Math.PI, Math.abs(d)) / Math.PI;
    const jitter = rand() * 0.15;
    const score = align * 1.4 + jitter;
    if (score > bestScore) { bestScore = score; best = e; }
  }
  // Occasional turn (not U-turn preference).
  if (rand() < 0.18 && pool.length > 1) {
    return pool[Math.floor(rand() * pool.length)];
  }
  return best;
}

/** Sample a point along an edge at progress t∈[0,1], with lateral lane offset. */
export function pointOnEdge(graph, edge, t, laneOffset = 0) {
  const a = graph.nodes.get(edge.from);
  const b = graph.nodes.get(edge.to);
  if (!a || !b) return { x: 0, z: 0, heading: edge.heading };
  const u = Math.max(0, Math.min(1, t));
  let x = a.x + (b.x - a.x) * u;
  let z = a.z + (b.z - a.z) * u;
  let heading=edge.heading;
  if(graph.terrain){
    const city=graph.terrain;
    if(a.i===b.i){
      x=avenueX(a.i,z,city);
      heading-=Math.atan((avenueX(a.i,z+1,city)-avenueX(a.i,z-1,city))/2);
      heading+=Math.atan((b.x-a.x)/(b.z-a.z));
    }else{
      z=streetZ(a.j,x,city);
      heading+=Math.atan((streetZ(a.j,x+1,city)-streetZ(a.j,x-1,city))/2);
      heading-=Math.atan((b.z-a.z)/(b.x-a.x));
    }
  }
  const hx = Math.sin(heading);
  const hz = -Math.cos(heading);
  // Lateral: right-hand perpendicular.
  const lx = -hz;
  const lz = hx;
  return {
    x: x + lx * laneOffset,
    z: z + lz * laneOffset,
    heading
  };
}
