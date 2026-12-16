// The Sun Court dojo opens toward the plaza (-X). All walls and floor tests
// use the same coordinates, including the walkable break in the front wall.
import * as T from './vendor/three/three.module.min.js';
import { mergeGeometries } from './vendor/three/BufferGeometryUtils.js';
import { canvasTexture, lcg } from './city-gfx.js';

export const court = {
  x:14, z:12, width:12, depth:10, entry:8, gap:4.6, target:16.4,
  contains(x,z) {
    return Math.abs(x-this.x) <= this.width/2 && Math.abs(z-this.z) <= this.depth/2;
  }
};

export function encloseCourt(collision, floor) {
  const {x,z,width,depth,gap,entry} = court;
  const wing = (depth-gap)/2;
  for (const sign of [-1,1]) {
    collision.addBox(x,z+sign*depth/2,width,.36,7,floor-1);
    collision.addBox(entry,z+sign*(gap+wing)/2,.44,wing,7,floor-1);
  }
  collision.addBox(x+width/2,z,.36,depth,7,floor-1);
  collision.addBox(x,z,width,depth,4,floor+4.8);
  collision.addCylinder(court.target,z,.57,2.2,floor);
}

// Painted ink landscape with three receding ridgelines on textured silk.
function scroll() {
  const rand=lcg(75);
  return canvasTexture(768,512,c=>{
    const gradient=c.createLinearGradient(0,0,0,512);
    gradient.addColorStop(0,'#bfa076');
    gradient.addColorStop(.52,'#fff1c4');
    gradient.addColorStop(1,'#e9b96f');
    c.fillStyle=gradient;
    c.fillRect(0,0,768,512);
    c.fillStyle='#bd3522';
    c.beginPath();
    c.arc(384,173,113,0,Math.PI*2);
    c.fill();
    ['#ae825d','#476265','#173a40'].forEach((color,n)=>{
      c.fillStyle=color;
      c.beginPath();
      c.moveTo(0,512);
      for(let i=0;i<=768;i+=3) {
        const y=274+n*81+58*Math.sin(i*.015+n*2)+19*Math.sin(i*.04+n)+rand()*9;
        c.lineTo(i,y);
      }
      c.lineTo(768,512);
      c.fill();
    });
    for(let i=0;i<16;i++) {
      c.fillStyle='#fff0c688';
      c.fillRect(rand()*700,194+rand()*170,rand()*214,1+rand()*4);
    }
    for(let i=0;i<24000;i++) {
      c.fillStyle=rand()<.5?'#55281213':'#fff8c818';
      c.fillRect(rand()*768,rand()*512,1,4);
    }
    c.strokeStyle='#d6a75c'; c.lineWidth=9; c.strokeRect(6,6,756,500);
  },{repeat:false});
}

function matTexture() {
  return canvasTexture(768,768,c=>{
    const rand=lcg(82);
    c.fillStyle='#143a3b'; c.fillRect(0,0,768,768);
    for(let x=0;x<768;x+=192) for(let y=0;y<768;y+=384) {
      c.fillStyle=rand()<.5?'#cfad74':'#d9bd85';
      c.fillRect(x+5,y+2,182,380);
      c.fillStyle='#92683839';
      for(let i=2;i<382;i+=3) c.fillRect(x+5,y+i,182,1);
    }
    for(const r of [260,254,220]) {
      c.beginPath(); c.arc(384,384,r,0,Math.PI*2);
      c.strokeStyle='#853924'; c.lineWidth=r===254?6:3; c.stroke();
    }
    c.translate(384,384);
    c.fillStyle='#973622';
    for(let i=0;i<16;i++) {
      c.rotate(Math.PI/8);
      c.fillRect(-5,227,10,19);
    }
    c.rotate(Math.PI/4);
    c.strokeStyle='#17454b'; c.lineWidth=20; c.strokeRect(-98,-98,196,196);
    c.fillRect(-56,-56,112,112);
    c.resetTransform();
    const shade=c.createRadialGradient(370,374,90,370,374,506);
    shade.addColorStop(0,'#ffffff00');
    shade.addColorStop(1,'#45171080');
    c.fillStyle=shade;
    c.fillRect(0,0,768,768);
  });
}

export function buildDojo(maps, collision, floor, dummy) {
  encloseCourt(collision,floor);
  const room=new T.Group();
  room.name='Sun Court Dojo';
  room.position.y=floor;
  const wood=[], trim=[], glow=[];
  const red=0x913623, ebony=0x371e1b, brass=0xedb355, teal=0x12393c;
  const lamps=[];
  for (const z of [8.45,15.55]) for(const x of [7.4,11,17.5]) lamps.push([x,3.18,z]);

  // Bake warm lamp spill on a subdivided surface. No per-pixel point lights.
  function add(bucket,geo,x,y,z,color,lit=false) {
    geo.translate(x,y,z);
    const {position,normal,uv}=geo.attributes;
    const colors=new T.BufferAttribute(new Float32Array(position.count*3),3);
    const tint=new T.Color(color);
    for(let i=0;i<position.count;i++) {
      const u=position.getX(i), v=position.getY(i), w=position.getZ(i);
      if(bucket===wood) uv.setXY(i,(normal.getX(i)?w:u)/3,(normal.getY(i)?w:v)/3);
      let spill=0;
      if(lit) for(const [lx,ly,lz] of lamps) {
        spill+=1.55/(1+(u-lx)**2+(v-ly)**2+(w-lz)**2);
      }
      const base=lit ? .38+.32*Math.max(0,normal.getY(i))
        : bucket===glow ? 1 : .72+.23*normal.getY(i)-.17*normal.getX(i);
      colors.setXYZ(i,tint.r*(base+spill),tint.g*(base+spill*.58),tint.b*(base+spill*.25));
    }
    geo.setAttribute('color',colors);
    bucket.push(geo);
  }
  function box(x,y,z,w,h,d,color,bucket=trim) {
    const divisions=n=>bucket===wood ? Math.ceil(n) : 1;
    add(bucket,new T.BoxGeometry(w,h,d,divisions(w),divisions(h),divisions(d)),
        x,y,z,color,bucket===wood);
  }
  function picture(texture,x,y,z,width,height) {
    const panel=new T.Mesh(new T.PlaneGeometry(width,height),
      new T.MeshBasicMaterial({map:texture,toneMapped:false}));
    panel.rotation.y=-Math.PI/2;
    panel.position.set(x,y,z);
    room.add(panel);
  }
  box(14,-.34,12,12.6,.68,10.5,0xffd7a8,wood);
  box(14,4.93,12,13.6,.3,11.7,0xc59d79,wood);
  box(14,4.77,12,13.7,.08,11.8,brass);
  box(14,4.69,12,13.8,.1,11.9,teal);
  const roof=new T.CylinderGeometry(.26,1,2.8,4,1,false,Math.PI/4);
  roof.scale(9.85,1,8.55);
  const tile=roof.attributes.uv;
  for(let i=0;i<tile.count;i++) tile.setXY(i,tile.getX(i)*12,tile.getY(i)*2);
  const canopy=new T.Mesh(roof,new T.MeshLambertMaterial({map:maps.roof||null,color:0x689ca3}));
  canopy.position.set(14,6.45,12);
  canopy.castShadow=true;
  room.add(canopy);
  box(14,7.88,12,4,.24,3.35,teal);
  box(14,8.04,12,3.9,.08,3.21,brass);
  box(20,2.4,12,.35,4.8,10,0xe59c68,wood);
  box(8,4.25,12,.5,1.1,10,red);
  box(7.68,4.2,12,.25,1.1,4.8,brass);
  box(7.5,4.2,12,.18,1.02,4.68,teal);
  const sign=canvasTexture(768,160,c=>{
    c.fillStyle='#10383a'; c.fillRect(0,0,768,160);
    c.textAlign='center'; c.fillStyle='#ffdd92'; c.font='bold 84px Georgia, serif';
    c.fillText('Sun Court Dojo',384,108);
  });
  picture(sign,7.39,4.2,12,4.5,.92);
  picture(scroll(),19.76,2.63,12,5.3,3.38);
  for(const y of [.88,4.36]) box(19.68,y,12,.17,.12,5.6,brass);
  for(const x of [9,11.5,14,16.5,19]) box(x,4.48,12,.25,.33,10.35,ebony);
  for(const s of [-1,1]) {
    const z=12+s*5;
    box(8,1.85,12+s*3.65,.4,3.7,2.7,0xc48557,wood);
    box(14,2.35,z,12,4.7,.34,0xffd18d,wood);
    box(14,2.55,z-s*.18,11.6,2.85,.06,0xffdf9c,glow);
    for(let i=0;i<=24;i++) box(8+i*.5,2.55,z-s*.25,.04,2.86,.065,ebony);
    for(let i=0;i<=6;i++) box(14,1.13+i*.47,z-s*.25,12,.05,.075,ebony);
    for(const y of [.22,1.08,4.04]) box(14,y,z-s*.27,12,.13,.16,ebony);
    for(const x of [8,11,14,17,20]) {
      box(x,2.35,z-s*.3,.32,4.7,.32,red);
      for(const y of [.22,4.18]) box(x,y,z-s*.3,.37,.15,.37,brass);
    }
    for(const offset of [2.38,4.73]) {
      box(7.76,2.25,12+s*offset,.52,4.5,.5,red);
      for(const y of [.25,3.54]) {
        box(7.76,y,12+s*offset,.65,.38,.64,teal);
        box(7.76,y+.21,12+s*offset,.68,.065,.67,brass);
      }
    }
    box(19.63,2.38,12+s*2.91,.33,4.72,.3,red);
    // Low benches with a folded cushion beneath each paper screen.
    const seat=12+s*4.12;
    box(14,.45,seat,4.8,.18,.79,ebony);
    for(const x of [12,16]) box(x,.2,seat,.24,.4,.62,red);
    for(const x of [12.6,14,15.4]) box(x,.63,seat,1.08,.18,.7,teal);
    collision.addBox(14,seat,4.8,.82,.75,floor);
  }
  for(const [x,y,z] of lamps) {
    box(x,3.99,z,.04,1.45,.04,ebony);
    add(glow,new T.SphereGeometry(.34,12,8).scale(1,1.45,1),x,y,z,0xffac43);
    for(let i=-3;i<=3;i++) {
      const radius=Math.sqrt(.34**2-(i*.14/1.45)**2)+.006;
      add(trim,new T.CylinderGeometry(radius,radius,.023,12,1,true),x,y+i*.14,z,0xa73918);
    }
    for(const h of [-.46,.46]) box(x,y+h,z,.31,.09,.31,ebony);
  }
  const mat=new T.Mesh(new T.PlaneGeometry(6.6,6.6),
    new T.MeshBasicMaterial({map:matTexture(),toneMapped:false}));
  mat.rotation.x=-Math.PI/2;
  mat.position.set(14,.012,12);
  room.add(mat);
  for(const parts of [wood,trim,glow]) {
    const mesh=new T.Mesh(mergeGeometries(parts),new T.MeshBasicMaterial({
      vertexColors:true,map:parts===wood?maps.wood||null:null,toneMapped:false
    }));
    mesh.castShadow=parts!==glow;
    room.add(mesh);
  }
  // The drill counter is in the HUD, so the target stays clear when circling.
  dummy.getObjectByName('dummyHpBack').visible=false;
  dummy.getObjectByName('dummyHpFill').visible=false;
  const rings=[];
  for (const [radius,depth,color] of [[.28,.286,teal],[.22,.297,brass],[.155,.306,red],[.068,.315,brass]]) {
    add(rings,new T.CircleGeometry(radius,28),0,1.35,depth,color);
  }
  dummy.add(new T.Mesh(mergeGeometries(rings),new T.MeshBasicMaterial({vertexColors:true})));
  dummy.name='dojoDummy';
  dummy.position.set(court.target,floor+.013,court.z);
  dummy.rotation.y=-Math.PI/2;
  dummy.traverse(obj=>{obj.frustumCulled=true;obj.castShadow=false;});
  return room;
}
