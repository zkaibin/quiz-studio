// Reproducible VRM 1.0 for Ren Kai, Realm Quest's original hero.
// No Blender, VRoid, or Mixamo. Run: node scripts/build-ren-kai-vrm.mjs
// Geometry, textures, and the rig are generated here and written to assets/realm/ren-kai.vrm.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outFile = path.join(root, 'assets/realm/ren-kai.vrm');
const statsFile = path.join(root, 'assets/realm/ren-kai.stats.json');

const V3 = 12;
const V2 = 8;

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const t = Buffer.from(type);
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}

function encodePNG(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    const row = y * (w * 4 + 1);
    raw[row] = 0;
    rgba.copy(raw, row + 1, y * w * 4, (y + 1) * w * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

function paintFace() {
  const w = 256;
  const h = 256;
  const px = Buffer.alloc(w * h * 4);
  const set = (x, y, r, g, b, a = 255) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const i = (y * w + x) * 4;
    px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = a;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = 1 - y / h * 0.08;
      set(x, y, 243 * v, 199 * v, 165 * v);
    }
  }
  // Soft cheek blush. The eyes themselves are meshes so the toon ramp stays even.
  for (const cx of [78, 178]) {
    for (let y = 150; y < 190; y++) {
      for (let x = cx - 22; x < cx + 22; x++) {
        const d = Math.hypot((x - cx) / 22, (y - 170) / 16);
        if (d < 1) set(x, y, 244, 150, 150, 255);
      }
    }
  }
  // Mouth line
  for (let x = 112; x < 144; x++) {
    const y = 196 + Math.round(Math.sin((x - 112) / 32 * Math.PI) * 2);
    set(x, y, 168, 92, 96);
    set(x, y + 1, 196, 120, 124);
  }
  return encodePNG(w, h, px);
}

function paintHair() {
  const w = 128;
  const h = 256;
  const px = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const band = Math.abs(x - 28) < 10 ? 1 : 0;
      const shine = band ? 240 - y * 0.15 : 0;
      const i = (y * w + x) * 4;
      px[i] = band ? 240 : 58;
      px[i + 1] = band ? 214 : 42;
      px[i + 2] = band ? shine * 0.6 : 34;
      px[i + 3] = 255;
    }
  }
  return encodePNG(w, h, px);
}

function paintEmblem() {
  const w = 128;
  const h = 128;
  const px = Buffer.alloc(w * h * 4, 255);
  for (let i = 0; i < px.length; i += 4) {
    px[i] = 245; px[i + 1] = 196; px[i + 2] = 66; px[i + 3] = 255;
  }
  const set = (x, y, r, g, b, a = 255) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const i = (y * w + x) * 4;
    px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = a;
  };
  // Original sun-over-wave mark. No lettering.
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = x - 64;
      const dy = y - 52;
      if (dx * dx + dy * dy < 26 * 26) set(x, y, 245, 196, 66);
      const wave = Math.sin(x / 10) * 6;
      if (y > 78 + wave && y < 96 + wave) set(x, y, 14, 116, 122);
    }
  }
  return encodePNG(w, h, px);
}

class Builder {
  constructor() {
    this.bin = [];
    this.length = 0;
    this.bufferViews = [];
    this.accessors = [];
    this.meshes = [];
    this.nodes = [];
    this.materials = [];
    this.images = [];
    this.textures = [];
    this.samplers = [{ magFilter: 9728, minFilter: 9728, wrapS: 33071, wrapT: 33071 }];
    this.tris = 0;
  }

  pad() {
    const p = (4 - (this.length % 4)) % 4;
    if (p) {
      this.bin.push(Buffer.alloc(p));
      this.length += p;
    }
  }

  view(data, target) {
    this.pad();
    const offset = this.length;
    const buf = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
    this.bin.push(buf);
    this.length += buf.length;
    const view = { buffer: 0, byteOffset: offset, byteLength: buf.length };
    if (target) view.target = target;
    this.bufferViews.push(view);
    return this.bufferViews.length - 1;
  }

  accessor(view, type, componentType, count, min, max) {
    const acc = { bufferView: view, componentType, count, type };
    if (min) acc.min = min;
    if (max) acc.max = max;
    this.accessors.push(acc);
    return this.accessors.length - 1;
  }

  vec3(arr) {
    const f = arr instanceof Float32Array ? arr : new Float32Array(arr);
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < f.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        min[k] = Math.min(min[k], f[i + k]);
        max[k] = Math.max(max[k], f[i + k]);
      }
    }
    return this.accessor(this.view(f, 34962), 'VEC3', 5126, f.length / 3, min, max);
  }

  vec2(arr) {
    const f = arr instanceof Float32Array ? arr : new Float32Array(arr);
    return this.accessor(this.view(f, 34962), 'VEC2', 5126, f.length / 2);
  }

  indices(arr) {
    const u = arr instanceof Uint16Array ? arr : new Uint16Array(arr);
    return this.accessor(this.view(u, 34963), 'SCALAR', 5123, u.length);
  }

  addMaterial(name, color, shade, opts = {}) {
    const pbr = {
      baseColorFactor: [...color, 1],
      metallicFactor: 0,
      roughnessFactor: 0.86
    };
    const mat = {
      name,
      pbrMetallicRoughness: pbr,
      doubleSided: false,
      extensions: {
        VRMC_materials_mtoon: {
          specVersion: '1.0',
          shadingToonyFactor: opts.toony ?? 0.92,
          shadingShiftFactor: opts.shift ?? -0.02,
          shadeColorFactor: [...shade, 1],
          outlineWidthMode: 'worldCoordinates',
          outlineWidthFactor: opts.outline ?? 0.0035,
          outlineColorFactor: [0.12, 0.09, 0.14, 1],
          parametricRimColorFactor: opts.rim || [1, 0.9, 0.82, 1],
          parametricRimLiftFactor: 0.18,
          parametricRimFresnelPowerFactor: 4,
          giEqualizationFactor: opts.face ? 0.85 : 0.15
        }
      }
    };
    if (opts.texture != null) {
      pbr.baseColorTexture = { index: opts.texture };
      mat.extensions.VRMC_materials_mtoon.shadeMultiplyTexture = { index: opts.texture };
    }
    this.materials.push(mat);
    return this.materials.length - 1;
  }

  addImage(png, name) {
    this.pad();
    const offset = this.length;
    this.bin.push(png);
    this.length += png.length;
    this.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: png.length });
    const view = this.bufferViews.length - 1;
    this.images.push({ name, mimeType: 'image/png', bufferView: view });
    this.textures.push({ source: this.images.length - 1, sampler: 0 });
    return this.textures.length - 1;
  }

  addMesh(name, parent, geo, material, morphNames = []) {
    const prim = {
      attributes: {
        POSITION: this.vec3(geo.positions),
        NORMAL: this.vec3(geo.normals),
        TEXCOORD_0: this.vec2(geo.uvs)
      },
      indices: this.indices(geo.indices),
      material,
      mode: 4
    };
    if (geo.morphs?.length) {
      prim.targets = geo.morphs.map((m) => ({
        POSITION: this.vec3(m.positions),
        NORMAL: this.vec3(m.normals)
      }));
    }
    const mesh = { name, primitives: [prim] };
    if (morphNames.length) mesh.extras = { targetNames: morphNames };
    this.meshes.push(mesh);
    const node = { name, mesh: this.meshes.length - 1 };
    if (geo.translation) node.translation = geo.translation;
    if (geo.rotation) node.rotation = geo.rotation;
    if (geo.scale) node.scale = geo.scale;
    this.nodes.push(node);
    const index = this.nodes.length - 1;
    if (parent != null) {
      const p = this.nodes[parent];
      p.children = p.children || [];
      p.children.push(index);
    }
    this.tris += geo.indices.length / 3;
    return index;
  }

  addBone(name, parent, translation, rotation) {
    const node = { name, translation };
    if (rotation) node.rotation = rotation;
    this.nodes.push(node);
    const index = this.nodes.length - 1;
    if (parent != null) {
      const p = this.nodes[parent];
      p.children = p.children || [];
      p.children.push(index);
    }
    return index;
  }
}

function quatXYZ(x, y, z) {
  const c1 = Math.cos(x / 2);
  const s1 = Math.sin(x / 2);
  const c2 = Math.cos(y / 2);
  const s2 = Math.sin(y / 2);
  const c3 = Math.cos(z / 2);
  const s3 = Math.sin(z / 2);
  return [
    s1 * c2 * c3 + c1 * s2 * s3,
    c1 * s2 * c3 - s1 * c2 * s3,
    c1 * c2 * s3 + s1 * s2 * c3,
    c1 * c2 * c3 - s1 * s2 * s3
  ];
}

function mergeGeos(parts) {
  let verts = 0;
  let tris = 0;
  const baked = parts.map((g) => {
    const positions = new Float32Array(g.positions);
    const normals = new Float32Array(g.normals);
    const t = g.translation || [0, 0, 0];
    for (let i = 0; i < positions.length; i += 3) {
      positions[i] += t[0];
      positions[i + 1] += t[1];
      positions[i + 2] += t[2];
    }
    verts += positions.length / 3;
    tris += g.indices.length;
    return { positions, normals, uvs: g.uvs, indices: g.indices };
  });
  const positions = new Float32Array(verts * 3);
  const normals = new Float32Array(verts * 3);
  const uvs = new Float32Array(verts * 2);
  const indices = new Uint16Array(tris);
  let v = 0;
  let ii = 0;
  for (const g of baked) {
    positions.set(g.positions, v * 3);
    normals.set(g.normals, v * 3);
    uvs.set(g.uvs, v * 2);
    for (let i = 0; i < g.indices.length; i++) indices[ii + i] = g.indices[i] + v;
    v += g.positions.length / 3;
    ii += g.indices.length;
  }
  return { positions, normals, uvs, indices };
}

function meshFrom(positions, indices, uvs) {
  const normals = new Float32Array(positions.length);
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 3;
    const b = indices[i + 1] * 3;
    const c = indices[i + 2] * 3;
    const ax = positions[b] - positions[a];
    const ay = positions[b + 1] - positions[a + 1];
    const az = positions[b + 2] - positions[a + 2];
    const bx = positions[c] - positions[a];
    const by = positions[c + 1] - positions[a + 1];
    const bz = positions[c + 2] - positions[a + 2];
    const nx = ay * bz - az * by;
    const ny = az * bx - ax * bz;
    const nz = ax * by - ay * bx;
    for (const k of [a, b, c]) {
      normals[k] += nx; normals[k + 1] += ny; normals[k + 2] += nz;
    }
  }
  for (let i = 0; i < normals.length; i += 3) {
    const l = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1;
    normals[i] /= l; normals[i + 1] /= l; normals[i + 2] /= l;
  }
  return {
    positions,
    normals,
    uvs: uvs || new Float32Array(positions.length / 3 * 2),
    indices
  };
}

function bendFaceNormals(geo, forward = 0.72) {
  const p = geo.positions;
  const n = geo.normals;
  for (let i = 0; i < p.length; i += 3) {
    if (p[i + 2] > -0.01) {
      n[i] *= 1 - forward;
      n[i + 1] *= 1 - forward;
      n[i + 2] = n[i + 2] * (1 - forward) + forward;
      const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
      n[i] /= l; n[i + 1] /= l; n[i + 2] /= l;
    }
  }
  return geo;
}

function latheHead() {
  const profile = [
    [-0.105, 0.028], [-0.09, 0.055], [-0.07, 0.078], [-0.045, 0.092],
    [-0.015, 0.1], [0.02, 0.104], [0.05, 0.1], [0.08, 0.09],
    [0.105, 0.072], [0.125, 0.048], [0.138, 0.02]
  ];
  const seg = 56;
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let y = 0; y < profile.length; y++) {
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      let r = profile[y][1];
      const zScale = 0.86 + Math.max(0, Math.cos(a)) * 0.12;
      if (Math.cos(a) > 0.2 && profile[y][0] < 0.02) r *= 0.92;
      positions.push(Math.sin(a) * r, profile[y][0], Math.cos(a) * r * zScale);
      uvs.push(i / seg, y / (profile.length - 1));
    }
  }
  for (let y = 0; y < profile.length - 1; y++) {
    for (let i = 0; i < seg; i++) {
      const n = (i + 1) % seg;
      const a = y * seg + i;
      const b = y * seg + n;
      const c = (y + 1) * seg + i;
      const d = (y + 1) * seg + n;
      indices.push(a, b, c, b, d, c);
    }
  }
  const geo = meshFrom(new Float32Array(positions), new Uint16Array(indices), new Float32Array(uvs));
  return bendFaceNormals(geo, 0.78);
}

function sphere(rx, ry, rz, seg = 16, rings = 12) {
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let y = 0; y <= rings; y++) {
    const v = y / rings;
    const phi = v * Math.PI;
    for (let x = 0; x <= seg; x++) {
      const u = x / seg;
      const th = u * Math.PI * 2;
      positions.push(Math.sin(phi) * Math.cos(th) * rx, Math.cos(phi) * ry, Math.sin(phi) * Math.sin(th) * rz);
      uvs.push(u, 1 - v);
    }
  }
  const row = seg + 1;
  for (let y = 0; y < rings; y++) {
    for (let x = 0; x < seg; x++) {
      const a = y * row + x;
      indices.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
    }
  }
  return meshFrom(new Float32Array(positions), new Uint16Array(indices), new Float32Array(uvs));
}

function cylinder(r0, r1, len, seg = 12, stacks = 6) {
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let y = 0; y <= stacks; y++) {
    const t = y / stacks;
    const r = r0 + (r1 - r0) * t;
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      positions.push(Math.cos(a) * r, t * len, Math.sin(a) * r);
      uvs.push(i / seg, t);
    }
  }
  const row = seg + 1;
  for (let y = 0; y < stacks; y++) {
    for (let i = 0; i < seg; i++) {
      const a = y * row + i;
      indices.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
    }
  }
  return meshFrom(new Float32Array(positions), new Uint16Array(indices), new Float32Array(uvs));
}

function ovalColumn(rx0, rz0, rx1, rz1, y0, y1, seg = 16, stacks = 8) {
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let y = 0; y <= stacks; y++) {
    const t = y / stacks;
    const rx = rx0 + (rx1 - rx0) * t;
    const rz = rz0 + (rz1 - rz0) * t;
    const yy = y0 + (y1 - y0) * t;
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      positions.push(Math.cos(a) * rx, yy, Math.sin(a) * rz);
      uvs.push(i / seg, t);
    }
  }
  const row = seg + 1;
  for (let y = 0; y < stacks; y++) {
    for (let i = 0; i < seg; i++) {
      const a = y * row + i;
      indices.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
    }
  }
  return meshFrom(new Float32Array(positions), new Uint16Array(indices), new Float32Array(uvs));
}

function curvedSpike(len, r0, r1, bend, seg = 10, stacks = 14) {
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let y = 0; y <= stacks; y++) {
    const t = y / stacks;
    const r = r0 + (r1 - r0) * t;
    const z = Math.sin(t * 1.2) * bend;
    const yv = t * len;
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      positions.push(Math.cos(a) * r, yv, Math.sin(a) * r * 0.72 + z);
      uvs.push(i / seg, t);
    }
  }
  const row = seg + 1;
  for (let y = 0; y < stacks; y++) {
    for (let i = 0; i < seg; i++) {
      const a = y * row + i;
      indices.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
    }
  }
  return meshFrom(new Float32Array(positions), new Uint16Array(indices), new Float32Array(uvs));
}

function jacket() {
  const w = 0.34;
  const h = 0.42;
  const d = 0.18;
  const sx = 28;
  const sy = 22;
  const positions = [];
  const uvs = [];
  const indices = [];
  const push = (x, y, z, u, v) => {
    positions.push(x, y, z);
    uvs.push(u, v);
    return (positions.length / 3) - 1;
  };
  // Front panel, slightly open at the collar.
  for (let y = 0; y <= sy; y++) {
    for (let x = 0; x <= sx; x++) {
      const u = x / sx;
      const v = y / sy;
      const flare = v * 0.06;
      const open = (1 - v) * 0.02 * Math.sign(u - 0.5 || 1);
      push((u - 0.5) * (w + flare) + open, v * h, d * 0.5 + Math.sin(u * Math.PI) * 0.01, u, v);
    }
  }
  const row = sx + 1;
  for (let y = 0; y < sy; y++) {
    for (let x = 0; x < sx; x++) {
      const a = y * row + x;
      indices.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
    }
  }
  const base = positions.length / 3;
  for (let y = 0; y <= sy; y++) {
    for (let x = 0; x <= sx; x++) {
      const u = x / sx;
      const v = y / sy;
      const flare = v * 0.08;
      push((u - 0.5) * (w + flare), v * h, -d * 0.55, u, v);
    }
  }
  for (let y = 0; y < sy; y++) {
    for (let x = 0; x < sx; x++) {
      const a = base + y * row + x;
      indices.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
    }
  }
  return meshFrom(new Float32Array(positions), new Uint16Array(indices), new Float32Array(uvs));
}

function eyelid(open) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const seg = 16;
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    const x = (t - 0.5) * 0.055;
    const y = Math.sin(t * Math.PI) * 0.012 + (open ? 0.02 : -0.004);
    positions.push(x, y, 0.012, x, y - 0.012, 0.008);
    uvs.push(t, 1, t, 0);
  }
  for (let i = 0; i < seg; i++) {
    const a = i * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  return meshFrom(new Float32Array(positions), new Uint16Array(indices), new Float32Array(uvs));
}

function mouth(open) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const seg = 12;
  const h = open ? 0.028 : 0.006;
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    const x = (t - 0.5) * 0.04;
    positions.push(x, h * 0.5, 0.01, x, -h * 0.5, 0.008);
    uvs.push(t, 1, t, 0);
  }
  for (let i = 0; i < seg; i++) {
    const a = i * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  return meshFrom(new Float32Array(positions), new Uint16Array(indices), new Float32Array(uvs));
}

function morphDelta(base, posed) {
  const positions = new Float32Array(posed.positions.length);
  const normals = new Float32Array(posed.normals.length);
  for (let i = 0; i < positions.length; i++) positions[i] = posed.positions[i] - base.positions[i];
  for (let i = 0; i < normals.length; i++) normals[i] = posed.normals[i] - base.normals[i];
  return { positions, normals };
}

function build() {
  const b = new Builder();
  const faceTex = b.addImage(paintFace(), 'face');
  const hairTex = b.addImage(paintHair(), 'hair');
  const emblemTex = b.addImage(paintEmblem(), 'emblem');

  const skin = b.addMaterial('skin', [0.98, 0.82, 0.7], [0.72, 0.5, 0.42], { toony: 0.97, shift: 0.4, face: true, texture: faceTex, outline: 0.003 });
  const hair = b.addMaterial('hair', [0.28, 0.18, 0.12], [0.1, 0.06, 0.05], { toony: 0.94, shift: 0.25, texture: hairTex, outline: 0.005, rim: [1, 0.9, 0.7, 1] });
  const gi = b.addMaterial('gi', [0.16, 0.62, 0.58], [0.05, 0.32, 0.32], { toony: 0.95, shift: 0.35, outline: 0.006 });
  const cream = b.addMaterial('cream', [0.96, 0.93, 0.86], [0.72, 0.66, 0.55], { toony: 0.92, shift: 0.3, outline: 0.004 });
  const coral = b.addMaterial('wraps', [0.98, 0.48, 0.45], [0.62, 0.22, 0.24], { toony: 0.95, outline: 0.0025 });
  const gold = b.addMaterial('emblem', [0.96, 0.77, 0.26], [0.55, 0.38, 0.08], { toony: 0.85, texture: emblemTex, rim: [1, 0.95, 0.7, 1] });
  const boot = b.addMaterial('boots', [0.23, 0.2, 0.18], [0.08, 0.07, 0.06], { toony: 0.9 });
  const eyeW = b.addMaterial('eyeWhite', [0.98, 0.98, 0.99], [0.75, 0.78, 0.82], { toony: 0.98, shift: 0.2, outline: 0.001 });
  const iris = b.addMaterial('iris', [0.08, 0.52, 0.48], [0.02, 0.22, 0.24], { toony: 0.98, shift: 0.15, outline: 0.0008 });
  const pupil = b.addMaterial('pupil', [0.05, 0.04, 0.06], [0.02, 0.02, 0.03], { toony: 1, shift: 0.4, outline: 0.0004 });
  const shine = b.addMaterial('shine', [1, 1, 1], [0.8, 0.8, 0.8], { toony: 1, shift: 0.5, outline: 0.0002 });
  const lid = b.addMaterial('lid', [0.9, 0.7, 0.58], [0.55, 0.36, 0.32], { toony: 0.95, face: true, outline: 0.0015 });
  const mouthMat = b.addMaterial('mouth', [0.72, 0.32, 0.36], [0.4, 0.14, 0.18], { toony: 0.95, outline: 0.001 });

  const hips = b.addBone('hips', null, [0, 0.8, 0]);
  const spine = b.addBone('spine', hips, [0, 0.08, 0]);
  const chest = b.addBone('chest', spine, [0, 0.16, 0]);
  const neck = b.addBone('neck', chest, [0, 0.2, 0]);
  const head = b.addBone('head', neck, [0, 0.08, 0]);
  const lShoulder = b.addBone('leftShoulder', chest, [-0.1, 0.16, 0]);
  const lUpper = b.addBone('leftUpperArm', lShoulder, [-0.14, -0.02, 0], quatXYZ(0.15, 0, -0.4));
  const lLower = b.addBone('leftLowerArm', lUpper, [0, -0.24, 0]);
  const lHand = b.addBone('leftHand', lLower, [0, -0.22, 0]);
  const rShoulder = b.addBone('rightShoulder', chest, [0.1, 0.16, 0]);
  const rUpper = b.addBone('rightUpperArm', rShoulder, [0.14, -0.02, 0], quatXYZ(0.15, 0, 0.4));
  const rLower = b.addBone('rightLowerArm', rUpper, [0, -0.24, 0]);
  const rHand = b.addBone('rightHand', rLower, [0, -0.22, 0]);
  const lULeg = b.addBone('leftUpperLeg', hips, [-0.09, -0.04, 0]);
  const lLLeg = b.addBone('leftLowerLeg', lULeg, [0, -0.38, 0]);
  const lFoot = b.addBone('leftFoot', lLLeg, [0, -0.36, 0]);
  const rULeg = b.addBone('rightUpperLeg', hips, [0.09, -0.04, 0]);
  const rLLeg = b.addBone('rightLowerLeg', rULeg, [0, -0.38, 0]);
  const rFoot = b.addBone('rightFoot', rLLeg, [0, -0.36, 0]);

  b.addMesh('head', head, latheHead(), skin);
  const eye = sphere(0.028, 0.034, 0.02, 14, 10);
  b.addMesh('eyeL', head, { ...eye, translation: [-0.038, 0.02, 0.078] }, eyeW);
  b.addMesh('eyeR', head, { ...eye, translation: [0.038, 0.02, 0.078] }, eyeW);
  const ir = sphere(0.016, 0.02, 0.012, 12, 8);
  b.addMesh('irisL', head, { ...ir, translation: [-0.038, 0.02, 0.092] }, iris);
  b.addMesh('irisR', head, { ...ir, translation: [0.038, 0.02, 0.092] }, iris);
  const pu = sphere(0.007, 0.009, 0.006, 8, 6);
  b.addMesh('pupilL', head, { ...pu, translation: [-0.038, 0.02, 0.1] }, pupil);
  b.addMesh('pupilR', head, { ...pu, translation: [0.038, 0.02, 0.1] }, pupil);
  const glint = sphere(0.004, 0.004, 0.003, 6, 4);
  b.addMesh('glintL', head, { ...glint, translation: [-0.03, 0.03, 0.104] }, shine);
  b.addMesh('glintR', head, { ...glint, translation: [0.046, 0.03, 0.104] }, shine);

  const lidOpen = eyelid(true);
  const lidShut = eyelid(false);
  const lidGeo = { ...lidOpen, morphs: [morphDelta(lidOpen, lidShut)] };
  b.addMesh('lidL', head, { ...lidGeo, translation: [-0.038, 0.034, 0.086] }, lid, ['blink']);
  const lidL = b.nodes.length - 1;
  b.addMesh('lidR', head, { ...lidGeo, translation: [0.038, 0.034, 0.086], scale: [-1, 1, 1] }, lid, ['blink']);
  const lidR = b.nodes.length - 1;

  const mouthShut = mouth(false);
  const mouthOpen = mouth(true);
  b.addMesh('mouth', head, {
    ...mouthShut,
    translation: [0, -0.045, 0.09],
    morphs: [morphDelta(mouthShut, mouthOpen)]
  }, mouthMat, ['shout']);
  const mouthNode = b.nodes.length - 1;

  b.nodes[head].scale = [1.16, 1.16, 1.12];
  b.addMesh('scalp', head, { ...sphere(0.09, 0.055, 0.07, 16, 10), translation: [0, 0.085, -0.045] }, hair);
  [-1, 1].forEach((side) => {
    const brow = cylinder(0.011, 0.007, 0.046, 6, 2);
    b.addMesh(side < 0 ? 'browL' : 'browR', head, {
      ...brow,
      translation: [side * 0.038, 0.05, 0.088],
      rotation: quatXYZ(0, 0, side * 0.35 + Math.PI / 2)
    }, hair);
  });
  const nose = sphere(0.012, 0.014, 0.012, 8, 6);
  b.addMesh('nose', head, { ...nose, translation: [0, -0.012, 0.092] }, skin);
  // Nine uneven spikes. Leans are baked in so the hair is not a row of pipes.
  const spikeSpecs = [
    [0.0, 0.09, -0.01, 0.2, 0.0, -0.05],
    [-0.055, 0.07, 0.02, 0.15, -0.05, -0.02],
    [0.055, 0.07, 0.02, 0.15, 0.05, -0.02],
    [-0.09, 0.045, 0.0, 0.12, -0.07, 0.0],
    [0.09, 0.045, 0.0, 0.12, 0.07, 0.0],
    [0.0, 0.05, -0.06, 0.15, 0.0, -0.07],
    [-0.04, 0.06, -0.05, 0.11, -0.03, -0.05],
    [0.04, 0.06, -0.05, 0.11, 0.03, -0.05],
    [0.0, 0.1, 0.04, 0.08, 0.0, 0.03],
    [-0.03, 0.1, 0.03, 0.13, -0.02, 0.01],
    [0.03, 0.1, 0.03, 0.13, 0.02, 0.01],
    [-0.07, 0.03, -0.04, 0.1, -0.05, -0.04],
    [0.07, 0.03, -0.04, 0.1, 0.05, -0.04],
    [0.0, 0.04, 0.05, 0.07, 0.0, 0.04],
    [-0.02, 0.08, -0.02, 0.17, -0.01, -0.03]
  ];
  b.addMesh('spikes', head, mergeGeos(spikeSpecs.map((s) => {
    const geo = curvedSpike(s[3], 0.022, 0.003, s[5], 14, 20);
    const len = s[3];
    for (let i = 0; i < geo.positions.length; i += 3) {
      const t = len ? geo.positions[i + 1] / len : 0;
      geo.positions[i] += s[4] * t + s[0];
      geo.positions[i + 1] += s[1];
      geo.positions[i + 2] += s[5] * t * 0.35 + s[2];
    }
    return geo;
  })), hair);

  b.addMesh('neck', neck, cylinder(0.048, 0.055, 0.08, 12, 4), skin);
  b.addMesh('giTorso', chest, ovalColumn(0.15, 0.11, 0.13, 0.1, 0.16, -0.28, 28, 16), gi);
  b.addMesh('undershirt', chest, { ...ovalColumn(0.06, 0.012, 0.07, 0.014, 0.1, -0.06, 10, 4), translation: [0, 0, 0.09] }, cream);
  b.addMesh('emblem', chest, { ...sphere(0.038, 0.038, 0.008, 12, 8), translation: [0, 0.02, 0.112] }, gold);

  const arm = cylinder(0.048, 0.04, -0.24, 12, 8);
  b.addMesh('lUpper', lUpper, arm, gi);
  b.addMesh('rUpper', rUpper, arm, gi);
  const fore = cylinder(0.04, 0.034, -0.22, 12, 8);
  b.addMesh('lFore', lLower, fore, skin);
  b.addMesh('rFore', rLower, fore, skin);
  b.addMesh('lWrap', lLower, { ...cylinder(0.044, 0.04, -0.07, 10, 4), translation: [0, -0.15, 0] }, coral);
  b.addMesh('rWrap', rLower, { ...cylinder(0.044, 0.04, -0.07, 10, 4), translation: [0, -0.15, 0] }, coral);
  b.addMesh('lHand', lHand, sphere(0.038, 0.042, 0.028, 10, 8), skin);
  b.addMesh('rHand', rHand, sphere(0.038, 0.042, 0.028, 10, 8), skin);

  b.addMesh('hips', hips, ovalColumn(0.13, 0.1, 0.14, 0.11, 0.06, -0.08, 16, 6), cream);
  const thigh = cylinder(0.072, 0.055, -0.38, 12, 8);
  b.addMesh('lThigh', lULeg, thigh, cream);
  b.addMesh('rThigh', rULeg, thigh, cream);
  const shin = cylinder(0.052, 0.042, -0.36, 12, 8);
  b.addMesh('lShin', lLLeg, shin, cream);
  b.addMesh('rShin', rLLeg, shin, cream);
  b.addMesh('lBoot', lFoot, { ...cylinder(0.048, 0.05, -0.04, 10, 3), translation: [0, 0.02, 0.03] }, boot);
  b.addMesh('rBoot', rFoot, { ...cylinder(0.048, 0.05, -0.04, 10, 3), translation: [0, 0.02, 0.03] }, boot);
  b.addMesh('lEar', head, { ...sphere(0.016, 0.026, 0.01, 8, 6), translation: [-0.095, 0.0, 0] }, skin);
  b.addMesh('rEar', head, { ...sphere(0.016, 0.026, 0.01, 8, 6), translation: [0.095, 0.0, 0] }, skin);
  b.addMesh('belt', hips, { ...cylinder(0.145, 0.14, 0.04, 18, 3), translation: [0, 0.02, 0] }, gi);
  b.addMesh('skirt', hips, ovalColumn(0.15, 0.12, 0.2, 0.15, -0.02, -0.2, 18, 8), gi);

  const humanBones = {
    hips: { node: hips },
    spine: { node: spine },
    chest: { node: chest },
    neck: { node: neck },
    head: { node: head },
    leftShoulder: { node: lShoulder },
    leftUpperArm: { node: lUpper },
    leftLowerArm: { node: lLower },
    leftHand: { node: lHand },
    rightShoulder: { node: rShoulder },
    rightUpperArm: { node: rUpper },
    rightLowerArm: { node: rLower },
    rightHand: { node: rHand },
    leftUpperLeg: { node: lULeg },
    leftLowerLeg: { node: lLLeg },
    leftFoot: { node: lFoot },
    rightUpperLeg: { node: rULeg },
    rightLowerLeg: { node: rLLeg },
    rightFoot: { node: rFoot }
  };

  const json = {
    asset: { version: '2.0', generator: 'quiz-studio/scripts/build-ren-kai-vrm.mjs' },
    scene: 0,
    scenes: [{ nodes: [hips] }],
    nodes: b.nodes,
    meshes: b.meshes,
    materials: b.materials,
    accessors: b.accessors,
    bufferViews: b.bufferViews,
    buffers: [{ byteLength: 0 }],
    images: b.images,
    textures: b.textures,
    samplers: b.samplers,
    extensionsUsed: ['VRMC_vrm', 'VRMC_materials_mtoon'],
    extensions: {
      VRMC_vrm: {
        specVersion: '1.0',
        meta: {
          name: 'Ren Kai',
          version: '1.0.0',
          authors: ['Quiz Studio'],
          copyrightInformation: 'Original character created for Quiz Studio Realm Quest. Not based on any existing series.',
          licenseUrl: 'https://vrm.dev/licenses/1.0/',
          avatarPermission: 'everyone',
          allowExcessivelyViolentUsage: false,
          allowExcessivelySexualUsage: false,
          commercialUsage: 'personalNonProfit',
          allowPoliticalOrReligiousUsage: false,
          allowAntisocialOrHateUsage: false,
          creditNotation: 'required',
          allowRedistribution: true,
          modification: 'allowModification'
        },
        humanoid: { humanBones },
        expressions: {
          preset: {
            blink: {
              morphTargetBinds: [
                { node: lidL, index: 0, weight: 1 },
                { node: lidR, index: 0, weight: 1 }
              ]
            },
            aa: {
              morphTargetBinds: [{ node: mouthNode, index: 0, weight: 1 }]
            }
          },
          custom: {
            determined: {
              morphTargetBinds: [{ node: mouthNode, index: 0, weight: 0.35 }]
            }
          }
        }
      }
    }
  };

  b.pad();
  const bin = Buffer.concat(b.bin);
  json.buffers[0].byteLength = bin.length;
  let jsonBuf = Buffer.from(JSON.stringify(json));
  const jpad = (4 - (jsonBuf.length % 4)) % 4;
  if (jpad) jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(jpad, 0x20)]);
  const total = 12 + 8 + jsonBuf.length + 8 + bin.length;
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(total, 8);
  const c0 = Buffer.alloc(8);
  c0.writeUInt32LE(jsonBuf.length, 0);
  c0.writeUInt32LE(0x4e4f534a, 4);
  const c1 = Buffer.alloc(8);
  c1.writeUInt32LE(bin.length, 0);
  c1.writeUInt32LE(0x004e4942, 4);
  const file = Buffer.concat([header, c0, jsonBuf, c1, bin]);
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, file);
  const stats = {
    name: 'Ren Kai',
    triangles: b.tris,
    bytes: file.length,
    materials: b.materials.length,
    nodes: b.nodes.length
  };
  fs.writeFileSync(statsFile, JSON.stringify(stats, null, 2));
  if (b.tris < 15000 || b.tris > 25000) {
    console.error('Triangle count out of the intended band', stats);
    process.exit(1);
  }
  console.log(JSON.stringify(stats));
}

build();
