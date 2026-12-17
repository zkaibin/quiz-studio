import { mergeVehicle } from './city-gfx.js';
import { createSuvKit } from './city-suvs.js';

// Car catalog, upgrade maths and 3D model builders for City Driving.

export const UPGRADES = [
  { id: 'engine', label: 'Engine', blurb: '+top speed, +acceleration', baseCost: 10 },
  { id: 'tires', label: 'Tires', blurb: '+steering grip', baseCost: 8 },
  { id: 'brakes', label: 'Brakes', blurb: '+stopping power', baseCost: 8 }
];
export const MAX_UPGRADE_LEVEL = 5;

// Speeds are in m/s (x3.6 for km/h). Prices are in quiz reward points.
export const CARS = [
  {
    id: 'civic', name: 'Honda Civic Type R', tag: 'Hot hatch', price: 0, colors: [0xf2f2f2, 0xc8102e, 0x1b1d22, 0x1d4e9c],
    top: 52, accel: 6.2, brake: 24, handling: 1.0, build: { L: 4.56, W: 1.88, nose: 0.6, hood: 0.92, belt: 1.0, cowlU: 0.85, deckH: 1.1, tailH: 1.0, rf: 0.25, rr: -1.75, rearBase: -2.15, roofH: 1.44, wing: 'high', grille: 'wide' }
  },
  {
    id: 'audi', name: 'Audi RS 5', tag: 'Quattro coupe', price: 40, colors: [0x9aa0a6, 0x1b1d22, 0xc8102e, 0x2f5fa7],
    top: 66, accel: 8.0, brake: 27, handling: 1.05, build: { L: 4.78, W: 1.9, nose: 0.6, hood: 0.98, belt: 1.02, cowlU: 0.75, deckH: 1.08, tailH: 0.92, rf: -0.05, rr: -1.4, rearBase: -1.95, roofH: 1.4, wing: 'lip', grille: 'audi' }
  },
  {
    id: 'bmw', name: 'BMW M4', tag: 'Track coupe', price: 60, colors: [0x2b6fd0, 0xf2f2f2, 0x1b1d22, 0xe4a11b],
    top: 68, accel: 8.4, brake: 27, handling: 1.1, build: { L: 4.79, W: 1.9, nose: 0.58, hood: 0.96, belt: 1.0, cowlU: 0.8, deckH: 1.08, tailH: 0.92, rf: -0.05, rr: -1.35, rearBase: -1.95, roofH: 1.38, wing: 'lip', grille: 'bmw' }
  },
  {
    id: 'porsche', name: 'Porsche 911', tag: 'Rear-engine icon', price: 100, colors: [0xffc20e, 0xc8102e, 0x1b1d22, 0xd9dde0],
    top: 74, accel: 9.2, brake: 30, handling: 1.2, build: { L: 4.52, W: 1.85, nose: 0.55, hood: 0.92, belt: 0.98, cowlU: 1.0, deckH: 1.12, tailH: 1.0, rf: 0.3, rr: -1.4, rearBase: -2.0, roofH: 1.3, wing: 'duck', grille: 'porsche' }
  },
  {
    id: 'q7', name: 'Audi Q7', tag: 'Quattro family SUV', price: 120, colors: [0xf2f2f2, 0x1b1d22, 0x6f7479, 0x1d3f7a],
    top: 62, accel: 7.2, brake: 25, handling: 0.92, build: { L: 5.06, W: 1.97, nose: 1.08, hood: 1.16, belt: 1.22, cowlU: 0.95, deckH: 1.22, tailH: 1.14, rf: 0.3, rr: -1.8, rearBase: -2.3, roofH: 1.76, suv: true, taper: 0.03, radius: 0.41, bottom: 0.42, wf: 1.0, wr: 1.02, grille: 'q7' }
  },
  {
    id: 'x5', name: 'BMW X5', tag: 'Sports activity vehicle', price: 130, colors: [0xf2f2f2, 0x1b1d22, 0x2b6fd0, 0x8a1c24],
    top: 64, accel: 7.6, brake: 26, handling: 0.96, build: { L: 4.94, W: 2.0, nose: 1.08, hood: 1.16, belt: 1.22, cowlU: 0.9, deckH: 1.24, tailH: 1.16, rf: 0.25, rr: -1.75, rearBase: -2.2, roofH: 1.76, suv: true, taper: 0.03, radius: 0.41, bottom: 0.42, wf: 1.0, wr: 1.02, grille: 'x5' }
  },
  {
    id: 'gls', name: 'Mercedes-Benz GLS', tag: 'Luxury full-size SUV', price: 150, colors: [0x1b1d22, 0xf2f2f2, 0x9aa0a6, 0x1f3d2e],
    top: 60, accel: 6.8, brake: 25, handling: 0.88, build: { L: 5.21, W: 2.03, nose: 1.1, hood: 1.19, belt: 1.26, cowlU: 1.0, deckH: 1.28, tailH: 1.2, rf: 0.35, rr: -1.95, rearBase: -2.45, roofH: 1.84, suv: true, taper: 0.03, radius: 0.41, bottom: 0.42, wf: 1.0, wr: 1.02, rounding: 3.1, grille: 'gls' }
  },
  {
    id: 'rrs', name: 'Range Rover Sport', tag: 'Luxury off-roader', price: 170, colors: [0x1f3d2e, 0xf2f2f2, 0x1b1d22, 0xb9a37a],
    top: 63, accel: 7.4, brake: 25, handling: 0.94, build: { L: 4.95, W: 2.0, nose: 1.08, hood: 1.16, belt: 1.22, cowlU: 0.8, deckH: 1.22, tailH: 1.14, rf: 0.2, rr: -1.7, rearBase: -2.2, roofH: 1.78, suv: true, taper: 0.03, radius: 0.41, bottom: 0.42, wf: 1.0, wr: 1.02, rounding: 4.2, tumble: 0.03, blackRoof: true, grille: 'rrs' }
  },
  {
    id: 'lambo', name: 'Lamborghini Huracán', tag: 'Supercar', price: 200, colors: [0x7bc01a, 0xff7a00, 0x1b1d22, 0xd9a400],
    top: 82, accel: 10.2, brake: 32, handling: 1.15, build: { L: 4.52, W: 2.0, nose: 0.42, hood: 0.7, belt: 0.8, cowlU: 1.25, deckH: 0.95, tailH: 0.82, rf: 0.5, rr: -0.5, rearBase: -1.4, roofH: 1.16, wing: 'high', grille: 'lambo' }
  },
  {
    id: 'g63', name: 'Mercedes-AMG G 63', tag: 'Boxy icon · AMG', price: 230, colors: [0x1b1d22, 0xf2f2f2, 0x5a6b3a, 0xc8102e],
    top: 66, accel: 8.2, brake: 27, handling: 0.9, build: { L: 4.72, W: 1.99, nose: 1.06, hood: 1.16, belt: 1.26, cowlU: 0.72, deckH: 1.34, tailH: 1.24, rf: 0.6, rr: -1.85, rearBase: -2.22, roofH: 1.94, suv: true, taper: 0.03, radius: 0.41, bottom: 0.42, wf: 1.0, wr: 1.02, rounding: 6.5, tumble: 0.02, grille: 'g63' }
  },
  {
    id: 'urus', name: 'Lamborghini Urus', tag: 'Super SUV', price: 280, colors: [0xf2c200, 0xff7a00, 0x1b1d22, 0x7bc01a],
    top: 84, accel: 10, brake: 32, handling: 1.1, build: { L: 5.12, W: 2.02, nose: 0.98, hood: 1.06, belt: 1.1, cowlU: 0.9, deckH: 1.14, tailH: 1.04, rf: 0.2, rr: -1.35, rearBase: -2.35, roofH: 1.62, suv: true, taper: 0.03, radius: 0.42, bottom: 0.38, wf: 1.0, wr: 1.0, wing: 'lip', grille: 'urus' }
  },
  {
    id: 'volt', name: 'Volt Roadster X', tag: 'Flying hypercar · 2 km', price: 320, fly: true, maxAlt: 2000, colors: [0xd7dde3, 0x1d4e9c, 0xc8102e, 0x1b1d22],
    top: 92, accel: 11.5, brake: 34, handling: 1.2, build: { L: 4.26, W: 1.92, nose: 0.46, hood: 0.78, belt: 0.84, cowlU: 0.7, deckH: 0.96, tailH: 0.88, rf: 0.15, rr: -0.95, rearBase: -1.7, roofH: 1.2, wing: 'lip', grille: 'ev' }
  },
  {
    id: 'amalfi', name: 'Ferrari Amalfi Spider', tag: 'Flying racing spider · 2 km', price: 420, fly: true, maxAlt: 2000, colors: [0xc8102e, 0xf2f2f2, 0x1b1d22, 0xffc20e],
    top: 98, accel: 12.4, brake: 35, handling: 1.3, build: { L: 4.66, W: 1.97, nose: 0.44, hood: 0.76, belt: 0.82, cowlU: 0.95, deckH: 0.9, tailH: 0.78, rf: 0.35, rr: -0.85, rearBase: -1.55, roofH: 1.08, wing: 'lip', grille: 'ferrari', taper: 0.16, tumble: 0.12 }
  },
  {
    id: 'aether', name: 'Aether Nova GT', tag: 'Flying hypercar · 2 km', price: 500, fly: true, maxAlt: 2000, colors: [0x1b1d22, 0x7a5cff, 0xd7dde3, 0x00b3a4],
    top: 100, accel: 13, brake: 36, handling: 1.25, build: { L: 4.5, W: 1.98, nose: 0.4, hood: 0.7, belt: 0.78, cowlU: 0.9, deckH: 0.9, tailH: 0.8, rf: 0.3, rr: -0.75, rearBase: -1.6, roofH: 1.12, wing: 'high', grille: 'ev' }
  }
];

export const defaultUpgrades = () => ({ engine: 0, tires: 0, brakes: 0 });
export const upgradeCost = (id, level) => Math.round(UPGRADES.find((u) => u.id === id).baseCost * Math.pow(1.7, level));

export function computeStats(car, up = defaultUpgrades()) {
  return {
    top: car.top * (1 + 0.04 * up.engine),
    accel: car.accel * (1 + 0.06 * up.engine),
    handling: car.handling * (1 + 0.1 * up.tires),
    brake: car.brake * (1 + 0.08 * up.brakes)
  };
}

/**
 * Shared front-wheel steer lock (radians) for every drive mode.
 * Same car + upgrades → same feel in district / open / race / real.
 * Falls off gradually with speed so high-speed driving stays stable while
 * full lock still clears sharp corners; tire upgrades raise grip.
 */
export function maxSteerAngle(speed, handling = 1) {
  const absSpeed = Math.abs(Number(speed) || 0);
  const grip = Math.max(0.5, Number(handling) || 1);
  // Better tires hold a little more lock as pace rises.
  const speedRef = 12 + 3.5 * Math.max(0, grip - 1);
  const denom = 1 + (absSpeed / speedRef) ** 1.55;
  const handlingMul = 0.65 + 0.5 * grip;
  return (0.46 / denom) * handlingMul;
}

export function buildCarModel(THREE, car, colorHex) {
  const b = car.build;
  const group = new THREE.Group();
  const paint = new THREE.MeshPhysicalMaterial({ color: colorHex, roughness: 0.28, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.08 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x122433, roughness: 0.12, metalness: 0.42, clearcoat: 1 });
  const black = new THREE.MeshStandardMaterial({ color: 0x0c0e10, roughness: 0.7 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xdadde0, roughness: 0.2, metalness: 0.95 });
  const head = new THREE.MeshStandardMaterial({ color: 0xe3faff, emissive: 0x93dfff, emissiveIntensity: 1.6 });
  const tail = new THREE.MeshStandardMaterial({ color: 0xff2a2a, emissive: 0xff1010, emissiveIntensity: 0.9 });
  const tire = new THREE.MeshStandardMaterial({ color: 0x151717, roughness: 0.95 });

  const curve = (pts, count) => new THREE.CatmullRomCurve3(pts.map(([u, v]) => new THREE.Vector3(u, v, 0)), false, 'centripetal').getPoints(count);

  // Lofts smooth rounded-rectangle cross sections along the car length (u: front +, converted to world -z).
  const loft = (stations, material, { rounding = 3.2, tumble = 0.1, capShrink = 0.9 } = {}) => {
    const M = 40;
    const positions = [];
    const indices = [];
    stations.forEach((st) => {
      const yc = (st.top + st.bot) / 2;
      const hh = (st.top - st.bot) / 2;
      for (let k = 0; k < M; k++) {
        const t = (k / M) * Math.PI * 2;
        const c = Math.cos(t);
        const sn = Math.sin(t);
        const e = 2 / rounding;
        const x = st.w * Math.sign(c) * Math.pow(Math.abs(c), e) * (1 - tumble * Math.max(0, sn));
        const y = yc + hh * Math.sign(sn) * Math.pow(Math.abs(sn), e);
        positions.push(x, y, -st.u);
      }
    });
    for (let i = 0; i < stations.length - 1; i++) {
      for (let k = 0; k < M; k++) {
        const A = i * M + k;
        const B = i * M + ((k + 1) % M);
        const C = (i + 1) * M + k;
        const D = (i + 1) * M + ((k + 1) % M);
        indices.push(A, B, C, B, D, C);
      }
    }
    const cap = (index, flip) => {
      const st = stations[index];
      const center = positions.length / 3;
      positions.push(0, (st.top + st.bot) / 2, -st.u);
      for (let k = 0; k < M; k++) {
        const p = index * M + k;
        const q = index * M + ((k + 1) % M);
        indices.push(center, flip ? q : p, flip ? p : q);
      }
    };
    cap(0, true);
    cap(stations.length - 1, false);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material);
    group.add(mesh);
    return mesh;
  };
  const add = (geo, material, x, y, z) => {
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };
  const box = (w, h, d, material, x, y, z) => add(new THREE.BoxGeometry(w, h, d), material, x, y, z);

  const front = b.L / 2;
  const rear = -b.L / 2;
  const smooth = (x) => x * x * (3 - 2 * x);
  const electric = b.grille === 'ev';
  const exotic = b.roofH < 1.25;
  const radius = b.radius ?? (b.W > 1.95 ? 0.37 : 0.35);
  const axles = [front - (b.wf ?? 0.95), rear + (b.wr ?? 0.9)];
  const hoodLength=front-b.cowlU;
  const bodyTop = curve([
    [front, b.nose + 0.055], [front - 0.22, b.nose + 0.135], [front - hoodLength*0.53, b.hood - 0.055], [b.cowlU + hoodLength*0.22, b.hood],
    [b.cowlU, b.belt], [(b.cowlU + rear) / 2, (b.belt + b.deckH) / 2 + 0.02], [rear + 0.9, b.deckH], [rear + 0.2, b.deckH - 0.01], [rear, b.tailH]
  ], 90);
  const bodyBottom = b.bottom ?? (exotic ? 0.16 : 0.21);
  const flare = u => Math.exp(-Math.pow(Math.min(...axles.map(a=>Math.abs(a-u)))/0.48,2));
  loft(bodyTop.map((p) => {
    const toFront = front - p.x;
    const toRear = p.x - rear;
    const tp = b.taper ?? 0.14;
    const taper = 1 - tp * (1 - smooth(Math.min(1, toFront / 1.1))) - (tp / 2) * (1 - smooth(Math.min(1, toRear / 0.9)));
    const endLift = Math.max(0, 0.3 - Math.min(toFront, toRear)) * 0.15;
    return { u: p.x, top: p.y + flare(p.x)*0.028, bot: bodyBottom + endLift, w: (b.W / 2) * taper * (0.978+0.027*flare(p.x)) };
  }), paint, { rounding: b.suv ? 5.6 : 4.4, tumble: 0.035 });

  const roofMid = (b.rf + b.rr) / 2;
  const cabinTop = curve([
    [b.cowlU, b.belt - 0.02], [(b.cowlU + b.rf) / 2, (b.belt + b.roofH) / 2 + 0.02], [b.rf, b.roofH - 0.04], [roofMid, b.roofH + 0.02],
    [b.rr, b.roofH - 0.04], [(b.rr + b.rearBase) / 2, (b.roofH + b.deckH) / 2 + 0.02], [b.rearBase, b.deckH - 0.01]
  ], 60);
  // One continuous skin for the windscreen, doors, pillars and roof.
  // The two halves share their centreline. Each face uses the same section
  // vertices along the glass/paint boundary, even on steep hatchbacks.
  const panels = new Map();
  const panelIndex = (mat,n,j,side) => {
    if(!panels.has(mat)) panels.set(mat,{vertices:new Map(),positions:[],indices:[]});
    const {vertices,positions}=panels.get(mat);
    const key=(n*10+j)*(j===0?1:side);
    if(!vertices.has(key)){
      const [x,y]=rings[n][j];
      vertices.set(key,positions.length/3);
      positions.push(side*x,y,-cabinTop[n].x);
    }
    return vertices.get(key);
  };
  const ring = (p) => {
    const t = (b.cowlU-p.x)/(b.cowlU-b.rearBase);
    const base = b.belt+(b.deckH-b.belt)*t-0.065;
    const top = Math.max(base+0.015,p.y);
    const width = b.W/2*(b.suv?0.91:0.875);
    const shoulder = width-(top-base)*(b.suv?0.19:0.38);
    const arch = Math.min(0.075,(top-base)*0.38);
    return [[0,top],[shoulder*0.57,top-arch*0.14],[shoulder*0.87,top-arch*0.4],
      [shoulder*0.96,top-arch*0.66],[shoulder,top-arch],
      [shoulder+0.018,top-arch*1.32],[width-0.018,base+0.025],[width,base],
      [width*0.95,base-0.09]];
  };
  const rings = cabinTop.map(ring);
  for(let i=1;i<rings.length;i++){
    const u=(cabinTop[i-1].x+cabinTop[i].x)/2;
    const roof=u<b.rf && u>b.rr;
    const pillar=Math.abs(u-roofMid)<0.062 && !exotic;
    const rearPost=u<b.rr+0.08;
    for(let k=0;k<rings[i].length-1;k++){
      let mat=glass;
      if(k<3 && roof) mat=b.blackRoof||electric?black:paint;
      if(k===3 || k===4 || k>=7 || (k>=5&&rearPost)) mat=paint;
      if(k===6 || (k===5&&pillar)) mat=black;
      for(const side of [-1,1]){
        const a=panelIndex(mat,i-1,k,side), c=panelIndex(mat,i,k,side);
        const d=panelIndex(mat,i,k+1,side), e=panelIndex(mat,i-1,k+1,side);
        const {indices}=panels.get(mat);
        if(side>0) indices.push(a,c,d,a,d,e);
        else indices.push(a,d,c,a,e,d);
      }
    }
  }
  for(const [material,{positions,indices}] of panels){
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    add(geo,material,0,0,0);
  }
  // Swept mirror caps, stalks and silver backing.
  for (const sign of [-1,1]) {
    const x = sign * b.W / 2, z = 0.19-b.cowlU;
    box(0.25,0.035,0.065,black,x*0.92,b.belt+0.04,z).rotation.z = sign*0.23;
    add(new THREE.SphereGeometry(1,16,8),paint,x*1.06,b.belt+0.09,z).scale.set(0.137,0.066,0.094);
    add(new THREE.SphereGeometry(1,12,6),chrome,x*1.06,b.belt+0.09,z+0.058).scale.set(0.109,0.05,0.04);
  }
  // Underbody and splitter
  box(b.W * 0.72, 0.08, b.L - 0.7, black, 0, bodyBottom, 0);
  if (!b.suv) box(b.W * 0.8, 0.05, 0.2, black, 0, bodyBottom, -(front - 0.08));

  const suv = b.suv ? createSuvKit({ THREE, car, b, add, box, mats: { paint, black, chrome, head, tail, tire } }) : null;

  // Tapered lens and duct sections, swept back into the corners.
  const rz = -rear+0.02;
  const fascia = new THREE.MeshStandardMaterial({color:0x10161e,metalness:0.48,roughness:0.21});
  const blade = (mat,side,z,rows,depth=0.035) => {
    const pos=[], idx=[];
    for(const [x,y,height,sweep=0] of rows){
      const f=z-Math.sign(z)*sweep;
      for(const [dy,dz] of [[-1,0],[1,0],[1,-depth],[-1,-depth]])
        pos.push(side*x,y+height*dy/2,f+Math.sign(z)*dz);
    }
    for(let i=4;i<pos.length/3;i+=4){
      for(let j=0;j<4;j++){
        const a=i+j,c=i+(j+1)%4;
        idx.push(a-4,a,c,c,c-4,a-4);
      }
    }
    const n=pos.length/3-4;
    idx.push(0,1,2,0,2,3,n,n+2,n+1,n,n+3,n+2);
    if(side*z<0) idx.reverse();
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    add(geo,mat,0,0,0);
  };
  if(suv){
    suv.front();
    suv.rear();
    if(car.id==='q7'||car.id==='gls'){
      for(const side of [-1,1]){
        const y=b.tailH-0.097;
        const lens=[[0,y,0.063],[0.45,y,0.074],[0.79,y+0.02,0.14],[0.92,y+0.035,0.08,0.05],[0.962,y+0.048,0.018,0.32]];
        blade(fascia,side,rz+0.02,lens,0.065);
        blade(tail,side,rz+0.026,lens.map(([x,v,h,d])=>[x,v+h*0.18,h*0.27,d]));
        for(let i=0;i<5;i++){
          const x=0.53+i*0.056;
          blade(tail,side,rz+0.029,[[x,y-0.032,0.013],[x+0.032,y-0.012,0.02]]);
        }
      }
    }
  } else {
    const w=b.W/2;
    const low=bodyBottom+0.04;
    const y=b.nose-0.008;
    const split=b.grille==='bmw';
    for(const side of [-1,1]){
      blade(black,side,-front-0.055,[[0,low,0.055],[w*0.68,low,0.05],[w*0.95,low+0.025,0.038,0.25]],0.32);
      const gap=split?0.034:0;
      const h=electric?0.062:(y-low)*0.63;
      blade(fascia,side,-front-0.018,[[gap,low+0.04+h/2,h],[0.34,low+0.04+h/2,h],[0.47,low+0.07+h/2,h*0.62]]);
      if(exotic&&!electric){
        for(const dy of [-0.024,0.018]) blade(black,side,-front-0.031,
          [[0,low+0.04+h/2+dy,0.016],[0.42,low+0.06+h/2+dy,0.016]]);
      }
      if(!electric&&!exotic) for(let i=1;i<=6;i++)
        box(0.012,h*0.72,0.012,chrome,side*(gap+i*0.052),low+0.04+h/2,-front-0.024);
      blade(black,side,-front-0.023,[[0.52,low+0.075,0.04],[0.7,low+0.105,0.145],[0.85,low+0.15,0.13,0.09]],0.16);
      const start=electric?0:exotic?0.48:0.36;
      const lens=[[start,y-0.018,0.074],[0.65,y,0.104],[w*0.82,y+0.026,0.083,0.012],[w*0.94,y+0.105,0.012,0.43]];
      blade(fascia,side,-front-0.029,lens,0.08);
      blade(head,side,-front-0.037,lens.map(([x,v,h,d])=>[x,v+h*0.19,h*0.26,d]));
      if(b.grille==='porsche'){
        const lamp=add(new THREE.SphereGeometry(1,20,12),fascia,side*0.64,b.hood-0.14,-front+0.49);
        lamp.scale.set(0.158,0.072,0.206);
        lamp.rotation.x=-0.38;
        for(const dx of [-0.047,0.047]) for(const dz of [-0.05,0.05])
          add(new THREE.SphereGeometry(0.032,10,6),head,side*0.64+dx,b.hood-0.081+dz*0.4,-front+0.49+dz);
      }
      const r=b.tailH-0.096;
      const lamps=[[0,r,0.099],[0.42,r,0.11],[w*0.76,r+0.024,0.145],[w*0.89,r+0.04,0.095,0.035],[w*0.966,r+0.066,0.012,0.37]];
      blade(fascia,side,rz+0.015,lamps,0.079);
      blade(tail,side,rz+0.023,lamps.map(([x,v,h,d])=>[x,v+h*0.14,h*0.23,d]));
      for(let i=0;i<(electric?6:3);i++){
        const x=0.44+i*(electric?0.05:0.093);
        blade(tail,side,rz+0.025,[[x,r-0.029,0.012],[x+0.03,r-0.013,0.017]]);
      }
    }
  }

  // Wings and spoilers
  if (b.wing === 'high') {
    for (const s of [-1, 1]) box(0.06, 0.28, 0.2, black, s * (b.W / 2 - 0.3), b.tailH + 0.12, rz - 0.12);
    box(b.W - 0.1, 0.05, 0.38, black, 0, b.tailH + 0.28, rz - 0.12);
  } else if (b.wing === 'lip') {
    box(b.W - 0.4, 0.05, 0.16, black, 0, b.deckH + 0.03, rz - 0.15);
  } else if (b.wing === 'duck') {
    box(b.W - 0.5, 0.06, 0.2, paint, 0, b.tailH + 0.02, rz - 0.25);
  }

  // Recessed rear panel, plate, diffuser, sill lines and segmented LED signatures.
  const satin = new THREE.MeshStandardMaterial({ color: 0x596670, metalness: 0.48, roughness: 0.32 });
  const plate = new THREE.MeshStandardMaterial({ color: 0xffcf54 });
  const waist = b.tailH * 0.68;
  box(0.58, 0.19, 0.045, black, 0, waist, rz);
  box(0.46, 0.115, 0.018, plate, 0, waist, rz + 0.03);
  // Raised seven-segment registration digits, baked into the black trim mesh.
  const digits = ['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg'];
  const serial = String(6100 + CARS.indexOf(car)*13);
  [...serial].forEach((digit,i) => {
    for (const segment of digits[digit]) {
      const [dx,dy] = {a:[0,1],b:[1,0.5],c:[1,-0.5],d:[0,-1],e:[-1,-0.5],f:[-1,0.5],g:[0,0]}[segment];
      box(dx?0.008:0.045,dx?0.034:0.008,0.006,black,(i-1.5)*0.075+dx*0.023,waist+dy*0.035,rz+0.041);
    }
  });
  for(const side of [-1,1]){
    const y=bodyBottom+0.09;
    blade(black,side,rz+0.035,[[0,y,0.13],[0.43,y,0.14],[0.72,y+0.045,0.21],[b.W*0.46,y+0.06,0.075,0.24]],0.26);
    if(!b.suv) blade(fascia,side,rz+0.012,[[0.29,waist,0.028],[0.55,waist-0.035,0.046],[0.82,waist-0.006,0.019,0.012]]);
  }
  for (let i = -2; i <= 2; i++) box(0.022, 0.14, 0.22, satin, i * 0.15, bodyBottom + 0.05, rz - 0.04);
  for (const side of [-1, 1]) {
    const x = side * b.W / 2;
    box(0.06, 0.1, b.L - 2.7, black, x * 0.986, bodyBottom + 0.075, 0);
    box(0.03, 0.023, b.L - 2.74, satin, x, bodyBottom + 0.11, 0);
    box(0.044, 0.038, 0.19, chrome, x * 0.94, b.belt - 0.16, 0.12);
    if (!b.suv) {
      if (car.id !== 'civic' && !electric) {
        add(new THREE.TorusGeometry(0.06,0.012,6,18), chrome, x * 0.56, bodyBottom + 0.1, rz + 0.04);
        add(new THREE.CircleGeometry(0.052,18),black,x * 0.56,bodyBottom + 0.1,rz + 0.04);
      }
    }
  }
  // Sculpted rocker panels and door shut lines on the body loft.
  const sport = car.id === 'civic';
  const detail = sport ? new THREE.MeshStandardMaterial({ color: 0xc61e29, roughness:0.36 }) : satin;
  for (const sign of [-1,1]) {
    const x = sign * b.W/2;
    const length = b.L-(b.wf??0.95)-(b.wr??0.9)-0.64;
    box(0.115,0.115,length,black,x*0.955,bodyBottom+0.074,0);
    box(0.04,0.026,length,detail,x*1.012,bodyBottom+0.047,0);
    for (const z of [-length*0.34, b.suv?0.02:0.47, ...(b.suv?[length*0.38]:[])]) {
      const top = bodyTop.reduce((a,p)=>Math.abs(p.x+z)<Math.abs(a.x+z)?p:a).y;
      const power = 2/(b.suv ? 5.6 : 4.4);
      const points = [];
      for (let i=-5;i<=8;i++) {
        const theta = i * Math.PI/20;
        const v = Math.sign(i)*Math.abs(Math.sin(theta))**power;
        const w = (0.98+0.027*flare(-z))*Math.cos(theta)**power*(1-0.035*Math.max(0,v));
        points.push(new THREE.Vector3(x*w,bodyBottom+(top-bodyBottom)*(1+v)/2,z));
      }
      add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),28,0.007,5,false),satin,0,0,0);
    }
    if (sport) {
      box(0.046,0.12,0.42,black,sign*0.89,b.tailH+0.28,rz-0.12);
      box(0.015,0.05,0.4,detail,sign*0.915,b.tailH+0.28,rz-0.12);
    }
  }
  if (sport) {
    box(1.38,0.16,0.16,black,0,0.39,rz-0.025);
    for (let n=-1;n<=1;n++) {
      const tip = add(new THREE.CylinderGeometry(0.075,0.075,0.2,20),chrome,n*0.164,0.353,rz+0.026);
      tip.rotation.x=Math.PI/2;
      add(new THREE.CircleGeometry(0.061,20),black,n*0.164,0.353,rz+0.128);
    }
    box(1.48,0.034,0.07,detail,0,bodyBottom+0.022,-front-0.023);
  }
  // Wheels
  const wheels = [];
  const frontPivots = [];
  const WHEEL_STYLES = {
    civic: { spokes: 5, thick: 0.09, rim: 0x23262a, caliper: 0xc8102e, lugs: true },
    audi: { spokes: 10, thick: 0.035, rim: 0xb9bec4, caliper: 0xc8102e, lugs: true },
    bmw: { spokes: 5, thick: 0.07, rim: 0x2b2e33, caliper: 0x2b6fd0, lugs: false },
    porsche: { spokes: 5, thick: 0.05, rim: 0xcfd2d6, caliper: 0xffc20e, lugs: true },
    lambo: { spokes: 6, thick: 0.11, rim: 0x111214, caliper: 0xff7a00, lugs: false },
    volt: { spokes: 8, thick: 0.03, rim: 0xc9ced3, caliper: 0x1d4e9c, lugs: false },
    amalfi: { spokes: 5, thick: 0.08, rim: 0x1a1c1f, caliper: 0xffc20e, lugs: true },
    aether: { spokes: 12, thick: 0.025, rim: 0x2a2d33, caliper: 0x7a5cff, lugs: false },
    q7: { spokes: 10, thick: 0.035, rim: 0xc3c7cb, caliper: 0x8a1c24, lugs: true },
    x5: { spokes: 10, thick: 0.05, rim: 0x2b2e33, caliper: 0x2b6fd0, lugs: false },
    gls: { spokes: 5, thick: 0.08, rim: 0xd4d7da, caliper: 0xd4d7da, lugs: true },
    rrs: { spokes: 5, thick: 0.1, rim: 0x16181a, caliper: 0xc8102e, lugs: false },
    g63: { spokes: 6, thick: 0.1, rim: 0x2a2d30, caliper: 0xc8102e, lugs: true },
    urus: { spokes: 5, thick: 0.09, rim: 0x202226, caliper: 0xf2c200, lugs: false }
  };
  const wheelStyle = WHEEL_STYLES[car.id] || WHEEL_STYLES.civic;
  const rimMat = new THREE.MeshStandardMaterial({ color: wheelStyle.rim, roughness: 0.25, metalness: 0.9 });
  const spokeMat = rimMat;
  const discMat = new THREE.MeshStandardMaterial({ color: 0xa9adae, roughness: 0.4, metalness: 0.58 });
  const caliperMat = new THREE.MeshStandardMaterial({ color: wheelStyle.caliper, roughness: 0.4 });
  const wheelX = b.W / 2 - 0.12;
  for (const x of [-wheelX, wheelX]) {
    for (const z of [-(front - (b.wf ?? 0.95)), (-rear) - (b.wr ?? 0.9)]) {
      const arch = new THREE.Mesh(new THREE.CylinderGeometry(radius + 0.035, radius + 0.035, 0.035, 32, 1, false, 0, Math.PI), black);
      arch.rotation.z = Math.PI / 2;
      arch.position.set(Math.sign(x) * (b.W / 2 - 0.01), radius, z);
      group.add(arch);
      const fender = add(new THREE.TorusGeometry(radius+0.041,0.024,7,32,Math.PI),
        b.suv ? black : paint, Math.sign(x)*(b.W/2-0.005),radius,z);
      fender.rotation.y = Math.PI/2;
      const pivot = new THREE.Group();
      pivot.position.set(x, radius, z);
      const spin = new THREE.Group();
      const sd = Math.sign(x);
      // Revolved shoulders and four tread channels leave the spoke openings clear.
      const section = [[0.69,-0.14],[0.89,-0.14],[0.99,-0.117],[1,-0.095]];
      for (const y of [-0.072,-0.024,0.024,0.072]) section.push([1,y-0.005],[0.976,y],[1,y+0.005]);
      section.push([1,0.095],[0.99,0.117],[0.89,0.14],[0.69,0.14],[0.69,-0.14]);
      const tyre = new THREE.Mesh(new THREE.LatheGeometry(section.map(([r,y]) => new THREE.Vector2(radius*r,y)),40),tire);
      tyre.rotation.z = Math.PI/2;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(radius*0.698,0.016,8,40),rimMat);
      rim.rotation.y = Math.PI/2;
      rim.position.x = sd*0.144;
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(radius*0.55,radius*0.55,0.018,32),discMat);
      disc.rotation.z = Math.PI/2;
      disc.position.x = sd*0.086;
      spin.add(tyre,disc,rim);
      const n = wheelStyle.spokes;
      for (let i=0; i<n; i++) {
        const angle = 2*Math.PI*i/n;
        for (const split of n>7?[0]:[-1,1]) {
          const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.031,0.028,radius*0.66),spokeMat);
          const a = angle + split*0.13;
          spoke.rotation.x = a + split*0.095;
          spoke.position.set(sd*0.147,-Math.sin(a)*radius*0.365,Math.cos(a)*radius*0.365);
          spin.add(spoke);
        }
      }
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.062,0.065,0.04,16),rimMat);
      hub.rotation.z = Math.PI/2;
      hub.position.x = sd*0.148;
      spin.add(hub);
      for (let i=0;i<5;i++) {
        const lug = new THREE.Mesh(new THREE.CylinderGeometry(0.009,0.009,0.011,6),chrome);
        lug.rotation.z = Math.PI/2;
        lug.position.set(sd*0.17,0.044*Math.cos(i*1.257),0.044*Math.sin(i*1.257));
        spin.add(lug);
      }
      const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.042, radius * 0.42, 0.085), caliperMat);
      caliper.position.set(sd * 0.116, radius * 0.3, -0.12);
      pivot.add(caliper);
      pivot.add(spin);
      group.add(pivot);
      wheels.push(spin);
      if (z < 0) frontPivots.push(pivot);
    }
  }
  // Per-model distinguishing details
  if (suv) suv.sides();
  if (exotic) {
    for(const side of [-1,1]){
      const scoop=add(new THREE.SphereGeometry(1,18,8),fascia,side*b.W*0.49,b.belt*0.65,-axles[1]-0.66);
      scoop.scale.set(0.024,0.083,0.32);
      scoop.rotation.x=-0.31;
    }
  }
  if (car.fly) {
    // Nitrogen thrusters: dark nozzles under each corner and at the tail, with flames driven by userData.setThrust(0..1)
    const flameMat = new THREE.MeshBasicMaterial({ color: 0x7fd8ff, transparent: true, opacity: 0.85, depthWrite: false });
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false });
    const flames = [];
    const nozzle = (x, y, z, r, flameLen, down) => {
      const n = add(new THREE.CylinderGeometry(r, r * 0.8, 0.12, 14), black, x, y, z);
      if (!down) n.rotation.x = Math.PI / 2;
      for (const [mat, k] of [[flameMat, 1], [coreMat, 0.55]]) {
        const f = new THREE.Mesh(new THREE.ConeGeometry(r * 0.9 * k, flameLen * k, 12, 1, true), mat);
        f.userData.dynamic = true;
        f.userData.len = flameLen * k;
        f.userData.down = down;
        f.userData.base = down ? new THREE.Vector3(x, y - 0.06, z) : new THREE.Vector3(x, y, z + 0.06);
        f.visible = false;
        group.add(f);
        flames.push(f);
      }
    };
    for (const sx of [-1, 1]) {
      for (const z of [-(front - 0.95), (-rear) - 0.9]) nozzle(sx * (b.W / 2 - 0.5), 0.28, z, 0.13, 1.1, true);
      nozzle(sx * 0.4, b.tailH - 0.3, rz + 0.04, 0.1, 1.4, false);
    }
    group.userData.setThrust = (t, time) => {
      for (const f of flames) {
        f.visible = t > 0.02;
        if (!f.visible) continue;
        const flick = 0.85 + 0.15 * Math.sin(time * 70 + f.userData.base.x * 9);
        const len = f.userData.len * t * flick;
        f.scale.set(1, Math.max(0.01, t * flick), 1);
        if (f.userData.down) {
          f.rotation.set(Math.PI, 0, 0);
          f.position.set(f.userData.base.x, f.userData.base.y - len / 2, f.userData.base.z);
        } else {
          f.rotation.set(-Math.PI / 2, 0, 0);
          f.position.set(f.userData.base.x, f.userData.base.y, f.userData.base.z + len / 2);
        }
      }
    };
  }
  group.userData.frontPivots = frontPivots;
  group.userData.tail = tail;
  group.userData.halfLen = b.L / 2;
  group.userData.halfWidth = b.W / 2;
  group.userData.wheels = wheels;
  // Match the static batch layout. GLB export strips these unused UVs.
  group.traverse(({geometry})=>{
    if(geometry&&!geometry.attributes.uv){
      const uv=new Float32Array(geometry.attributes.position.count*2);
      geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));
    }
  });
  mergeVehicle(group);
  group.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  group.userData.wheelRadius = radius;
  group.userData.paint = paint;
  return group;
}
