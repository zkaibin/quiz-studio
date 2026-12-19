import architecture from './city-architecture.js';
import { shopWindows, leafTexture, noiseTile, facadeShade } from './city-surroundings.js';
// The detailed Singapore street: sky, lighting, road, shophouses and towers, street furniture and pedestrians.
import * as THREE from './vendor/three/three.module.min.js';
import { stdMat } from './city-vehicles.js';
import { buildLandmark, disposeLandmarks } from './city-routes.js';
import {
  canvasTexture, asphaltTexture, grassTexture, paverTexture, waterTexture, zebraTexture, checkerTexture, signTexture, cloudTexture,
  makeFacadeMaps, wallsGeometry, mergeStatics, lcg
} from './city-gfx.js';
import { freeRoamCastShadow, shouldReanchorShadow, parseFollowShadowOpts } from './city-shadow-pace.js';

export const BLOCK_COUNT = 8;
export const BLOCK_LENGTH = 64;
export const LANES = [-9.5, -3.5, 3.5, 9.5];
export const ROAD_HALF = 14;
const FACE = 18.5;
const LENGTH = 510;
const CENTER_Z = -215;

const architectureParts = {};
for (const [name, parts] of Object.entries(architecture)) {
  architectureParts[name] = Object.entries(parts).map(([material, [mm, indices]]) => {
    const source = new THREE.BufferGeometry();
    source.setAttribute('position', new THREE.Float32BufferAttribute(mm, 3));
    source.setIndex(indices);
    const geometry = source.toNonIndexed();
    geometry.scale(0.001, 0.001, 0.001);
    geometry.computeVertexNormals();
    // The batcher expects UVs even for solid materials.
    geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(indices.length * 2), 2));
    return [material, geometry];
  });
}

const shared = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 10),
  sphere: new THREE.SphereGeometry(1, 12, 8),
  tuft: new THREE.IcosahedronGeometry(1, 0),
  ico: new THREE.IcosahedronGeometry(1, 1)
};

function mesh(parent, geo, material, x, y, z, sx = 1, sy = 1, sz = 1, flagShared = true) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  if (flagShared) m.userData.sharedGeometry = geo === shared.box || geo === shared.cyl || geo === shared.sphere || geo === shared.ico || geo === shared.tuft;
  parent.add(m);
  return m;
}
const box = (p, mat, x, y, z, w, h, d) => mesh(p, shared.box, mat, x, y, z, w, h, d);
const cyl = (p, mat, x, y, z, r, h) => mesh(p, shared.cyl, mat, x, y + h / 2, z, r, h, r);

const M = {
  dark: stdMat(0x1f2a2e, { rough: 0.5, metal: 0.4 }),
  pole: stdMat(0x39464b, { rough: 0.45, metal: 0.55 }),
  white: stdMat(0xf1efe6, { rough: 0.6 }),
  concrete: stdMat(0xbdbfba, { rough: 0.85 }),
  roof: stdMat(0x8f938f, { rough: 0.9 }),
  tile: stdMat(0xb5532f, { rough: 0.8 }),
  trunk: stdMat(0x6b4f3a, { rough: 0.95 }),
  leaf: stdMat(0x54803e, { rough: 0.7 }),
  leafDark: stdMat(0x315d40, { rough: 0.75 }),
  hedge: stdMat(0x2f7a45, { rough: 0.9 }),
  planter: stdMat(0xa59a88, { rough: 0.9 }),
  glassDark: stdMat(0x1f4a58, { rough: 0.08, metal: 0.5 }),
  shopGlow: stdMat(0xffe9c0, { rough: 0.3, emissive: 0xffd9a0, glow: 0.35 }),
  lampOn: stdMat(0xfff0c8, { rough: 0.3, emissive: 0xffe0a0, glow: 1.0 }),
  green: stdMat(0x0e6b45, { rough: 0.5 }),
  red: stdMat(0xc9362a, { rough: 0.5 }),
  signGreen: stdMat(0x00724a, { rough: 0.4 }),
  busBlue: stdMat(0x2f6aa3, { rough: 0.5 }),
  amber: stdMat(0xffb000, { rough: 0.3, emissive: 0xff9a00, glow: 0.9 }),
  tlRed: stdMat(0x330808, { rough: 0.3, emissive: 0xff2200, glow: 0.12 }),
  tlAmber: stdMat(0x332a08, { rough: 0.3, emissive: 0xffaa00, glow: 0.1 }),
  tlGreen: stdMat(0x17ff7a, { rough: 0.3, emissive: 0x17ff7a, glow: 1.4 }),
  skin: [stdMat(0xe0b08c), stdMat(0xc68e66), stdMat(0xf0c7a0), stdMat(0x9c6b4a)],
  hair: stdMat(0x1c1612),
  pants: [stdMat(0x2b3a4a), stdMat(0x3d3d3d), stdMat(0x5a4a3a), stdMat(0x1f2f4f)],
  shirts: [0xd6453d, 0x3d7ec8, 0xf2c14e, 0xffffff, 0x4aa376, 0xe58fb0, 0x6a5acd, 0xff8a3d].map((c) => stdMat(c, { rough: 0.8 })),
  wood: stdMat(0x8a6a48, { rough: 0.8 }),
  metal: stdMat(0x9aa3a6, { rough: 0.4, metal: 0.8 }),
  hydrant: stdMat(0xd23a2a, { rough: 0.5 })
};

const SHOP_TINTS = [0xe0c094, 0xc88c70, 0x96b6ab, 0xeadbbd, 0xb0bfc4, 0xdbc6b2, 0xf7efe0];
const SHOP_SIGNS = [
  ['KOPITIAM', '#8c2f1c'], ['BAKERY', '#2c5aa0'], ['TOAST BOX', '#d68910'], ['PHARMACY', '#1e8449'],
  ['NOODLES', '#a03a2a'], ['BOOKS', '#35506b'], ['TEA HOUSE', '#2e7d6b'], ['MARKET', '#76384a'],
  ['FLORIST', '#31594a'], ['TAILOR', '#4f453f'], ['CLAY STUDIO', '#9f5638'], ['ROASTERS', '#40372d']
];

export function createWorld({ scene, renderer }) {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const scrollers = [];
  const own = [];
  const track = (tex, ...rest) => { tex.anisotropy = maxAniso; own.push(tex); return tex; };
  const scrolling = (tex, tile) => { scrollers.push({ tex, tile }); return tex; };

  // ----- Lighting, sky and reflections -----
  const hemi = new THREE.HemisphereLight(0xe4f6ff, 0x7d826d, 1.2);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffefd2, 2.4);
  const SUN_OFFSET = new THREE.Vector3(-38, 58, 28);
  sun.position.copy(SUN_OFFSET).add(new THREE.Vector3(0, 0, -30));
  sun.target.position.set(0, 0, -30);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -48; sc.right = 48; sc.top = 78; sc.bottom = -78; sc.near = 10; sc.far = 190;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.06;
  scene.add(sun, sun.target);
  // Second key light for Aurelia's twin sun satellites (unused on Earth routes).
  const sunB = new THREE.DirectionalLight(0xffc878, 0);
  sunB.target.position.set(0, 0, 0);
  scene.add(sunB, sunB.target);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const shadeMap=track(canvasTexture(96,96,ctx=>{
    const falloff=ctx.createRadialGradient(48,48,0,48,48,47);
    falloff.addColorStop(0,'rgba(8,16,18,0.64)');
    falloff.addColorStop(0.3,'rgba(8,16,18,0.33)');
    falloff.addColorStop(1,'rgba(8,16,18,0)');
    ctx.fillStyle=falloff;
    ctx.fillRect(0,0,96,96);
  },{repeat:false}));
  const shadeMat=new THREE.MeshBasicMaterial({map:shadeMap,transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-2});
  function footShade(parent,x,z,w,d){
    const patch=new THREE.Mesh(new THREE.PlaneGeometry(w,d),shadeMat);
    patch.position.set(x,0.147,z);
    patch.rotation.x=-Math.PI/2;
    parent.add(patch);
  }
  const foliage = track(leafTexture());
  M.leaf.map=M.leafDark.map=M.hedge.map=foliage;
  M.leaf.color.set(0x84aa62);
  M.leafDark.color.set(0x507c52);
  const retail = track(shopWindows());
  const storefront = new THREE.MeshStandardMaterial({map:retail,roughness:0.27,metalness:0.23,
    emissive:0xffdbb6,emissiveMap:retail,emissiveIntensity:0.35});
  const detail = {value:1};
  const skyUniforms = {
    uNoise:{value:track(noiseTile(61))},uTime:{value:0},uDetail:detail,uRain:{value:0},

    uHorizon: { value: new THREE.Color(0xa9d5e5) }, uZenith: { value: new THREE.Color(0x4b86c4) },
    uSunDir: { value: SUN_OFFSET.clone().normalize() }, uSunColor: { value: new THREE.Color(0xffefd2) }, uGlow: { value: 0.35 }
  };
  const skyMaterial = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false, uniforms: skyUniforms,
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D uNoise; uniform float uTime,uDetail,uRain;
      uniform vec3 uHorizon; uniform vec3 uZenith; uniform vec3 uSunDir; uniform vec3 uSunColor; uniform float uGlow; varying vec3 vDir;
      void main(){ vec3 d = normalize(vDir); float h = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uZenith, smoothstep(0.0, 0.85, sqrt(h)));
        float haze = exp(-h * 7.0);
        col += uSunColor * haze * uGlow * 0.25;
        float s = max(dot(d, uSunDir), 0.0);
        col += uSunColor * (smoothstep(0.99975,0.99995,s) * 3.0 + pow(s, 170.0) * uGlow * 2.0 + pow(s, 9.0) * uGlow);
        if(uDetail>0. && d.y>0.015){
          vec2 uv=d.xz/(h+0.09)*.092+vec2(uTime*.0017,0.);
          float billow=texture2D(uNoise,uv).r*.71+texture2D(uNoise,uv*2.61+0.45).r*.29;
          float shadow=texture2D(uNoise,uv+uSunDir.xz*.022).r;
          float mask=smoothstep(.47-uRain*.21,.69,billow)*smoothstep(.015,.20,h);
          vec3 base=mix(uHorizon,uZenith,.54)*(.76-uRain*.24);
          vec3 edge=uSunColor*(.22+uGlow*1.9)+uHorizon*.46;
          col=mix(col,mix(base,edge,smoothstep(-.14,.23,billow-shadow)),mask*.9);
        }
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(440, 24, 16), skyMaterial);
  skyDome.renderOrder = -10;
  skyDome.frustumCulled = false;
  scene.add(skyDome);

  const cloudMaterials = [];
  const clouds = new THREE.Group();
  const cloudTex = track(cloudTexture());
  const cloudRand = lcg(5);
  for (let i = 0; i < 16; i++) {
    const material = new THREE.SpriteMaterial({ map: cloudTex, transparent: true, opacity: 0.8, fog: false, depthWrite: false });
    cloudMaterials.push(material);
    const sprite = new THREE.Sprite(material);
    sprite.position.set((cloudRand() - 0.5) * 700, 70 + cloudRand() * 80, -150 - cloudRand() * 260);
    const s = 110 + cloudRand() * 130;
    sprite.scale.set(s, s * 0.5, 1);
    clouds.add(sprite);
  }
  scene.add(clouds);

  const starGeo = new THREE.BufferGeometry();
  const starPos = [];
  const starRand = lcg(9);
  for (let i = 0; i < 420; i++) {
    const a = starRand() * Math.PI * 2; const e = 0.12 + starRand() * 1.3;
    starPos.push(Math.cos(a) * Math.cos(e) * 420, Math.sin(e) * 420, Math.sin(a) * Math.cos(e) * 420);
  }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.8, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.9, depthWrite: false }));
  stars.visible = false;
  scene.add(stars);

  const pmrem = new THREE.PMREMGenerator(renderer);
  let envTarget = null;
  function refreshEnvironment(groundColor) {
    const envScene = new THREE.Scene();
    envScene.add(new THREE.Mesh(skyDome.geometry, skyMaterial));
    const floor = new THREE.Mesh(new THREE.CircleGeometry(430, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(groundColor).multiplyScalar(0.6) }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1;
    envScene.add(floor);
    const sunBall = new THREE.Mesh(new THREE.SphereGeometry(28, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 6.6, 5.6) }));
    sunBall.position.copy(skyUniforms.uSunDir.value).multiplyScalar(380);
    envScene.add(sunBall);
    // Reflected street silhouette. Bake once per route rather than rendering
    // six live cameras as the vehicle moves.
    const profile = lcg(71);
    const blocks = new THREE.InstancedMesh(new THREE.BoxGeometry(),
      new THREE.MeshBasicMaterial(), 32);
    const dummy = new THREE.Object3D();
    for (let i=0; i<blocks.count; i++) {
      const a = i*Math.PI*2/blocks.count;
      const height = 8+profile()*58;
      dummy.position.set(Math.cos(a)*92, height/2-1, Math.sin(a)*92);
      dummy.scale.set(8+profile()*10,height,10);
      dummy.rotation.y = -a;
      dummy.updateMatrix();
      blocks.setMatrixAt(i,dummy.matrix);
      blocks.setColorAt(i,skyUniforms.uHorizon.value.clone().multiplyScalar(0.12+profile()*0.33));
    }
    envScene.add(blocks);
    const next = pmrem.fromScene(envScene, 0.02, 1, 1000);
    blocks.dispose();
    scene.environment = next.texture;
    if (envTarget) envTarget.dispose();
    envTarget = next;
    envScene.traverse((o) => { if (o.geometry && o.geometry !== skyDome.geometry) o.geometry.dispose(); if (o.material && o.material !== skyMaterial) o.material.dispose(); });
  }

  // ----- Ground, road and kerbs -----
  const asphalt = track(asphaltTexture());
  asphalt.repeat.set(2, LENGTH / 8);
  scrolling(asphalt, 8);
  const grass = track(grassTexture());
  grass.repeat.set(70, LENGTH / 6);
  scrolling(grass, 6);
  const pavers = track(paverTexture());
  pavers.repeat.set(1.8, LENGTH / 2);
  scrolling(pavers, 2);
  const paversWide = pavers.clone();
  paversWide.needsUpdate = true;
  own.push(paversWide);
  paversWide.repeat.set(3, LENGTH / 2);
  scrolling(paversWide, 2);
  const waterTex = track(waterTexture());
  waterTex.repeat.set(12, LENGTH / 10);
  scrolling(waterTex, 10);

  const routeStart = scene.children.length;
  const groundMat = new THREE.MeshStandardMaterial({ map: grass, color: 0x91ad89, roughness: 0.95 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(420, LENGTH), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -0.15, CENTER_Z);
  ground.receiveShadow = true;
  scene.add(ground);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF * 2, LENGTH), new THREE.MeshStandardMaterial({ map: asphalt, roughness: 0.88, metalness: 0.02 }));
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, -0.04, CENTER_Z);
  road.receiveShadow = true;
  scene.add(road);

  const curbMat = stdMat(0xcfcbbd, { rough: 0.85 });
  const walkMat = new THREE.MeshStandardMaterial({ map: pavers, color: 0xd9d3c3, roughness: 0.9 });
  for (const s of [-1, 1]) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.2, LENGTH), curbMat);
    curb.position.set(s * (ROAD_HALF - 0.22), 0.02, CENTER_Z);
    curb.receiveShadow = true;
    scene.add(curb);
    const walk = new THREE.Mesh(new THREE.PlaneGeometry(FACE - ROAD_HALF, LENGTH), walkMat);
    walk.rotation.x = -Math.PI / 2;
    walk.position.set(s * ((FACE + ROAD_HALF) / 2), 0.125, CENTER_Z);
    walk.receiveShadow = true;
    scene.add(walk);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.01, LENGTH), stdMat(0xf4f2dc, { rough: 0.6 }));
    edge.position.set(s * (ROAD_HALF - 0.55), 0.001, CENTER_Z);
    scene.add(edge);
  }
  // Fixed lane lines: double yellow centre and solid white edges
  const lineMat = stdMat(0xf4f2dc, { rough: 0.6 });
  const yellowMat = stdMat(0xf0c64a, { rough: 0.6 });
  const addLine = (x, w, mat) => {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(w, LENGTH), mat);
    line.rotation.x = -Math.PI / 2;
    line.position.set(x, 0.002, CENTER_Z);
    line.receiveShadow = true;
    scene.add(line);
  };
  addLine(-0.11, 0.1, yellowMat);
  addLine(0.11, 0.1, yellowMat);
  for (const x of [-ROAD_HALF + 0.65, ROAD_HALF - 0.65]) addLine(x, 0.14, lineMat);

  const dashes = [];
  const DASH_SPACING = 13;
  const DASH_COUNT = 41;
  const dashGeo = new THREE.PlaneGeometry(0.12, 6);
  for (const x of [LANES[0] / 2 + LANES[1] / 2, LANES[2] / 2 + LANES[3] / 2]) {
    for (let i = 0; i < DASH_COUNT; i++) {
      const d = new THREE.Mesh(dashGeo, lineMat);
      d.rotation.x = -Math.PI / 2;
      d.position.set(x, 0.003, -490 + i * DASH_SPACING);
      d.receiveShadow = true;
      scene.add(d);
      dashes.push(d);
    }
  }

  const water = new THREE.Mesh(new THREE.PlaneGeometry(260, LENGTH), new THREE.MeshStandardMaterial({ map: waterTex, color: 0x4c93b5, roughness: 0.18, metalness: 0.25, envMapIntensity: 1.4 }));
  water.rotation.x = -Math.PI / 2;
  water.receiveShadow = true;
  scene.add(water);

  const routeObjs = scene.children.slice(routeStart);
  let freeMode = false;

  // ----- Facades and signs -----
  const facadeMats = new Map();
  const facadeMaps = {};
  let nightGlow = 0;
  function facadeMaterial(kind, tint) {
    const key = `${kind}|${tint}`;
    if (!facadeMats.has(key)) {
      if (!facadeMaps[kind]) { facadeMaps[kind] = makeFacadeMaps(kind); own.push(facadeMaps[kind].map, facadeMaps[kind].emissive); }
      const maps = facadeMaps[kind];
      const material = new THREE.MeshStandardMaterial({
        map: maps.map, color: tint, roughness: kind === 'glass' ? 0.25 : 0.85, metalness: kind === 'glass' ? 0.35 : 0,
        emissive: 0xffffff, emissiveMap: maps.emissive, emissiveIntensity: nightGlow, envMapIntensity: kind === 'glass' ? 1.3 : 0.5
      });
      facadeShade(material);
      facadeMats.set(key, material);
    }
    return facadeMats.get(key);
  }
  const signMats = SHOP_SIGNS.map(([text, bg]) => {
    const tex = track(signTexture(text, bg));
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.12 });
  });
  const ergMat = new THREE.MeshStandardMaterial({ map: track(signTexture('ERP', '#f4f4ef', '#c62828', 256, 128)), roughness: 0.5 });
  const limitMat = new THREE.MeshStandardMaterial({ map: track(signTexture('50', '#ffffff', '#c62828', 128, 128)), roughness: 0.5 });
  const zebraMat = new THREE.MeshStandardMaterial({ map: track(zebraTexture()), transparent: true, roughness: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const checkerMat = new THREE.MeshStandardMaterial({ map: track(checkerTexture(40, 2, 16)), roughness: 0.6 });
  const finishFloorMat = new THREE.MeshStandardMaterial({ map: track(checkerTexture(28, 4, 16)), roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -3 });

  function walls(parent, kind, tint, x, y, z, w, h, d) {
    const maps = facadeMaps[kind] || (facadeMaterial(kind, tint), facadeMaps[kind]);
    const bay = kind === 'glass' ? [0.8, 1, 1.35][Math.floor(w+d)%3] : 1;
    const m = new THREE.Mesh(wallsGeometry(w, h, d, maps.tileW * bay, maps.tileH), facadeMaterial(kind, tint));
    // Vary frontages without changing collision or consuming the layout RNG.
    const style = Math.floor(7*w+13*d)%3;
    if (kind === 'hdb' && h > 10) {
      for (const side of [-1,1]) {
        for(let k=0;k<3;k++) {
          const level=y-h/2+h*(k+1)/4;
          box(parent,M.concrete,x+side*(w/2+0.34),level,z,0.9,0.23,d*0.77);
          box(parent,M.glassDark,x+side*(w/2+0.74),level+0.51,z,0.12,0.8,d*0.77);
        }
      }
    }
    if (kind === 'glass' && h > 16) {
      if (style===0) {
        for(const side of [-1,1]) for(const offset of [-0.29,0,0.29]) {
          box(parent,M.white,x+side*(w/2+0.12),y,z+d*offset,0.56,h,0.28);
        }
      } else if (style===1) {
        for(const t of [-0.32,-0.16,0,0.16,0.32]) box(parent,M.concrete,x,y+h*t,z,w+0.9,0.26,d+0.9);
      } else {
        box(parent,M.glassDark,x,y+h/2+0.9,z,w*0.75,1.8,d*0.78);
        box(parent,M.pole,x,y+h/2+1.9,z,w*0.78,0.25,d*0.81);
      }
      const trim = Math.floor(w) % 2 ? M.pole : M.concrete;
      for (const sign of [-1,1]) {
        for (const end of [-1,1]) {
          box(parent, trim, x + sign * (w/2-0.17), y, z + end * (d/2-0.17), 0.58, h, 0.58);
        }
      }
      if (h > 40) {
        for (const level of [-0.21,0.21]) box(parent, trim, x, y+h*level, z, w+0.65, 0.56, d+0.65);
      }
    }
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }

  // ----- Reusable prefabs -----
  function buildPalmCrown() {
    const parts = [];
    const frond = new THREE.PlaneGeometry(0.7, 3.4, 2, 7);
    const p = frond.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const t = (p.getY(i) + 1.7) / 3.4;
      p.setX(i, p.getX(i) * (1 - t * 0.85) * (0.6 + Math.sin(t * Math.PI) * 0.9));
      p.setZ(i, -t * t * 1.5 + Math.abs(p.getX(i)) * -0.5);
      p.setY(i, t * 3.4);
    }
    frond.computeVertexNormals();
    return { frond };
  }
  const palmCrown = buildPalmCrown();
  const palmFrondMat = new THREE.MeshStandardMaterial({ color: 0x3d8a4e, roughness: 0.75, side: THREE.DoubleSide });
  function addPalm(parent, x, z, rand) {
    footShade(parent,x,z,6.5,5.4);
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const lean = (rand() - 0.5) * 0.25;
    const h = 5 + rand() * 1.6;
    const segs = 6;
    for (let i = 0; i < segs; i++) {
      const t = i / segs;
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.15 - t * 0.05, 0.19 - t * 0.05, h / segs + 0.05, 7), M.trunk);
      seg.position.set(lean * t * t * h * 0.5, (i + 0.5) * (h / segs), 0);
      seg.rotation.z = -lean * t * 0.9;
      g.add(seg);
    }
    const crown = new THREE.Group();
    crown.position.set(lean * h * 0.5, h, 0);
    for (let i = 0; i < 9; i++) {
      const f = new THREE.Mesh(palmCrown.frond, palmFrondMat);
      const holder = new THREE.Group();
      holder.rotation.y = (i / 9) * Math.PI * 2 + rand() * 0.3;
      f.rotation.x = -1.15 + rand() * 0.25;
      f.position.y = 0.05;
      holder.add(f);
      crown.add(holder);
    }
    mesh(crown, shared.sphere, M.trunk, 0, 0, 0, 0.3, 0.25, 0.3);
    for (let i = 0; i < 3; i++) mesh(crown, shared.sphere, M.trunk, Math.cos(i * 2.1) * 0.25, -0.2, Math.sin(i * 2.1) * 0.25, 0.14, 0.18, 0.14);
    g.add(crown);
    parent.add(g);
  }

  function addRainTree(parent, x, z, rand) {
    footShade(parent,x,z,6.5,5.4);
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const h = 3.3 + rand() * 1.9;
    const spread = 1.6 + rand() * 1.2;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.29, h, 8), M.trunk);
    trunk.position.y = h / 2;
    g.add(trunk);
    for (let i=0; i<5; i++) {
      const a = i*1.257 + rand()*0.35;
      const dx = Math.cos(a), dz = Math.sin(a);
      const reach = spread * (0.54 + rand()*0.7);
      const rise = 1.1 + rand()*1.2;
      const base = new THREE.Vector3(0,h-0.8,0);
      const axis = new THREE.Vector3(dx*reach,rise,dz*reach);
      const limb = mesh(g, shared.cyl, M.trunk,0,0,0,0.105,axis.length(),0.105);
      limb.position.copy(base).addScaledVector(axis,0.5);
      limb.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),axis.clone().normalize());
      const crown = base.add(axis);
      mesh(g, shared.ico, M.leafDark, crown.x,crown.y,crown.z,1.4,0.78,1.35);
      for (let j=-1; j<=1; j++) {
        const r = 0.85+rand()*0.75;
        const tuft = mesh(g, shared.tuft, j===0 ? M.leafDark : M.leaf,
          crown.x+dz*j*1.18, crown.y+0.28+rand()*0.92, crown.z-dx*j*1.18,r,0.68*r,1.1*r);
        tuft.rotation.y = a+j;
      }
    }
    parent.add(g);
  }

  function addLamp(parent, x, z) {
    const s = Math.sign(x);
    cyl(parent, M.pole, x, 0, z, 0.2, 0.5);
    cyl(parent, M.pole, x, 0.5, z, 0.09, 6.2);
    const arm = box(parent, M.pole, x - s * 0.9, 6.55, z, 1.8, 0.09, 0.09);
    arm.rotation.z = s * 0.06;
    box(parent, M.dark, x - s * 1.85, 6.45, z, 0.95, 0.12, 0.3);
    box(parent, M.lampOn, x - s * 1.85, 6.37, z, 0.8, 0.04, 0.22);
  }

  function addHedge(parent, x, z, len) {
    footShade(parent,x,z,2.2,len*1.6);
    box(parent, M.planter, x, 0.28, z, 0.7, 0.4, len);
    mesh(parent, shared.box, M.hedge, x, 0.68, z, 0.6, 0.45, len - 0.15);
  }

  function addPedestrian(parent, x, z, rand) {
    const g = new THREE.Group();
    g.userData.dynamic = true;
    const shirt = M.shirts[Math.floor(rand() * M.shirts.length)];
    const skin = M.skin[Math.floor(rand() * M.skin.length)];
    const pants = M.pants[Math.floor(rand() * M.pants.length)];
    const scale = 0.9 + rand() * 0.2;
    g.scale.setScalar(scale);
    mesh(g, shared.cyl, shirt, 0,1.18,0,0.206,0.56,0.14);
    mesh(g,shared.sphere,shirt,0,1.43,0,0.255,0.105,0.145);
    mesh(g,shared.cyl,skin,0,1.55,0,0.077,0.19,0.077);
    if (scale > 1) box(g, M.pants[0], 0,1.22,-0.165,0.33,0.44,0.16);
    const head = mesh(g, shared.sphere, skin, 0, 1.68, 0, 0.12, 0.14, 0.12);
    head.userData.sharedGeometry = true;
    mesh(g, shared.sphere, M.hair, 0, 1.763, -0.025, 0.133, 0.095, 0.135);
    const knees=[], elbows=[];
    if(scale<0.97) mesh(g,shared.sphere,M.hair,0,1.71,-0.145,0.084,0.105,0.09);
    const legs = [];
    const arms = [];
    for (const s of [-1, 1]) {
      const legPivot = new THREE.Group();
      legPivot.position.set(s * 0.11, 0.9, 0);
      legPivot.userData.dynamic = true;
      mesh(legPivot,shared.cyl,pants,0,-0.195,0,0.097,0.48,0.102);
      const knee=new THREE.Group();
      knee.position.y=-0.41;
      legPivot.add(knee);
      knees.push(knee);
      mesh(knee,shared.cyl,pants,0,-0.2,0,0.076,0.43,0.082);
      mesh(knee,shared.sphere,M.dark,0,-0.43,0.05,0.09,0.069,0.15);
      g.add(legPivot);
      legs.push(legPivot);
      const armPivot = new THREE.Group();
      armPivot.position.set(s * 0.27, 1.45, 0);
      armPivot.userData.dynamic = true;
      mesh(armPivot,shared.sphere,shirt,0,-0.125,0,0.075,0.187,0.083);
      const elbow=new THREE.Group();
      elbow.position.y=-0.27;
      armPivot.add(elbow);
      elbows.push(elbow);
      mesh(elbow,shared.cyl,scale<0.97?shirt:skin,0,-0.133,0,0.049,0.3,0.056);
      mesh(elbow,shared.sphere,skin,0,-0.305,0,0.049,0.08,0.061);
      g.add(armPivot);
      arms.push(armPivot);
    }
    const detail=new THREE.Group();
    detail.add(...g.children);
    const distant=new THREE.Group();
    mesh(distant,shared.cyl,pants,0,0.45,0,0.17,0.9,0.1);
    mesh(distant,shared.cyl,shirt,0,1.2,0,0.25,0.63,0.15);
    mesh(distant,shared.sphere,skin,0,1.66,0,0.13,0.17,0.13);
    distant.visible=false;
    g.add(detail,distant);
    g.position.set(x, 0.13, z);
    g.userData.ped = { legs, arms, knees, elbows, detail, distant, dir: rand() > 0.5 ? 1 : -1, speed: 0.9 + rand() * 0.7, phase: rand() * 6.28 };
    g.rotation.y = g.userData.ped.dir > 0 ? 0 : Math.PI;
    parent.add(g);
    return g;
  }

  function addBusStop(parent, side, z) {
    const x = side * 12.8;
    const g = new THREE.Group();
    g.position.set(x, 0.13, z);
    box(g, M.pole, 0, 2.6, 0, 2.2, 0.1, 4.2);
    // Illuminated timetable panel and slatted bench back.
    box(g,M.lampOn,0,2.51,0,0.14,0.04,3.5);
    box(g,M.white,side*0.91,1.53,-1.24,0.06,1.2,1);
    for (let row=0;row<5;row++) {
      box(g,row===0 ? M.busBlue : M.pole,side*0.867,1.93-row*0.18,-1.24,0.03,row===0?0.19:0.04,0.78);
    }
    for (let i=0;i<3;i++) box(g,M.wood,side*0.56,0.68+i*0.13,0,0.07,0.092,2.6);
    box(g, M.busBlue, 0, 2.72, 0, 2.3, 0.05, 4.3);
    for (const dz of [-2, 2]) for (const dx of [-0.95, 0.95]) box(g, M.pole, dx, 1.3, dz, 0.07, 2.6, 0.07);
    box(g, M.glassDark, side * 0.95, 1.4, 0, 0.04, 2.0, 3.8);
    box(g, M.glassDark, 0, 1.4, 1.98, 1.8, 2.0, 0.04);
    box(g, M.wood, side * 0.3, 0.5, 0, 0.5, 0.06, 2.6);
    box(g, M.pole, side * 0.3, 0.25, 0, 0.45, 0.5, 0.06);
    box(g, M.signGreen, -side * 1.4, 1.5, 2.2, 0.06, 0.5, 0.5);
    cyl(g, M.pole, -side * 1.4, 0, 2.2, 0.04, 3.1);
    box(g, M.busBlue, -side * 1.4, 3.15, 2.2, 0.08, 0.5, 0.5);
    parent.add(g);
  }

  function addTrafficSignals(parent, z, drive = 'left', arrows = true, bulbs = M) {
    for (const side of [-1, 1]) {
      const x = side * (arrows?11.5:ROAD_HALF+0.75);
      cyl(parent, M.pole, x, 0, z, 0.1, 6.6);
      box(parent, M.pole, x/2, 6.5, z, Math.abs(x), 0.14, 0.14);
      for (const lane of side < 0 ? [-5.3, -1.77] : [1.77, 5.3]) {
        const head = new THREE.Group();
        head.position.set(lane, 6.0, z);
        head.rotation.y = (side < 0)===(drive==='left') ? 0 : Math.PI;
        box(head, M.dark, 0, 0, 0, 0.36, 1.05, 0.3);
        box(head, M.dark, 0, 0.62, 0.1, 0.5, 0.06, 0.34);
        mesh(head, shared.cyl, bulbs.tlRed, 0, 0.33, 0.16, 0.12, 0.06, 0.12).rotation.x = Math.PI / 2;
        mesh(head, shared.cyl, bulbs.tlAmber, 0, 0, 0.16, 0.12, 0.06, 0.12).rotation.x = Math.PI / 2;
        mesh(head, shared.cyl, bulbs.tlGreen, 0, -0.33, 0.16, 0.12, 0.06, 0.12).rotation.x = Math.PI / 2;
        parent.add(head);
      }
      box(parent, M.dark, x - side * 0.2, 2.3, z + 0.3, 0.3, 0.45, 0.3);
      box(parent, bulbs.walk || M.tlGreen, x - side * 0.2, 2.4, z + 0.46, 0.18, 0.18, 0.02);
      box(parent, M.signGreen, x - side * 0.2, 1.4, z - 0.25, 0.14, 0.2, 0.12);
    }
    // Keep zebra / stop lines flush with asphalt (parent may already sit on a hill).
    const stripes = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF * 2 - 0.6, 3.4), zebraMat);
    stripes.rotation.x = -Math.PI / 2;
    stripes.position.set(0, 0.02, z - 3.2);
    stripes.receiveShadow = true;
    parent.add(stripes);
    const incoming = drive === 'left' ? -1 : 1;
    box(parent, lineMat, incoming * 6.5, 0.02, z + 0.9, 12.8, 0.008, 0.4);
    if (arrows) {
      // Incoming lane arrows, pointing toward the crossing in the arm's local frame.
      for (const lane of [3.5, 9.5]) {
        const x = lane * incoming;
        box(parent, lineMat, x, 0.014, z + 10, 0.28, 0.008, 4);
        for (const sign of [-1,1]) {
          box(parent, lineMat, x + sign * 0.45, 0.015, z + 8.6, 0.3, 0.008, 1.75).rotation.y = sign * 0.59;
        }
      }
      for (const side of [-1,1]) {
        const x = side * (ROAD_HALF - 1.04);
        box(parent, M.dark, x, 0.009, z + 5, 0.55, 0.012, 1);
        for (let k=-2;k<=2;k++) box(parent, M.pole, x, 0.02, z + 5 + k * 0.18, 0.52, 0.012, 0.06);
      }
    }
  }

  function addGantry(parent, z) {
    const span = ROAD_HALF * 2 + 1.4;
    for (const side of [-1, 1]) {
      box(parent, M.pole, side * (ROAD_HALF + 0.7), 3.3, z, 0.35, 6.6, 0.35);
      box(parent, M.concrete, side * (ROAD_HALF + 0.7), 0.2, z, 0.7, 0.4, 0.7);
    }
    box(parent, M.pole, 0, 6.65, z, span, 0.6, 0.6);
    box(parent, M.pole, 0, 6.2, z, span - 0.2, 0.12, 0.12);
    for (const x of LANES) {
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.75), ergMat);
      sign.position.set(x, 5.7, z + 0.33);
      parent.add(sign);
      box(parent, M.dark, x, 6.1, z, 0.6, 0.3, 0.5);
    }
  }

  function addSignPost(parent, side, z) {
    const x = side * 11.7;
    cyl(parent, M.pole, x, 0, z, 0.05, 3.2);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.75), limitMat);
    face.position.set(x, 3.0, z + 0.07);
    parent.add(face);
  }

  function addBin(parent, side, z) {
    box(parent, M.green, side * 11.7, 0.55, z, 0.45, 0.75, 0.45);
    box(parent, M.dark, side * 11.7, 0.97, z, 0.5, 0.08, 0.5);
  }

  function addHydrant(parent, side, z) {
    cyl(parent, M.hydrant, side * 11.5, 0.13, z, 0.13, 0.6);
    mesh(parent, shared.sphere, M.hydrant, side * 11.5, 0.78, z, 0.14, 0.1, 0.14);
  }

  // ----- Buildings -----
  function roofDetails(parent, x, topY, w, d, rand) {
    box(parent, M.roof, x, topY + 0.02, 0, w, 0.06, d);
    const mw = w * 0.35; const md = d * 0.3;
    box(parent, M.concrete, x + (rand() - 0.5) * w * 0.3, topY + 1.4, (rand() - 0.5) * d * 0.4, mw, 2.8, md);
    for (let i = 0; i < 3; i++) box(parent, M.metal, x + (rand() - 0.5) * w * 0.7, topY + 0.45, (rand() - 0.5) * d * 0.7, 1.4, 0.8, 1.2);
    cyl(parent, M.dark, x + w * 0.2, topY + 0.06, d * 0.15, 0.04, 6 + rand() * 6);
    mesh(parent, shared.sphere, M.red, x + w * 0.2, topY + 12.1, d * 0.15, 0.14, 0.14, 0.14);
    const edge = 0.5;
    box(parent, M.concrete, x, topY + 0.3, d / 2 - edge / 2, w, 0.6, edge);
    box(parent, M.concrete, x, topY + 0.3, -d / 2 + edge / 2, w, 0.6, edge);
    box(parent, M.concrete, x + w / 2 - edge / 2, topY + 0.3, 0, edge, 0.6, d);
    box(parent, M.concrete, x - w / 2 + edge / 2, topY + 0.3, 0, edge, 0.6, d);
  }

  // Blender modules face +X. Share source buffers across blocks and let
  // mergeStatics fold each part into the existing street material batches.
  function frontage(parent, name, side, distance, y, z) {
    for (const [material, geometry] of architectureParts[name]) {
      const part = new THREE.Mesh(geometry, M[material]);
      part.userData.sharedGeometry = true;
      part.position.set(side * distance, y, z);
      if (side > 0) part.rotation.y = Math.PI;
      parent.add(part);
    }
  }

  function addShophouse(parent, side, zc, rand, { face = FACE } = {}) {
    const w = 9 + rand() * 3;
    const d = 3.6 * Math.round((15 + rand() * 4) / 3.6);
    const floors = 2 + (rand() > 0.5 ? 1 : 0);
    const groundH = 4;
    const upperH = floors * 3.4;
    const H = groundH + upperH;
    const paint = Math.floor(rand() * SHOP_TINTS.length);
    const tint = SHOP_TINTS[paint];
    const tenants = signMats.slice();
    const cx = side * (face + w / 2);
    const g = new THREE.Group();
    g.position.set(0, 0, zc);
    parent.add(g);
    walls(g, 'shophouse', tint, cx, groundH + upperH / 2, 0, w, upperH, d);
    box(g, M.roof, cx, H + 0.02, 0, w, 0.06, d);
    const shopX = side * (face + 1.7 + (w - 1.7) / 2);
    box(g, stdMat(tint, { rough: 0.8 }), shopX, groundH / 2, 0, w - 1.7, groundH, d);
    box(g, storefront, side * (face + 1.68), 1.85, 0, 0.06, 3.0, d * 0.94);
    const bays = Math.round(d / 3.6);
    for (let k = 0; k <= bays; k++) {
      const dz = -d / 2 + k * (d / bays);
      cyl(g, M.white, side * (face + 0.45), 0.13, dz, 0.24, groundH - 0.13);
      box(g, M.white, side * (face + 0.45), 0.2, dz, 0.55, 0.14, 0.55);
    }
    box(g, M.white, side * (face + 0.1), groundH - 0.15, 0, 0.5, 0.3, d);
    box(g, M.concrete, side * (face + 0.8), 0.1, 0, 1.8, 0.04, d);
    for (let k = 0; k < bays; k++) {
      const dz = -d / 2 + (k + 0.5) * (d / bays);
      // Narrow party walls and stepped cornices break up the terrace.
      const ridge = H + 0.38 + ((paint + k) % 3) * 0.24;
      const edge = dz - 1.8;
      box(g, M.white, side * (face - 0.08), (ridge + 4) / 2, edge, 0.28, ridge - 4, 0.19);
      box(g, M.concrete, side * (face - 0.04), (ridge + H) / 2, dz, 0.24, ridge - H, 3.6);
      box(g, M.white, side * (face - 0.12), ridge, dz, 0.48, 0.14, 3.6);
      frontage(g, 'arcade', side, face + 0.7, 0, dz);
      for (let floor = 0; floor < floors; floor++) {
        const y = groundH + floor * 3.4;
        frontage(g, 'arch', side, face, y, dz);
        if (floor === 0 && (k + floors) % 2 === 0) {
          frontage(g, 'garden', side, face, y, dz);
        }
      }
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 0.78), tenants.splice(Math.floor(rand() * tenants.length), 1)[0]);
      sign.position.set(side * (face - 0.02), 3.45, dz);
      sign.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      g.add(sign);
      const awning = box(g, rand() > 0.5 ? M.red : M.busBlue, side * (face + 0.55), 2.8, dz, 1.0, 0.06, 2.8);
      awning.rotation.z = side * 0.35;
      box(g,awning.material,side*(face+0.09),2.54,dz,0.065,0.21,2.8);
      box(g,M.white,side*(face+0.06),2.45,dz,0.04,0.045,2.8);
    }
    const roofShape = new THREE.Shape([new THREE.Vector2(-w / 2 - 0.4, 0), new THREE.Vector2(w / 2 + 0.4, 0), new THREE.Vector2(0, 2.3)]);
    const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: d + 0.8, bevelEnabled: false });
    roofGeo.translate(0, 0, -(d + 0.8) / 2);
    const roofMesh = new THREE.Mesh(roofGeo, M.tile);
    roofMesh.position.set(cx, H, 0);
    g.add(roofMesh);
    box(g, M.concrete, cx, H + 2.25, 0, 0.3, 0.2, d + 0.9);
    g.userData.d = d;
    return g;
  }

  function addTower(parent, side, zc, rand, plaza, { kind: forced = null, boost = 0, face = FACE } = {}) {
    const kinds = ['glass', 'hdb', 'concrete'];
    const picked = kinds[Math.floor(rand() * kinds.length)];
    const kind = forced || picked;
    const w = 11 + rand() * 4;
    const d = 20 + rand() * 7;
    const H = 20 + rand() * 46 + boost;
    const offset = plaza ? 6 : 0;
    const cx = side * (face + offset + w / 2);
    const tints = { glass: [0xffffff, 0xd9f0ee, 0xe3e9f7], hdb: [0xf3e6c8, 0xdfeaf2, 0xf2d8d0, 0xe6efd6], concrete: [0xffffff, 0xece6da, 0xdfe6e8] };
    const tint = tints[kind][Math.floor(rand() * tints[kind].length)];
    const g = new THREE.Group();
    g.position.set(0, 0, zc);
    parent.add(g);
    footShade(g,cx-side*w*0.5,0,9,d*1.4);
    const podiumH = 5;
    box(g, M.concrete, cx - side * 0.2, podiumH / 2, 0, w + 0.4, podiumH, d + 0.4);
    box(g, storefront, cx - side * (w / 2 + 0.27), 2.4, 0, 0.1, 4.2, d * 0.84);
    for(const end of [-1,1]){
      box(g,storefront,cx,2.18,end*(d/2+0.23),w*0.83,3.6,0.1);
      box(g,M.pole,cx,4.12,end*(d/2+0.6),w,0.19,1.25);
    }
    box(g, M.white, cx - side * (w / 2 + 0.9), 3.9, 0, 1.6, 0.18, d * 0.5);
    for (const dz of [-d * 0.22, d * 0.22]) cyl(g, M.white, cx - side * (w / 2 + 1.5), 0, dz, 0.14, 3.9);
    // Recessed shop entrances and a projecting canopy along the street.
    const entry = cx - side * (w / 2 + 0.34);
    for (let bay=-3; bay<=3; bay++) box(g, M.pole, entry, 2.1, bay*d*0.13, 0.2, 4.2, 0.13);
    box(g, M.shopGlow, entry, 3.55, 0, 0.18, 0.09, d*0.76);
    frontage(g, 'lobby', side, side * entry, 0, 0);
    // Fins and recessed balcony bands give the street wall real depth.
    const front=cx-side*w/2;
    const stepped = H > 34 && rand() > 0.45;
    const lowH = stepped ? H * 0.55 : H;
    if(kind==='glass'){
      for(let bay=-2;bay<=2;bay++){
        box(g,M.pole,front-side*0.21,(lowH+5)/2,bay*d*0.23,0.48,lowH-5,0.18);
      }
    }else{
      for(let y=6;y<lowH-2;y+=6.4){
        const z=d*(w>13?0.21:-0.21);
        box(g,M.concrete,front-side*0.75,y,z,1.6,0.24,d*0.46);
        box(g,M.glassDark,front-side*1.49,y+0.61,z,0.1,1,d*0.46);
      }
    }
    walls(g, kind, tint, cx, podiumH + (lowH - podiumH) / 2, 0, w, lowH - podiumH, d);
    box(g, M.roof, cx, lowH + 0.02, 0, w, 0.06, d);
    if (stepped) {
      const w2 = w * 0.78; const d2 = d * 0.78;
      walls(g, kind, tint, cx + side * (w - w2) / 2, lowH + (H - lowH) / 2, 0, w2, H - lowH, d2);
      roofDetails(g, cx + side * (w - w2) / 2, H, w2, d2, rand);
    } else {
      roofDetails(g, cx, H, w, d, rand);
    }
    if (plaza) {
      box(g, new THREE.MeshStandardMaterial({ map: pavers, color: 0xd9d3c3, roughness: 0.9 }), side * (face + 3.1), 0.09, 0, 6.2, 0.1, d);
      addRainTree(g, side * (face + 3.3), -d * 0.3, rand);
      addRainTree(g, side * (face + 3.3), d * 0.3, rand);
      for (const dz of [-4, 0, 4]) box(g, M.planter, side * (face + 1.2), 0.35, dz, 0.6, 0.5, 1.4);
      box(g, M.wood, side * (face + 4.5), 0.45, 0, 0.5, 0.08, 2.2);
      box(g, M.pole, side * (face + 4.5), 0.22, 0, 0.45, 0.4, 2.0);
    }
    g.userData.d = d;
    return g;
  }

  // A 20 m parcel with a glazed retail base and three different upper floors.
  // Keep the property line behind trees and the public walking path.
  function addInfill(parent, side, z, rand, type, setback = 15) {
    const depth = 11 + rand() * 3;
    const span = 17 + rand() * 4;
    const line = setback + rand() * 1.6;
    const x = side * (line + depth / 2);
    const levels = 3 + Math.floor(rand() * 4);
    const terrace = type === 'terrace';
    const office = type === 'office';
    const trim = office ? M.pole : terrace ? M.white : M.wood;
    const g = new THREE.Group();
    g.position.z = z;
    parent.add(g);
    footShade(g, side * line, 0, 8, span + 3);
    box(g, M.dark, x, 2.1, 0, depth, 4.2, span);
    box(g, storefront, side * (line - 0.04), 2, 0, 0.1, 3.65, span - 0.4);
    for (const end of [-1, 1]) {
      box(g, storefront, x, 2, end * (span / 2 + 0.04), depth - 0.4, 3.65, 0.1);
    }
    for (let j = -3; j <= 3; j++) {
      if (j) box(g, trim, side * (line - 0.18), 2, j * (span - 0.3) / 6, 0.42, 4, 0.27);
    }
    frontage(g, 'lobby', side, line - 0.1, 0, 0);
    box(g, trim, x - side * 0.8, 4, 0, depth + 2, 0.4, span + 0.7);
    const floor = 3.35;
    const height = floor * levels;
    const inset = terrace ? 2.1 : 0;
    walls(g, office || terrace ? 'glass' : 'concrete', office ? 0xb9d0d5 : 0xe1d6c4,
      x + side * inset / 2, 4.2 + height / 2, 0, depth - inset, height, span);
    if (terrace) {
      for (let j = 0; j < levels; j++) {
        const y = 4.2 + floor * j;
        box(g, M.white, x, y, 0, depth + 0.7, 0.22, span + 0.8);
        box(g, M.glassDark, side * line, y + 0.56, 0, 0.1, 0.9, span);
        box(g, M.metal, side * line, y + 1.04, 0, 0.15, 0.07, span);
        const at = (j % 2 ? -1 : 1) * span * 0.26;
        box(g, M.planter, side * (line - 0.24), y + 0.44, at, 0.59, 0.64, span * 0.42);
        box(g, M.hedge, side * (line - 0.24), y + 0.93, at, 0.61, 0.46, span * 0.41);
      }
    } else {
      const count = office ? 10 : 5;
      for (let j = 0; j <= count; j++) {
        box(g, trim, side * (line - 0.25), 4.2 + height / 2, span * (j / count - 0.5),
          office ? 0.72 : 0.46, height, office ? 0.14 : 0.34);
      }
      for (let j = 1; j < levels; j += office ? 2 : 1) {
        box(g, M.concrete, x, 4.2 + j * floor, 0, depth + 0.6, 0.19, span + 0.6);
      }
    }
    const top = height + 4.2;
    box(g, trim, x, top, 0, depth + 0.9, 0.35, span + 0.9);
    box(g, M.roof, x + side * 1.5, top + 1.2, -2, depth * 0.45, 2.4, span * 0.49);
    if (terrace) box(g, M.hedge, side * (line + 0.5), top + 0.6, 0, 1, 0.9, span - 1);
    // Include the projecting roof in the streamed street's packing width.
    g.userData.d = span + 0.9;
    return g;
  }

  function addSkyline(parent, side, rand, far) {
    const kinds = ['glass', 'concrete', 'hdb'];
    for (let i = 0; i < 2; i++) {
      const w = 12 + rand() * 10; const d = 12 + rand() * 12;
      const h = (far ? 25 : 38) + rand() * (far ? 40 : 88);
      const x = side * ((far ? 135 : 45) + i * 26 + rand() * 8);
      const z = -13 - i * 30 - rand() * 8;
      const kind = kinds[Math.floor(rand() * kinds.length)];
      const tint = kind === 'glass' ? 0xcfe3ea : 0xe9e4d8;
      const step = h > 68 ? h * 0.72 : h;
      walls(parent, kind, tint, x, step / 2, z, w, step, d);
      box(parent, M.roof, x, step, z, w, 0.2, d);
      if (step < h) {
        const tx = x + side * w * 0.1;
        walls(parent, kind, tint, tx, (step + h) / 2, z, w * 0.74, h - step, d * 0.75);
        box(parent, M.roof, tx, h, z, w * 0.75, 0.3, d * 0.76);
        box(parent, M.pole, tx, h + 1.6, z, w * 0.4, 3.2, d * 0.48);
      }
    }
  }

  const streetMix = [
    ['heritage', 'terrace'], ['office', 'heritage'], ['brick', 'office'], ['terrace', 'brick'],
    ['heritage', 'office'], ['terrace', 'heritage'], ['office', 'brick'], ['brick', 'terrace']
  ];

  // ----- Blocks -----
  function buildBlock(route, i, rand) {
    const block = new THREE.Group();
    block.position.z = -i * BLOCK_LENGTH;
    block.userData.landmarks = [];
    for (const side of [-1, 1]) {
      const onWater = route.water === side;
      let id = null;
      if (onWater) {
        if (i % 2 === 0 && route.waterLandmarks) id = route.waterLandmarks[(i / 2) % route.waterLandmarks.length | 0];
      } else if (route.water || (i % 2 === 0) === (side === -1)) {
        id = route.landmarks[i % route.landmarks.length];
      }
      if (!onWater) {
        const type = streetMix[i % streetMix.length][side > 0 ? 1 : 0];
        const lot = lcg(Math.floor(rand() * 0x7fffffff));
        if (type === 'heritage') addShophouse(block, side, -15, lot, { face: 15 });
        else addInfill(block, side, -15, lot, type);
      }
      if (id) {
        const landmark = buildLandmark(id);
        landmark.position.set(side * (onWater ? 22 : 12), 0, -44);
        if (side === 1) landmark.rotation.y = Math.PI;
        block.add(landmark);
        block.userData.landmarks.push(landmark.userData.name);
      } else if (!onWater) {
        addTower(block, side, -44, rand, true);
      }
      addSkyline(block, side, rand, onWater);
    }
    for (let k = 0; k < 4; k++) {
      const pairs = [[-1, -8 - k * 16, -2 - k * 16], [1, -16 - k * 16, -10 - k * 16]];
      for (const [side, treeZ, lampZ] of pairs) {
        addLamp(block, side * 11.9, lampZ);
        if (route.water === side) continue;
        if ((i + k) % 3 === 0) addRainTree(block, side * 13.0, treeZ, rand);
        else addPalm(block, side * 12.7, treeZ, rand);
        addHedge(block, side * 11.4, treeZ - 4.2 + (k % 2) * 0.3, 5.5);
      }
    }
    addTrafficSignals(block, -34, route.drive || 'left');
    for (const side of [-1, 1]) {
      if (route.water === side) continue;
      if ((i + (side > 0 ? 1 : 0)) % 2 === 0) addBusStop(block, side, -58);
      addSignPost(block, side, -4);
      addBin(block, side, -22);
      addHydrant(block, side, -46);
      for (let p = 0; p < 2; p++) addPedestrian(block, side * (12.2 + rand() * 2.2), -6 - rand() * 52, rand);
    }
    if (i % 4 === 1) addGantry(block, -24);
    mergeStatics(block);
    for (const child of block.children) child.updateMatrixWorld(true);
    return block;
  }

  function disposeBlock(block) {
    block.traverse((o) => {
      if (o.userData.merged && o.geometry) o.geometry.dispose();
    });
    disposeLandmarks(block);
  }

  function animatePedestrians(blocks, time, dt) {
    for (const block of blocks) {
      for (const child of block.children) {
        const p = child.userData.ped;
        if (!p) continue;
        child.position.z += p.dir * p.speed * dt;
        if (child.position.z > -2) child.position.z = -62;
        if (child.position.z < -62) child.position.z = -2;
        const swing = Math.sin(time * p.speed * 4.5 + p.phase) * 0.7;
        child.position.y = 0.13 + Math.abs(swing)*0.055;
        child.rotation.z = swing*0.045;
        p.legs[0].rotation.x = swing; p.legs[1].rotation.x = -swing;
        p.arms[0].rotation.x = -swing * 0.8; p.arms[1].rotation.x = swing * 0.8;
      }
    }
  }

  function createFinishGate() {
    const gate = new THREE.Group();
    const postX = ROAD_HALF + 0.9;
    const span = ROAD_HALF * 2 + 2;
    for (const side of [-1, 1]) {
      box(gate, M.pole, side * postX, 3.6, 0, 0.5, 7.2, 0.5);
      box(gate, M.concrete, side * postX, 0.25, 0, 0.9, 0.5, 0.9);
    }
    box(gate, M.pole, 0, 7.2, 0, span, 0.9, 0.7);
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(span - 1, 1.0), checkerMat);
    banner.position.set(0, 6.3, 0.0);
    gate.add(banner);
    const front = new THREE.Mesh(new THREE.PlaneGeometry(span - 1, 0.8), new THREE.MeshStandardMaterial({ map: track(signTexture('FINISH', '#111', '#ffffff', 512, 48)), roughness: 0.6 }));
    front.position.set(0, 7.2, 0.37);
    gate.add(front);
    const line = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF * 2, 2), finishFloorMat);
    line.rotation.x = -Math.PI / 2;
    line.position.set(0, 0.012, 0);
    gate.add(line);
    gate.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    gate.visible = false;
    scene.add(gate);
    return gate;
  }

  let currentRoute = null;
  let planetSky = false;
  const horizonTint = new THREE.Color(), zenithTint = new THREE.Color(), sunTint = new THREE.Color();
  const blend = new THREE.Color();
  function applySky({light,rain,dusk},keepRoute) {
    if (!currentRoute) return;
    const night = 1-light;
    if (keepRoute) {
      horizonTint.set(currentRoute.sky);
      zenithTint.copy(horizonTint).lerp(blend.set(currentRoute.night ? 0x070b24 : 0x2f6fb8),0.58);
      sunTint.set(currentRoute.sunColor);
    } else {
      horizonTint.set(0x172344).lerp(blend.set(0xc8e3f6),light).lerp(blend.set(0xff9861),dusk);
      zenithTint.set(0x040924).lerp(blend.set(0x367ec3),light).lerp(blend.set(0x565687),dusk);
      sunTint.set(0x91abfa).lerp(blend.set(0xfff1d9),light).lerp(blend.set(0xffac6a),dusk);
    }
    const overcast = blend.set(0x93a6b9).multiplyScalar(0.08+light*0.92);
    horizonTint.lerp(overcast,rain*0.8);
    zenithTint.lerp(overcast,rain*0.66);
    skyUniforms.uHorizon.value.copy(horizonTint);
    skyUniforms.uZenith.value.copy(zenithTint);
    skyUniforms.uSunColor.value.copy(sunTint).multiplyScalar(1-0.9*rain);
    skyUniforms.uGlow.value = (0.05+light*0.3)*(1-rain);
    scene.background.copy(horizonTint);
    scene.fog.color.copy(horizonTint);
    sun.color.copy(sunTint);
    sun.intensity = (keepRoute ? currentRoute.sun : 0.52+light*2.1)*(1-0.77*rain);
    hemi.intensity = (keepRoute ? currentRoute.hemi*0.55 : 0.68+light*0.65)*(1-0.25*rain);
    hemi.color.copy(zenithTint).lerp(blend.set(0xffffff),0.24+light*0.47);
    scene.environmentIntensity = (0.28+0.66*light)*(1-0.32*rain);
    stars.visible = night>0.8 && rain<0.2;
    stars.material.opacity = night*(1-rain);
    clouds.visible = true;
    for (const m of cloudMaterials) {
      m.color.copy(horizonTint).lerp(blend.set(0xffffff),light*0.6*(1-rain));
      m.opacity = 0.32+0.4*light+0.2*rain;
    }
    nightGlow = night*0.95 + rain*0.2;
    for (const mat of facadeMats.values()) mat.emissiveIntensity = nightGlow;
    for (const mat of signMats) mat.emissiveIntensity = 0.12+0.58*nightGlow;
    M.lampOn.emissiveIntensity = 1+2*nightGlow;
    storefront.emissiveIntensity = 0.33+1.07*nightGlow;
    M.shopGlow.emissiveIntensity = 0.35+0.85*nightGlow;
  }

  function setRoute(route, bake = true) {
    currentRoute = route;
    const night = !!route.night;
    nightGlow = night ? 0.9 : 0;
    for (const material of facadeMats.values()) material.emissiveIntensity = nightGlow;
    for (const m of signMats) m.emissiveIntensity = night ? 0.7 : 0.12;
    M.lampOn.emissiveIntensity = night ? 3 : 1;
    storefront.emissiveIntensity = night ? 1.4 : 0.33;
    M.shopGlow.emissiveIntensity = night ? 1.2 : 0.35;
    const horizon = new THREE.Color(route.sky);
    const luminance = horizon.r * 0.3 + horizon.g * 0.59 + horizon.b * 0.11;
    const zenith = horizon.clone().lerp(new THREE.Color(night ? 0x070b24 : 0x2f6fb8), night ? 0.65 : 0.55);
    if (!night && luminance < 0.5) zenith.multiplyScalar(0.7);
    skyUniforms.uHorizon.value.copy(horizon);
    skyUniforms.uZenith.value.copy(zenith);
    skyUniforms.uSunColor.value.set(route.sunColor);
    skyUniforms.uGlow.value = night ? 0.05 : 0.35;
    stars.visible = night;
    const cloudTint = new THREE.Color(0xffffff).lerp(horizon, night ? 0.75 : 0.25);
    cloudMaterials.forEach((m) => { m.color.copy(cloudTint); m.opacity = night ? 0.35 : 0.8; });
    scene.background = horizon.clone();
    scene.fog.color.copy(horizon);
    groundMat.color.set(route.ground);
    hemi.intensity = route.hemi * 0.55;
    sun.intensity = route.sun;
    sun.color.set(route.sunColor);
    scene.environmentIntensity = night ? 0.35 : 0.94;
    hemi.color.copy(zenith).lerp(new THREE.Color(0xffffff),night ? 0.24 : 0.71);
    hemi.groundColor.set(route.ground).lerp(new THREE.Color(0x877d72),0.58);
    water.visible = !freeMode && !!route.water;
    if (route.water) {
      water.material.color.set(route.waterColor);
      water.position.set(route.water * (64 + 130 - 50), -0.08, CENTER_Z);
    }
    stars.material.opacity = 0.9;
    if (bake) refreshEnvironment(route.ground);
  }

  function scroll(meters, dt) {
    for (const s of scrollers) s.tex.offset.y += meters / s.tile;
    waterTex.offset.x += dt * 0.01;
    for (const d of dashes) {
      d.position.z += meters;
      if (d.position.z > 40) d.position.z -= DASH_SPACING * DASH_COUNT;
    }
    clouds.children.forEach((c) => {
      c.position.x += dt * 1.2;
      if (c.position.x > 380) c.position.x = -380;
    });
  }

  // Free roam hides the fixed route street and lets sky, clouds and shadows follow the car around the open city.
  function setFreeMode(on) {
    freeMode = on;
    for (const o of routeObjs) o.visible = !on;
    if (on) water.visible = false;
    else if (currentRoute) water.visible = !!currentRoute.water;
    if (!on) followPlayer(0, -30, true);
  }

  // Open-city shadow focus (opt-in via stabilizeShadows). Tracking every frame crawls a 2048²
  // map through dense building casters. Circuit/district keep continuous sun tracking — applying
  // re-anchors / castShadow toggles there caused race-ribbon shake after #157.
  let shadowAnchorX = 0;
  let shadowAnchorZ = 0;

  function followPlayer(x, z, reset = false, paceOrOpts = 0) {
    const { pace, stabilizeShadows } = parseFollowShadowOpts(paceOrOpts);
    const sky = reset ? [0, 0] : [x, z];
    skyDome.position.set(sky[0], 0, sky[1]);
    stars.position.set(sky[0], 0, sky[1]);
    clouds.position.set(sky[0], 0, sky[1]);
    if (reset || !stabilizeShadows) {
      shadowAnchorX = x;
      shadowAnchorZ = z;
      sun.position.set(x + SUN_OFFSET.x, SUN_OFFSET.y, z + SUN_OFFSET.z);
      sun.target.position.set(x, 0, z);
      sun.castShadow = true;
    } else {
      if (shouldReanchorShadow(x - shadowAnchorX, z - shadowAnchorZ)) {
        shadowAnchorX = x;
        shadowAnchorZ = z;
      }
      sun.position.set(shadowAnchorX + SUN_OFFSET.x, SUN_OFFSET.y, shadowAnchorZ + SUN_OFFSET.z);
      sun.target.position.set(shadowAnchorX, 0, shadowAnchorZ);
      // Stabilize path: never cast. Pace≤18 + 16 m re-anchors popped as low-speed shake;
      // pace>18 crawl was the mid-speed shimmer. Anchor stays frozen for a cheap resume.
      sun.castShadow = freeRoamCastShadow(pace);
    }
    sun.target.updateMatrixWorld();
  }

  // Sphere-net planet: sky follows the camera; artificial sun satellites drive the key lights.
  function followPlanetPlayer(position, { altitude = 0, cameraPosition = null, sunDirs = null } = {}) {
    const anchor = cameraPosition || position;
    skyDome.position.copy(anchor);
    stars.position.copy(anchor);
    clouds.position.copy(anchor);
    const space = THREE.MathUtils.clamp((altitude - 220) / 1000, 0, 1);
    // Local sky fades out in orbit so the planet atmosphere + starfield read as the real backdrop.
    skyDome.visible = space < 0.88;
    clouds.visible = false;
    stars.visible = space > 0.25;
    stars.material.opacity = 0.2 + space * 0.8;
    const primary = sunDirs && sunDirs[0];
    const secondary = sunDirs && sunDirs[1];
    if (primary && primary.lengthSq() > 1e-6) {
      sun.position.copy(primary).normalize().multiplyScalar(2800);
    } else {
      sun.position.set(900, 1400, -2200);
    }
    sun.target.position.set(0, 0, 0);
    sun.target.updateMatrixWorld();
    sun.intensity = THREE.MathUtils.lerp(2.55, 1.55, space);
    sun.color.set(0xffe6a8);
    sun.castShadow = false; // globe-scale shadows fight the tiny earth-route frustum
    if (secondary && secondary.lengthSq() > 1e-6) {
      sunB.position.copy(secondary).normalize().multiplyScalar(2600);
      sunB.target.position.set(0, 0, 0);
      sunB.target.updateMatrixWorld();
      sunB.intensity = THREE.MathUtils.lerp(1.7, 0.9, space);
      sunB.color.set(0xffc878);
    } else {
      sunB.intensity = 0;
    }
    // Cool alien fill — keep streets readable under satellite daylight.
    hemi.intensity = THREE.MathUtils.lerp(1.25, 0.35, space);
    hemi.color.set(0xe4f2ff);
    hemi.groundColor.set(0x2a2040);
    skyUniforms.uSunDir.value.copy(sun.position).normalize();
    skyUniforms.uGlow.value = THREE.MathUtils.lerp(0.45, 0.08, space);
    skyUniforms.uHorizon.value.set(space > 0.55 ? 0x06040e : 0x7eb8d4);
    skyUniforms.uZenith.value.set(space > 0.55 ? 0x02010a : 0x3a5a9a);
  }

  function setPlanetSky(on) {
    planetSky = on;
    if (!on) {
      skyDome.visible = true;
      clouds.visible = true;
      skyDome.scale.set(1, 1, 1);
      clouds.scale.set(1, 1, 1);
      sun.castShadow = true;
      sunB.intensity = 0;
      // Restore the active route's sky/lighting so free-roam entry does not wipe night/golden-hour looks.
      if (currentRoute) {
        const night = !!currentRoute.night;
        stars.visible = night;
        hemi.intensity = currentRoute.hemi * 0.55;
        sun.intensity = currentRoute.sun;
        sun.color.set(currentRoute.sunColor);
        skyUniforms.uSunColor.value.set(currentRoute.sunColor);
        skyUniforms.uGlow.value = night ? 0.05 : 0.35;
        const horizon = new THREE.Color(currentRoute.sky);
        const luminance = horizon.r * 0.3 + horizon.g * 0.59 + horizon.b * 0.11;
        const zenith = horizon.clone().lerp(new THREE.Color(night ? 0x070b24 : 0x2f6fb8), night ? 0.65 : 0.55);
        if (!night && luminance < 0.5) zenith.multiplyScalar(0.7);
        skyUniforms.uHorizon.value.copy(horizon);
        skyUniforms.uZenith.value.copy(zenith);
        scene.background = horizon.clone();
        scene.fog.color.copy(horizon);
        const cloudTint = new THREE.Color(0xffffff).lerp(horizon, night ? 0.75 : 0.25);
        cloudMaterials.forEach((m) => { m.color.copy(cloudTint); m.opacity = night ? 0.35 : 0.8; });
      } else {
        stars.visible = false;
        sun.intensity = 2.3;
        hemi.intensity = 1.2;
      }
      return;
    }
    // Huge sky shell so orbital cameras never see its outside as a solid blue ball.
    skyDome.scale.setScalar(48);
    clouds.scale.setScalar(1);
    clouds.visible = false;
  }

  const freeTexture = (tex) => {
    const t = tex.clone();
    t.repeat.set(1, 1);
    t.offset.set(0, 0);
    t.needsUpdate = true;
    own.push(t);
    return t;
  };

  const kit = {
    M, shared, box, cyl, mesh, walls, lineMat, curbMat, mergeStatics, freeTexture, asphalt, pavers, grass, waterTex,
    addShophouse, addTower, addInfill, addLamp, addPalm, addRainTree, addHedge, addPedestrian, addBusStop, addTrafficSignals, addSignPost, addBin, addHydrant
  };

  return {
    detail,
    atmosphere(dt, rain) {
      skyUniforms.uTime.value += dt;
      skyUniforms.uRain.value = rain;
    },
    applySky, roadSurface: road.material,
    get routeNight() { return !!currentRoute?.night; },
    get planetSky() { return planetSky; },
    restoreSky() { if (currentRoute) setRoute(currentRoute,false); },
    buildBlock, disposeBlock, setRoute, scroll, animatePedestrians, createFinishGate, setFreeMode,
    followPlayer, followPlanetPlayer, setPlanetSky, kit, sun, hemi
  };
}
