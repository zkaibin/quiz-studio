import * as T from './vendor/three/three.module.min.js';

// One small dynamic mesh for nearby wildlife. Coordinates are world space.
export function wildlife(root,groundY,lake) {
  const geometry=new T.BufferGeometry();
  const positions=new T.BufferAttribute(new Float32Array(9*128),3);
  const colors=new T.BufferAttribute(new Float32Array(9*128),3);
  geometry.setAttribute('position',positions);
  geometry.setAttribute('color',colors);
  const animals=new T.Mesh(geometry,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));
  animals.name='Wildlife';
  animals.frustumCulled=false;
  root.add(animals);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const [dark,gold,blue,white,orange]=[0x243044,0xffbc33,0x59dcff,0xfff5ce,0xff7436].map(c=>new T.Color(c));
  let n=0;
  function triangle(c,a,b,d) {
    for(const p of [a,b,d]) {
      positions.setXYZ(n,...p);
      colors.setXYZ(n++,c.r,c.g,c.b);
    }
  }
  return (time,p,hour)=>{
    const t=reduced.matches?1:time;
    n=0;
    if(p && Math.hypot(p.x,p.z-21)<65 && hour>5 && hour<20) {
      for(let i=0;i<7;i++) {
        const a=t*.23+i*.14, x=17*Math.cos(a)+i, z=20+14*Math.sin(a);
        const y=15+i*.45+Math.sin(a*3), flap=.38*Math.sin(t*5+i);
        for(const s of [-1,1]) {
          const dx=s*Math.cos(a), dz=s*Math.sin(a);
          const tip=[x+dx,y+flap,z+dz], elbow=[x+dx*.47,y+.22,z+dz*.47];
          const tail=[x+.4*Math.sin(a),y,z-.4*Math.cos(a)];
          triangle(dark,[x,y,z],elbow,tail);
          triangle(dark,tail,elbow,tip);
        }
      }
      if(Math.abs(p.x)<20) for(let i=0;i<14;i++) {
        const a=t+i*3.7, x=(i%2?1:-1)*(2.9+.58*Math.sin(a)), z=13+i*1.5+Math.cos(a);
        const y=groundY(x,z)+1+.26*Math.sin(a*2);
        const flap=Math.sin(17*t+i);
        for(const s of [-1,1]) {
          const w=s*(.115-.05*flap*flap);
          const top=[x+w,y+.11*flap,z-.09], bottom=[x+w*.78,y+.08*flap,z+.08];
          triangle(i%3?gold:blue,[x,y,z],top,bottom);
          triangle(dark,top,bottom,[x+w*1.22,y+.12*flap,z-.04]);
        }
      }
    }
    if(p && Math.hypot(p.x-lake.x,p.z-lake.z)<40) for(let i=0;i<5;i++) {
      const u=(t+i*1.6)%8;
      if(u>1) continue;
      const x=lake.x-7+i*3+2*u, y=lake.surface-.24+4*u*(1-u), z=lake.z-i*.8;
      const a=Math.atan2(4-8*u,2);
      const point=(l,h)=>[x+l*Math.cos(a)-h*Math.sin(a),y+l*Math.sin(a)+h*Math.cos(a),z];
      triangle(orange,point(.34,0),point(0,.15),point(-.24,0));
      triangle(white,point(.34,0),point(0,-.1),point(-.24,0));
      triangle(orange,point(-.19,0),point(-.38,.12),point(-.38,-.12));
    }
    animals.visible=n>0;
    geometry.setDrawRange(0,n);
    positions.needsUpdate=colors.needsUpdate=true;
  };
}
