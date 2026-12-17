// Sunstone capital. Local photographic surfaces, repeated in world units.
// Painted details are composed once at startup, never in the frame loop.
import * as T from './vendor/three/three.module.min.js';
import { mergeGeometries } from './vendor/three/BufferGeometryUtils.js';
import { canvasTexture, lcg } from './city-gfx.js';

const TAU = Math.PI * 2;

export async function loadSurfaces() {
  const loader = new T.TextureLoader();
  const entries = Object.entries({
    cliff: 'rock_face_03', wood: 'brown_planks_03', wall: 'sandstone_blocks_05', stone: 'medieval_blocks_03',
    roof: 'roof_tiles_14', meadow: 'aerial_grass_rock',
    sky: 'kloofendal_48d_partly_cloudy_puresky'
  });
  const maps = {};
  await Promise.all(entries.map(async ([id, file]) => {
    try {
      const map = await loader.loadAsync(new URL('../assets/realm/world/' + file + '.webp', import.meta.url).href);
      map.colorSpace = T.SRGBColorSpace;
      if (id !== 'sky') map.wrapS = map.wrapT = T.RepeatWrapping;
      map.anisotropy = id === 'stone' ? 4 : 2;
      maps[id] = map;
    } catch {
      console.warn('Realm surface unavailable:', file);
    }
  }));
  maps.facade = facadeTexture(maps.wall?.image);
  return maps;
}

// Four window bays share one atlas. Bake the small details at load time.
function facadeTexture(stone) {
  return canvasTexture(768,768,c=>{
    const rand=lcg(6712);
    for(let i=0;i<4;i++) {
      c.save();
      c.translate(i%2*384,Math.floor(i/2)*384);
      c.fillStyle='#d3b996';
      c.fillRect(0,0,384,384);
      if(stone) c.drawImage(stone,0,0,384,384);
      const shade=c.createLinearGradient(0,0,0,68);
      shade.addColorStop(0,'#36211cd0');
      shade.addColorStop(1,'#36211c00');
      c.fillStyle=shade;
      c.fillRect(0,0,384,68);
      const arch=(r,color)=>{
        c.fillStyle=color;
        c.beginPath();
        c.arc(192,150,r,Math.PI,TAU);
        c.lineTo(192+r,307);
        c.lineTo(192-r,307);
        c.closePath();
        c.fill();
      };
      arch(102,'#644636');
      arch(98,'#efd7ad');
      arch(83,'#73462e');
      arch(78,'#281d1d');
      const glass=c.createLinearGradient(0,90,0,300);
      const tones=i===1?['#412928','#c8733c','#ffbe60']:['#112437','#6f99ad','#142431'];
      tones.forEach((color,j)=>glass.addColorStop(j*.5,color));
      arch(72,glass);
      c.save();
      c.clip();
      c.fillStyle='#ffffff1f';
      for(const x of [72,122]) {
        c.beginPath();
        c.moveTo(x,255); c.lineTo(x+142,80); c.lineTo(x+174,80); c.lineTo(x+32,255); c.fill();
      }
      c.fillStyle='#ecd5a7';
      for(const x of [165,213]) c.fillRect(x,140,6,170);
      for(const y of [141,222]) c.fillRect(118,y,150,6);
      for(let j=1;j<6;j++){
        c.save(); c.translate(192,145); c.rotate(j*Math.PI/6);
        c.fillRect(-80,-2,80,4); c.restore();
      }
      c.restore();
      for(let j=1;j<10;j++) {
        c.save(); c.translate(192,150); c.rotate(j*Math.PI/10);
        c.fillStyle='#956c4d'; c.fillRect(-99,-1,16,2); c.restore();
      }
      c.fillStyle='#ffe5b8';
      c.fillRect(181,41,22,37);
      for(const x of [24,296]) {
        if (i===0 || i===3) {
          c.fillStyle='#281f1e77'; c.fillRect(x-4,148,73,166);
          c.fillStyle=i===0?'#195357':'#66372a'; c.fillRect(x,143,64,161);
          c.fillStyle=i===0?'#397673':'#995338';
          for(let y=152;y<300;y+=11) c.fillRect(x+6,y,52,7);
          c.fillStyle='#272425';
          for(const y of [167,272]) c.fillRect(x, y,64,6);
        }
      }
      c.fillStyle='#482c2377'; c.fillRect(75,305,234,27);
      c.fillStyle='#ffebc3'; c.fillRect(78,299,228,12);
      if(i===2) {
        for(let j=0;j<125;j++){
          c.fillStyle=['#264832','#518242','#87a641','#e45348','#ffe1a3'][Math.floor(rand()*5)];
          c.beginPath(); c.arc(100+184*rand(),264+rand()*28,3+rand()*7,0,TAU); c.fill();
        }
        c.fillStyle='#9c4530'; c.fillRect(97,286,190,17);
        c.fillStyle='#da8754'; c.fillRect(93,282,198,7);
      }
      c.restore();
    }
  },{anisotropy:4});
}

// Merge all relief into the original cornice draw. Keep projections inside
// the existing collision margin, including the workshop-facing wall.
function houseTrim(w,d,h,eave,i) {
  const parts=[];
  const cream=0xffdfac, wood=0x613626, brass=0xe4a748;
  const paint=i%3?0x713429:0x16444c;
  function block(x,y,z,a,b,c,tint) {
    const g=new T.BoxGeometry(a,b,c).translate(x,y,z);
    const color=new T.Color(tint);
    const data=new Float32Array(g.attributes.position.count*3);
    for(let k=0;k<data.length;k+=3) color.toArray(data,k);
    g.setAttribute('color',new T.BufferAttribute(data,3));
    parts.push(g);
  }
  const floors=Math.round(eave/3.45);
  block(0,.22,0,w+.36,.44,d+.36,wood);
  for(let j=1;j<floors;j++) block(0,eave*j/floors,0,w+.16,.13,d+.16,cream);
  for(const sx of [-1,1]) for(const sz of [-1,1]) {
    block(sx*w/2,eave/2,sz*d/2,.34,eave,.34,paint);
  }
  block(0,eave-.38,0,w+.54,.27,d+.54,cream);
  block(0,eave-.14,0,w+1.1,.26,d+1.1,wood);
  block(0,eave,0,w+1.14,.075,d+1.14,brass);
  const ridgeW=i%2?w*.44:w*.18, ridgeD=i%2?d*.13:d*.3;
  block(0,h,0,ridgeW+.32,.24,ridgeD+.32,paint);
  block(0,h+.15,0,ridgeW+.15,.09,ridgeD+.15,brass);
  if (i%3) {
    const x=w*.27,z=-d*.19;
    block(x,(h+eave)/2,z,.76,h-eave+.54,.86,cream);
    block(x,h+.25,z,.96,.23,1.04,wood);
    block(x,h+.4,z,.65,.08,.72,0x332928);
  } else {
    block(0,h+.6,0,.16,1,.16,brass);
    block(0,h+1,0,.4,.38,.4,brass);
  }
  const merged=mergeGeometries(parts);
  parts.forEach(g=>g.dispose());
  // The baked wall shading supplies contact shadows. Narrow ledges alias in
  // the outdoor shadow map, so only the main roof and walls cast shadows.
  const trim=new T.Mesh(merged,new T.MeshLambertMaterial({vertexColors:true}));
  trim.receiveShadow=true;
  return trim;
}

function solid(geometry, material) {
  const mesh = new T.Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

// A single facade draw per building, including upper stories and window recesses.
export function residence(w, d, h, maps, i) {
  const group = new T.Group();
  const eave = h * 0.76;
  const box = new T.BoxGeometry(w, eave, d);
  const {uv, normal} = box.attributes;
  for (let j = 0; j < uv.count; j++) {
    const across = normal.getX(j) ? d : w;
    uv.setXY(j, (uv.getX(j)*Math.round(across/3.2)+i%2)/2, (uv.getY(j)*Math.round(eave/3.45)+Math.floor(i/2)%2)/2);
  }
  const walls = solid(box, new T.MeshLambertMaterial({
    color: [0xffeedf, 0xfac794, 0xfffcf3, 0xe8ad85, 0xffebba][i % 5],
    map: maps.facade
  }));
  walls.position.y = eave / 2;
  group.add(walls);
  const ridge = new T.CylinderGeometry(0.18, 1, h - eave, 4, 1, false, Math.PI / 4);
  ridge.scale((w + 1.1) / Math.SQRT2, 1, (d + 1.1) / Math.SQRT2);
  // Stretch the crown along one axis to create alternating hip roof profiles.
  const pos=ridge.attributes.position;
  for(let j=0;j<pos.count;j++) {
    if(pos.getY(j)>0) {
      pos.setX(j,Math.sign(pos.getX(j))*w*(i%2 ? .22:.09));
      pos.setZ(j,Math.sign(pos.getZ(j))*d*(i%2 ? .065:.15));
    }
  }
  ridge.computeVertexNormals();
  const tile = ridge.attributes.uv;
  for (let j = 0; j < tile.count; j++) tile.setXY(j, tile.getX(j) * 12, tile.getY(j) * 2);
  const roof = solid(ridge, new T.MeshLambertMaterial({
    map: maps.roof || null, color: i % 3 ? 0xff9a73 : 0x79bacc
  }));
  roof.position.y = (h + eave) / 2;
  group.add(roof);
  group.add(houseTrim(w,d,h,eave,i));
  return group;
}

// Split rays, concentric inlay and tiled borders, on a transparent stone seal.
export function compassRose() {
  const map = canvasTexture(1024, 1024, c => {
    c.translate(512,512);
    const teal = '#17535c', brass = '#d6a650', cream = '#ffedbc';
    function circle(r, width, color) {
      c.beginPath();
      c.arc(0, 0, r, 0, TAU);
      c.strokeStyle = color;
      c.lineWidth = width;
      c.stroke();
    }
    circle(476, 50, teal);
    circle(502, 6, brass);
    circle(448, 6, brass);
    circle(414, 7, teal);
    circle(262, 20, teal);
    circle(260, 4, brass);
    for (let i = 0; i < 96; i++) {
      c.fillStyle = i % 4 ? brass : cream;
      c.fillRect(-3, 463, 6, i % 4 ? 13 : 26);
      c.rotate(TAU / 96);
    }
    for (let i = 0; i < 16; i++) {
      const length = i % 2 ? 240 : (i % 4 ? 338 : 408);
      for (const sign of [-1, 1]) {
        c.beginPath();
        c.moveTo(0, 36);
        c.lineTo(sign * 49, 129);
        c.lineTo(0, length);
        c.closePath();
        c.fillStyle = sign < 0 ? teal : brass;
        c.fill();
        c.lineWidth = 4;
        c.strokeStyle = cream;
        c.stroke();
      }
      c.rotate(TAU / 16);
    }
    circle(40, 80, teal);
    circle(71, 8, brass);
    circle(36, 6, cream);
  }, {repeat:false, anisotropy:4});
  const seal = new T.Mesh(new T.PlaneGeometry(8.8, 8.8), new T.MeshLambertMaterial({
    map, transparent:true, opacity:0.82, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-1
  }));
  seal.receiveShadow = true;
  seal.rotation.x = -Math.PI / 2;
  seal.renderOrder = -1;
  return seal;
}

// Merge the gateway's masonry and metalwork into two draws with vertex tint.
export function gateway(maps, collision, baseY) {
  const group = new T.Group();
  const stone = [], metal = [];
  const gold = 0xffc45b, bronze = 0x664529, blue = 0x125362;
  function part(geo, x, y, z, color, bucket = metal, angle = 0) {
    geo.rotateZ(angle);
    geo.translate(x,y,z);
    const {position, uv} = geo.attributes;
    const colors = new T.BufferAttribute(new Float32Array(position.count * 3), 3);
    const tint = new T.Color(color);
    for (let j = 0; j < position.count; j++) {
      colors.setXYZ(j, tint.r, tint.g, tint.b);
      if (bucket === stone) uv.setXY(j, (position.getX(j) + position.getZ(j)) / 3, position.getY(j) / 3);
    }
    geo.setAttribute('color', colors);
    bucket.push(geo.index ? geo.toNonIndexed() : geo);
  }
  const box = (w,h,d) => new T.BoxGeometry(w,h,d);
  for (const sign of [-1,1]) {
    const x = sign * 3;
    collision.addBox(x, 7, 1.2, 1.7, 4.6, baseY);
    part(box(1,3.55,1.5), x,1.775,7,0xffffff,stone);
    for (const y of [0.19, 3.42]) {
      part(box(1.38,0.38,1.86),x,y,7,blue);
      part(box(1.42,0.065,1.9),x,y + 0.17,7,gold);
    }
    for (const side of [-1,1]) {
      const z = 7 + side * 0.77;
      part(box(0.62,2.74,0.06),x,1.83,z,blue);
      for (const dx of [-0.26,0.26]) part(box(0.025,2.68,0.1),x+dx,1.83,z,gold);
      for (const y of [1.19,2.46]) part(box(0.19,0.19,0.1),x,y,z,gold,metal,Math.PI/4);
      part(box(0.38,0.38,0.12),x,1.82,z,gold,metal,Math.PI/4);
      part(box(0.22,0.22,0.16),x,1.82,z,blue,metal,Math.PI/4);
    }
  }
  const arc = new T.Shape();
  arc.absarc(0,0,3.5,0,Math.PI,false);
  arc.absarc(0,0,2.5,Math.PI,0,true);
  arc.closePath();
  part(new T.ExtrudeGeometry(arc,{depth:1.5, bevelEnabled:false,curveSegments:24}),0,3.5,6.25,0xffffff,stone);
  for (const side of [-1,1]) {
    const z = 7 + side * 0.76;
    for (const r of [2.53,3.47]) part(new T.TorusGeometry(r,0.065,6,48,Math.PI),0,3.5,z,gold);
    for (let i=0;i<=18;i++) {
      const a = i * Math.PI / 18;
      part(box(0.88,0.045,0.04),3*Math.cos(a),3.5+3*Math.sin(a),z,bronze,metal,a);
    }
    part(box(0.68,0.68,0.22),0,6.5,z,gold,metal,Math.PI/4);
    part(box(0.5,0.5,0.28),0,6.5,z,blue,metal,Math.PI/4);
  }
  for (let i=0;i<8;i++) {
    const a = (i + 0.5) * TAU / 8;
    const x = Math.cos(a)*10.8, z = Math.sin(a)*10.8;
    collision.addCylinder(x,z,0.55,4.95,baseY);
    part(new T.CylinderGeometry(0.29,0.39,4.2,12),x,2.1,z,0xffffff,stone);
    for (const y of [0.3,4]) {
      part(new T.CylinderGeometry(0.5,0.53,0.55,12),x,y,z,blue);
      part(new T.CylinderGeometry(0.54,0.54,0.1,12),x,y+0.26,z,gold);
    }
    part(new T.OctahedronGeometry(0.43),x,4.63,z,gold);
  }
  for (const parts of [stone, metal]) {
    const geometry = mergeGeometries(parts);
    group.add(solid(geometry, new T.MeshLambertMaterial({
      vertexColors:true, map:parts === stone ? maps.wall || null : null
    })));
  }
  group.position.y = baseY;
  return group;
}

// Paint tapered limbs first so they remain visible between the leaf sprays.
// Shared by every tree, with no per-frame canvas work.
function canopy(c, rand) {
  const sprays=[];
  function limb(x,y,u,v,width) {
    const bend=(rand()-.5)*30;
    for (const sign of [-1,1]) {
      c.fillStyle=sign===1?'#94744d':'#493c30';
      c.beginPath();
      c.moveTo(x,y);
      c.lineTo(x+sign*width,y);
      c.quadraticCurveTo((x+u)/2+bend+sign*width*.65,(y+v)/2,u,v);
      c.quadraticCurveTo((x+u)/2+bend,(y+v)/2,x,y);
      c.fill();
    }
  }
  limb(192,512,192,48,13);
  for(let i=0;i<23;i++) {
    const t=i/23;
    const side=i%2 ? 1 : -1;
    const x=192+side*(80+rand()*73)*Math.sqrt(1-(t*1.7-.66)**2);
    const y=370-t*324+rand()*36;
    limb(192,y+94,x,y,5+rand()*5);
    for(let j=0;j<4;j++) {
      const u=192+(x-192)*(.28+.24*j)+rand()*24-12;
      const v=y-rand()*42+rand()*36;
      limb((u+192)*.5,y+50,u,v,3);
      sprays.push([u,v,24+rand()*22]);
    }
  }
  // Separate the shaded inner layers from the warm, sunlit leaf tips.
  for(const [x,y,r] of sprays) {
    const light=16+(400-y)*.03+rand()*11;
    for(let i=0;i<87;i++) {
      const a=rand()*TAU, d=r*Math.sqrt(rand());
      const dx=Math.cos(a)*d,dy=Math.sin(a)*d*.74;
      const l=light+rand()*12-dy*.65+dx*.18;
      c.fillStyle='hsl('+(151-l*1.45)+',43%,'+Math.max(8,l)+'%)';
      c.beginPath();
      c.ellipse(x+dx,y+dy,3+rand()*4,5+rand()*6,a,0,TAU);
      c.fill();
    }
  }
}

// Three intersecting cutouts per crown. Tiny sunlit leaf clusters are baked
// into the shared texture so even a whole grove only needs one foliage draw.
export function foliage(flowers = false) {
  const random = lcg(flowers ? 837 : 602);
  const map = canvasTexture(384,512,c => {
    if (!flowers) return canopy(c,random);
    for (let j=0;j<180;j++) {
      const h = random();
      const radius = Math.sqrt(1 - (2*h-1)**2) * 153;
      const x = 192 + (random()*2-1)*radius;
      const y = 32 + h*438;
      const brightness = 10 + 18*(1-h) + 6*random() + (x-192)/22;
      for (let k=0;k<82;k++) {
        const a = random()*TAU, r = 32*Math.sqrt(random());
        const dx = r*Math.cos(a), dy = r*Math.sin(a);
        const light = Math.max(6,brightness - dy*0.42 + random()*9);
        c.fillStyle = 'hsl('+(144-light*1.23)+',46%,'+light+'%)';
        c.beginPath();
        c.ellipse(x+dx,y+dy,2+random()*3,5+random()*7,a,0,TAU);
        c.fill();
      }
      if (h < 0.8 && random()<0.78) {
        const color = random() < 0.72 ? '#f65360' : '#fff5d4';
        for (let k=0;k<8;k++) {
          const u=x+random()*42-21, v=y+random()*34-17;
          c.fillStyle=color;
          const size=3+random()*3;
          for(let petal=0;petal<5;petal++) {
            const angle=petal*TAU/5+u;
            c.beginPath();
            c.ellipse(u+size*Math.cos(angle),v+size*Math.sin(angle),size,size*.66,angle,0,TAU);
            c.fill();
          }
          c.fillStyle='#ffcc53';
          c.beginPath();
          c.arc(u,v,size*.58,0,TAU);
          c.fill();
        }
      }
    }
  }, {repeat:false,anisotropy:1});
  const geometry = mergeGeometries([0,1,2].map(n =>
    new T.PlaneGeometry(1,1).rotateY(n*Math.PI/3)));
  const material = new T.MeshBasicMaterial({map,alphaTest:0.42,side:T.DoubleSide,toneMapped:false});
  return {geometry,material};
}

export function flowerBeds(groundY) {
  const {geometry, material} = foliage(true);
  const beds = new T.InstancedMesh(geometry, material, 96);
  const rand = lcg(124);
  const m = new T.Matrix4();
  let i = 0;
  for (const side of [-1,1]) {
    for (let j=0;j<48;j++) {
      const x = side * (j<8 ? 3.7 + j*0.56 : 2.5+rand()*0.7);
      const z = j<8 ? 6.8+rand()*0.45 : 13 + (j-8)*0.54;
      m.makeRotationY(rand()*Math.PI);
      m.scale(new T.Vector3(1.4,0.65+rand()*0.6,1.4));
      m.setPosition(x,groundY(x,z)+0.24,z);
      beds.setMatrixAt(i++,m);
    }
  }
  beds.castShadow = true;
  return beds;
}

// Bake the cut stone and compass inlays once. The entire street shares one mesh.
function avenueStone(paver) {
  if (!paver.image) return paver;
  return canvasTexture(768,768,c=>{
    c.drawImage(paver.image,0,0,768,768);
    for (const side of [0,1]) {
      c.save();
      if (side) { c.translate(768,0); c.scale(-1,1); }
      const shade=c.createLinearGradient(0,0,130,0);
      shade.addColorStop(0,'#24180c9e');
      shade.addColorStop(.5,'#24180c50');
      shade.addColorStop(1,'#24180c00');
      c.fillStyle=shade;
      c.fillRect(0,0,130,768);
      c.fillStyle='#151914';
      c.fillRect(0,0,66,768);
      for (let j=0;j<6;j++) {
        const y=j*128;
        const scale=paver.image.width/768;
        c.drawImage(paver.image,j*98*scale,(100+j*60)*scale,62*scale,124*scale,1,y+2,61,124);
        c.fillStyle='#ffe7aa70';
        c.fillRect(1,y+2,60,3);
        c.fillRect(57,y+2,4,123);
      }
      c.globalAlpha=.86;
      c.fillStyle='#154951';
      c.fillRect(75,0,20,768);
      c.fillStyle='#dca95d';
      for (const x of [73,94]) c.fillRect(x,0,3,768);
      for (const y of [192,576]) {
        c.save();
        c.translate(85,y);
        c.rotate(Math.PI/4);
        for(const [r,color] of [[16,'#e5bb77'],[13,'#153c47'],[6,'#ffdb8a']]){
          c.fillStyle=color;
          c.fillRect(-r,-r,2*r,2*r);
        }
        c.restore();
      }
      c.restore();
    }
  },{anisotropy:4});
}

export function avenue(paver, groundY) {
  // Narrow beveled shoulders catch grazing light outside the walking lane.
  const section = [[0,.018],[.045,.095],[.32,.095],[.37,.06],[.38,0],[.68,0],[1.45,0]];
  const profile = [...section.map(([d,h])=>[d-2.2,h]),[0,0],
    ...section.slice().reverse().map(([d,h])=>[2.2-d,h])];
  const geo = new T.PlaneGeometry(4.4,26,profile.length-1,52);
  geo.rotateX(-Math.PI/2);
  geo.translate(0,0,26);
  const {position,uv} = geo.attributes;
  for (let i=0;i<position.count;i++) {
    const [x,rise]=profile[i%profile.length], z=position.getZ(i);
    position.setXYZ(i,x,groundY(x,z)-.025+rise,z);
    uv.setXY(i,x/4.4+.5,z/4.4);
  }
  geo.computeVertexNormals();
  const path = new T.Mesh(geo,new T.MeshLambertMaterial({map:avenueStone(paver),color:0xfff6e3}));
  path.receiveShadow = true;
  return path;
}
