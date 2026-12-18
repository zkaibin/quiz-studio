import * as THREE from './vendor/three/three.module.min.js';
import { coastPath, harbourPath } from './city-coast.js';

const styles={
  singapore:['green',5], tokyo:['red',3], shanghai:['busBlue',7],
  newyork:['metal',6], london:['tile',4], dubai:['amber',8]
};
const rock=new THREE.DodecahedronGeometry(1,1);

export function createCoast(root,kit,city,asphalt){
  const {M,box,mergeStatics}=kit;
  const [color,floors]=styles[city.id]||styles.singapore;
  const accent=M[color];
  const sectors=[];
  function sector(x,z,build){
    sectors.push({x,z,build,node:null});
  }
  function mound(g,x,z,w,h,d,mat){
    const m=new THREE.Mesh(rock,mat);
    m.position.set(x,-3,z);
    m.scale.set(w,h,d);
    g.add(m);
  }
  function deck(g,a,b,i,spur){
    const dx=b.x-a.x,dz=b.z-a.z,dy=b.y-a.y;
    const x=(a.x+b.x)/2,z=(a.z+b.z)/2,y=(a.y+b.y)/2;
    const length=Math.hypot(dx,dy,dz);
    const f=new THREE.Group();
    f.position.set(x,y,z);
    f.rotation.set(-Math.atan2(dy,Math.hypot(dx,dz)),Math.atan2(dx,dz),0,'YXZ');
    g.add(f);
    if(spur&&a.z<=-385) return;
    // Adjacent sections share the same cross-section, including on bends.
    const path=spur?harbourPath:coastPath;
    const geometry=new THREE.BoxGeometry(1,1,1);
    const pos=geometry.attributes.position;
    for(let k=0;k<pos.count;k++){
      const index=pos.getZ(k)>0?i+1:i;
      const p=path[index],prev=path[index-1]||p,next=path[index+1]||p;
      const yaw=Math.atan2(next.x-prev.x,next.z-prev.z);
      const side=pos.getX(k)*30;
      pos.setXYZ(k,p.x+side*Math.cos(yaw),p.y+pos.getY(k)-0.49,
        (spur?Math.max(-385,p.z):p.z)-side*Math.sin(yaw));
    }
    geometry.computeVertexNormals();
    g.add(new THREE.Mesh(geometry,asphalt));
    const junction=spur?z< -245:x>1740&&x<1900;
    if(!junction) box(f,M.amber,0,0.031,0,0.19,0.025,length);
    for(const side of [-1,1]){
      if(!junction) box(f,M.white,side*7,0.033,0,0.2,0.025,5);
      if(junction&&(spur||side<0)) continue;
      box(f,M.white,side*13,0.03,0,0.22,0.02,length);
      box(f,M.concrete,side*14.6,0.32,0,0.8,0.66,length+0.45);
      box(f,M.metal,side*14.6,0.95,0,0.24,0.22,length+0.45);
      box(f,M.lampOn,side*14.2,0.52,0,0.13,0.14,0.66);
      if(x>=2180&&x<2490){
        box(f,M.concrete,side*15.3,6,0,1.5,12,length+0.01);
        box(f,accent,side*14.5,2,0,0.12,0.6,length);
        box(f,M.lampOn,side*10,11.1,0,0.45,0.2,8);
      }else if(i%5===0){
        box(f,M.pole,side*14.5,5,0,0.24,10,0.24);
        box(f,M.pole,side*13,10,0,3.2,0.22,0.32);
        box(f,M.lampOn,side*12,9.82,0,1.3,0.18,0.46);
      }
    }
    if(x>=2180&&x<2490) box(f,M.dark,0,12,0,32,1.6,length+0.02);
    if(i%4===0&&y>1) box(g,M.concrete,x,y/2-1,z,4,y+2,4);
  }
  for(const path of [coastPath,harbourPath]){
    for(let start=0;start<path.length-1;start+=20){
      const p=path[Math.min(start+10,path.length-1)];
      sector(p.x,p.z,g=>{
        for(let i=start;i<Math.min(path.length-1,start+20);i++)
          deck(g,path[i],path[i+1],i,path===harbourPath);
      });
    }
  }
  for(const x of [1190,1390]) sector(x,-400,g=>{
    for(const side of [-1,1]){
      const z=-400+side*15.8;
      box(g,accent,x,32,z,5,68,2.6);
      box(g,M.lampOn,x,66,z,2,0.5,2);
      for(let j=1;j<=7;j++) for(const dir of [-1,1]){
        const run=j*13*dir, rise=46-j*2;
        const cable=new THREE.Group();
        cable.position.set(x+run/2,16+rise/2,z-side*0.7);
        cable.rotation.z=Math.atan2(run,rise);
        g.add(cable);
        box(cable,M.white,0,0,0,0.28,Math.hypot(run,rise),0.28);
      }
    }
    for(const y of [39,61]) box(g,accent,x,y,-400,4,3,31);
  });
  sector(2335,-400,g=>{
    for(let i=0;i<8;i++){
      const x=2200+i*39;
      for(const side of [-1,1]) mound(g,x,-400+side*80,67,45+32*Math.sin(i*0.45),64,M.leafDark);
    }
    // Keep the tunnel bore clear, with the ridge spanning above it.
    box(g,M.leafDark,2335,17,-400,310,8,78);
    for(let i=0;i<5;i++){
      mound(g,2220+i*55,-400,65,20+i*6,55,M.leaf);
      g.children.at(-1).position.y=36+i*6;
    }
    for(const x of [2180,2490]) box(g,accent,x,12,-400,2,1.8,33);
  });
  sector(2940,-475,g=>{
    for(let i=0;i<13;i++){
      mound(g,2530+70*i,-655,114,65+48*Math.cos(i*1.3),135,M.leafDark);
      mound(g,2530+70*i,-305,110,24+18*Math.sin(i),73,M.leaf);
    }
  });
  sector(1820,-320,g=>{
    box(g,M.concrete,1820,-0.52,-318,166,1,164);
    box(g,M.planter,1820,-1.1,-456,380,2,80);
    for(let i=0;i<16;i++){
      const x=1650+i*22;
      box(g,M.trunk,x,4,-430,0.65,8,0.65);
      mound(g,x,-430,5,4,5,M.leaf);
      g.children.at(-1).position.y=9;
    }
    for(let i=0;i<5;i++){
      const x=1930+i*34,h=4*(floors+i%3);
      box(g,M.concrete,x,-1,-343,35,2,108);
      box(g,M.glassDark,x,h/2,-345,25,h,32);
      for(let y=4;y<=h;y+=4) box(g,y===h?accent:M.white,x,y,-345,27,0.65,34);
    }
    for(let i=0;i<4;i++){
      const z=-336+20*i;
      box(g,M.metal,1746,3,z,16,6,1);
      box(g,accent,1746,6,z+10,16,1,20);
      box(g,M.dark,1738,3,z+10,1,6,20);
    }
    box(g,M.metal,1746,3,-256,16,6,1);
    for(let i=0;i<=9;i++) box(g,M.white,1782,0,-252-i*5,11,0.05,0.22);
    box(g,M.red,1860,7,-305,38,1,30);
    box(g,M.white,1860,6.4,-305,37,0.35,29);
    for(const x of [1850,1870]){
      box(g,M.pole,x,3,-305,1,7,1);
      for(const z of [-308,-302]){
        box(g,M.red,x,1.2,z,1.6,2.4,1.8);
        box(g,M.lampOn,x,1.6,z,1.68,0.65,1.2);
      }
    }
    box(g,M.concrete,1660,-1,-290,150,2,110);
    for(let i=0;i<18;i++) box(g,[M.red,M.busBlue,accent][i%3],1600+20*(i%6),3,-330+25*Math.floor(i/6),17,6,8);
    for(const x of [1610,1690]){
      box(g,M.amber,x,18,-260,3,36,3);
      box(g,M.amber,x,35,-240,4,3,68);
      box(g,M.pole,x,27,-210,0.4,16,0.4);
    }
  });
  return (x,z,alt)=>{
    for(const s of sectors){
      const near=Math.hypot(s.x-x,s.z-z)<850+Math.min(alt,650);
      if(near&&!s.node){
        s.node=new THREE.Group();
        s.build(s.node);
        mergeStatics(s.node);
        root.add(s.node);
      }
      if(s.node&&!near){
        root.remove(s.node);
        s.node.traverse(o=>{if(o.userData.merged) o.geometry.dispose();});
        s.node=null;
      }
    }
  };
}
