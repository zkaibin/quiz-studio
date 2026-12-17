import * as T from './vendor/three/three.module.min.js';
import {mergeGeometries} from './vendor/three/BufferGeometryUtils.js';
import {canvasTexture,lcg} from './city-gfx.js';

const themes = {
  quay:['#134471','#47bcd4','#ffdfa1','#46878e','#22707e','#103755'],
  city: ['#504886','#ff9572','#ffe4a1','#ac7860','#672f37','#231e42'],
  forest: ['#102e48','#44897f','#ffe9ad','#649389','#25595c','#102f3e'],
  mountain: ['#18376b','#80a1da','#ffd8be','#8398bf','#444f82','#272e54']
};
const tau=Math.PI*2;

// Painted distant ranges. The near silhouettes and fighting surface are 3D.
function panorama(biome) {
  const rand=lcg(912);
  const [top,sky,light,far,mid,near]=themes[biome];
  return canvasTexture(2048,1024,c=>{
    const g=c.createLinearGradient(0,140,0,700);
    for (const [at,color] of [[0,top],[.45,sky],[.66,light],[1,mid]]) g.addColorStop(at,color);
    c.fillStyle=g; c.fillRect(0,0,2048,1024);
    const glow=c.createRadialGradient(1036,486,36,1036,486,235);
    glow.addColorStop(0,'#fffac6ca'); glow.addColorStop(1,'#ffcf8a00');
    c.fillStyle=glow; c.fillRect(0,0,2048,1024);
    c.fillStyle='#fffad5'; c.beginPath(); c.arc(1036,486,38,0,tau); c.fill();
    for(let i=0;i<150;i++) {
      c.fillStyle='rgba(255,244,209,'+rand()*.28+')';
      c.beginPath(); c.ellipse(rand()*2048,300+rand()*280,35+rand()*142,1+rand()*4,0,0,tau); c.fill();
    }
    if(biome==='quay') {
      c.fillStyle='#208894';
      c.fillRect(0,526,2048,498);
      for(let i=0;i<1400;i++) {
        const x=rand()*2048;
        c.fillStyle=Math.abs(x-1036)<rand()*110?'#ffdb8e88':'#8fead766';
        c.fillRect(x,526+rand()*230,3+rand()*48,1+rand()*2);
      }
      return;
    }
    for(const [layer,color] of [far,mid,near].entries()) {
      const base=561+layer*48;
      c.fillStyle=color;
      c.fillRect(0,base,2048,1024-base);
      for(let x=-140;x<2200;) {
        const y=base-18-rand()*97*Math.min(1,Math.abs(x-1036)/145);
        const w=52+rand()*112;
        c.fillStyle=color;
        if (biome==='city' && layer>0) {
          const size=w*.36;
          c.fillRect(x-size/2,y,size,base-y+2);
          c.beginPath(); c.moveTo(x-size*.7,y); c.lineTo(x,y-size*.44);
          c.lineTo(x+size*.7,y); c.fill();
          for(let row=y+5;row<base;row+=12) for(let u=x-size*.4;u<x+size*.4;u+=9) {
            c.fillStyle=rand()<.28?'#ffcb7699':'#2318354d';
            c.fillRect(u,row,4,7);
          }
          x+=size+rand()*10;
        } else if(biome==='forest') {
          c.fillRect(x-5,y,10,base-y+4);
          for(let j=0;j<8;j++){
            c.beginPath(); c.arc(x+rand()*58-29,y+rand()*41,13+rand()*23,0,tau); c.fill();
          }
          x+=15+rand()*39;
        } else {
          c.beginPath(); c.moveTo(x-w,base); c.lineTo(x,y); c.lineTo(x+w,base); c.fill();
          c.fillStyle='#101b3d44';
          c.beginPath(); c.moveTo(x,y); c.lineTo(x+w,base); c.lineTo(x-w*.13,base); c.fill();
          if (biome==='mountain') {
            c.fillStyle='#f2f5ffcf';
            c.beginPath(); c.moveTo(x-w*.32,y+(base-y)*.32); c.lineTo(x,y);
            c.lineTo(x+w*.41,y+(base-y)*.41); c.lineTo(x+w*.05,y+(base-y)*.2);
            c.lineTo(x-w*.06,y+(base-y)*.34); c.lineTo(x-w*.1,y+(base-y)*.19); c.fill();
          }
          x+=w*.74;
        }
      }
    }
  },{repeat:false,anisotropy:1});
}

function courtyard(biome) {
  const rand=lcg(438);
  const wood=biome==='forest' || biome==='quay';
  return canvasTexture(1024,1024,c=>{
    const dy=wood?23:74;
    c.fillStyle='#403740'; c.fillRect(0,0,1024,1024);
    for(let y=0;y<1024;y+=dy) {
      const width=wood?259:110;
      for(let x=-rand()*width;x<1024;x+=width){
        c.fillStyle=wood?'#957059':biome==='city'?'#c79579':'#8294ae';
        c.fillRect(x,y,width-1,dy-1);
        c.fillStyle='rgba(29,26,44,'+rand()*.19+')';
        c.fillRect(x,y,width-1,dy-1);
        c.fillStyle='#fff7dc77'; c.fillRect(x,y,width,1);
      }
    }
    for(let i=0;i<27000;i++){
      c.fillStyle=i%2?'#2717261a':'#fff7e421';
      c.fillRect(rand()*1024,rand()*1024,wood?rand()*41:2,1);
    }
    c.translate(512,512);
    const gold=biome==='mountain'?'#d6eeff':'#ffcf73';
    const dark=biome==='city'?'#843a2f':biome==='forest'?'#204e47':'#364475';
    function ring(radius,width,color) {
      c.strokeStyle=color; c.lineWidth=width;
      c.beginPath(); c.arc(0,0,radius,0,tau); c.stroke();
    }
    ring(478,52,dark); ring(482,3,gold); ring(454,5,gold);
    ring(181,8,dark); ring(189,3,gold); ring(113,3,gold);
    for(let j=0;j<12;j++) {
      c.rotate(tau/12);
      c.fillStyle=dark;
      c.beginPath(); c.moveTo(-18,63); c.lineTo(0,j%2?120:157);
      c.lineTo(18,63); c.lineTo(0,86); c.fill();
      c.fillStyle=gold; c.fillRect(-15,463,30,7);
    }
    ring(55,12,dark); ring(47,4,gold);
  },{repeat:false,anisotropy:4});
}

function scenery(biome) {
  const parts=[], rand=lcg(717);
  const wood=0x5f2b32, dark=0x20334a, gold=0xffbd56;
  function add(shape,x,y,z,color) {
    const geo=shape.index?shape.toNonIndexed():shape;
    geo.translate(x,y,z);
    const data=new Float32Array(geo.attributes.position.count*3);
    const tint=new T.Color(color);
    // Fixed key light across the background. Keep lanterns bright against the mist.
    const n=geo.attributes.normal, pos=geo.attributes.position;
    for(let i=0;i<n.count;i++){
      const facing=.36*n.getX(i)+.52*n.getY(i)+.14*n.getZ(i);
      const shade=color===0xffbc55 ? 1.3 : Math.max(.27,.65+facing+.036*pos.getY(i));
      data[3*i]=tint.r*shade;
      data[3*i+1]=tint.g*shade;
      data[3*i+2]=tint.b*(.2+.8*shade);
    }
    geo.setAttribute('color',new T.BufferAttribute(data,3));
    parts.push(geo);
  }
  const box=(x,y,z,w,h,d,color)=>add(new T.BoxGeometry(w,h,d),x,y,z,color);
  const lantern=(x,y,z)=>{
    add(new T.CylinderGeometry(.22,.22,.52,8),x,y,z,0xffbc55);
    for(const side of [-1,1]) box(x,y+side*.28,z,.42,.08,.42,wood);
  };
  for(let i=-10;i<=10;i++) {
    const x=i*2;
    box(x,-.65,-10,.27,2.8,.32,dark);
    box(x,.72,-10,.42,.11,.44,gold);
    if(i%2===0) lantern(x,1.08,-10);
  }
  box(0,.42,-10,40,.14,.18,wood);
  box(0,-.15,-10,40,.12,.18,wood);
  for(const side of [-1,1]) {
    for(let i=0;i<5;i++) {
      const x=side*(4.8+i*4), z=-13-rand()*6;
      if(biome==='quay') {
        const h=3+rand()*3;
        box(x,h/2-1,z,.1,h,.1,wood);
        add(new T.ConeGeometry(1.3,h*.86,4).scale(1,1,.18),x+.18,h/2-.85,z,i%2?0xffcb83:0xfff1d5);
        box(x,-.8,z,3.1,.7,1.1,wood);
      } else if(biome==='city') {
        const h=3+rand()*4;
        box(x,h/2-3,z,3.9,h,3,0x975652);
        add(new T.ConeGeometry(3.4,1.8,4).rotateY(Math.PI/4),x,h-2.1,z,dark);
        for(let j=-1;j<=1;j++) box(x+j,h-4,z+1.51,.46,.89,.09,j?gold:wood);
      } else if(biome==='forest') {
        const h=5+rand()*4;
        add(new T.CylinderGeometry(.34,.82,h+4,8),x,h/2-2,z,0x362e39);
        for(let j=0;j<6;j++) {
          const dx=rand()*6-3;
          add(new T.DodecahedronGeometry(2.7).scale(1,.64,1),x+dx,h-1.9+rand()*2,z+rand(),j%2?0x377464:0x16454b);
        }
        box(x,2.6,z+1,.05,3.5,.05,wood);
        lantern(x,1,z+1);
      } else {
        const h=2+rand()*5;
        add(new T.ConeGeometry(4,h+6,6),x,h/2-3,z,0x465889);
        add(new T.ConeGeometry(1.45,(h+6)*.35,6),x,h-(h+6)*.175,z,0xeffaff);
      }
    }
    if (biome!=='forest' && biome!=='quay') {
      const x=side*3.65;
      box(x,1.9,-11,.5,6.6,.5,wood);
      for(const y of [.4,3.4,4.7]) box(x,y,-11,.65,.2,.65,gold);
      box(x+side*.8,3.04,-11,.75,2.4,.08,biome==='city'?0x9e3030:0x304b81);
      box(x+side*.8,2.05,-11,.77,.1,.1,gold);
      lantern(x-side*.69,3.66,-11);
    }
  }
  if(biome!=='forest' && biome!=='quay'){
    box(0,4.21,-11,10,.29,.52,wood);
    box(0,4.97,-11,11,.46,.95,dark);
    box(0,4.72,-11,11,.09,1,gold);
    if(biome==='mountain') box(0,5.25,-11,11,.17,1.05,0xffffff);
  }
  const geo=mergeGeometries(parts);
  parts.forEach(part=>part.dispose());
  return new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}));
}

export function createBattleStage(scene, biome='city') {
  if (!themes[biome]) biome='city';
  const root=new T.Group();
  scene.add(root);
  scene.background=new T.Color(themes[biome][1]);
  scene.fog=new T.Fog(themes[biome][2],14,68);
  const sky=panorama(biome), stone=courtyard(biome);
  const horizon=new T.Mesh(new T.PlaneGeometry(112,56),
    new T.MeshBasicMaterial({map:sky,fog:false,toneMapped:false}));
  horizon.position.set(0,2,-27);
  root.add(horizon,scenery(biome));
  root.add(new T.HemisphereLight(0xfffaff,0x9489ac,1.5));
  const sun=new T.DirectionalLight(biome==='mountain'?0xd0eaff:0xffdfb0,1.75);
  sun.position.set(6,15,8);
  sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-11,right:11,top:9,bottom:-9,near:1,far:40});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias=.018;
  root.add(sun);
  const floor=new T.Mesh(new T.CircleGeometry(10,64),new T.MeshLambertMaterial({map:stone}));
  floor.rotation.x=-Math.PI/2;
  floor.receiveShadow=true;
  root.add(floor);
  const base=new T.Mesh(new T.CylinderGeometry(10,10.35,2,64,1,true),
    new T.MeshLambertMaterial({color:0x463946}));
  base.position.y=-1;
  root.add(base);
  // Keep haze behind the playable lane as the portrait camera pulls back.
  const motes=new Float32Array(96*3), rand=lcg(47);
  const drift=new T.BufferGeometry();
  const dust=new T.Points(drift,new T.PointsMaterial({
    color:biome==='mountain'?0xffffff:biome==='forest'?0xffef8b:0xffc776,
    size:biome==='forest' ? .085 : .055,transparent:true,opacity:.8,depthWrite:false
  }));
  drift.setAttribute('position',new T.BufferAttribute(motes,3));
  for(let i=0;i<motes.length;i+=3){
    motes[i]=rand()*30-15;
    motes[i+1]=rand()*9;
    motes[i+2]=-3-rand()*7;
  }
  root.add(dust);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  function update(dt,distance) {
    scene.fog.near=distance+4;
    scene.fog.far=distance+48;
    if(reduced) return;
    dust.position.x=Math.sin(performance.now()*.0004)*.65;
    const speed=biome==='mountain' ? -1.15 : .42;
    for(let i=1;i<motes.length;i+=3) motes[i]=(motes[i]+dt*speed+9)%9;
    drift.attributes.position.needsUpdate=true;
  }
  return {root,update,bounds:{radius:9,floorY:0},dispose(){
    scene.remove(root);
    root.traverse(o=>{o.geometry?.dispose(); o.material?.dispose();});
    sun.shadow.dispose();
    sky.dispose(); stone.dispose();
  }};
}
