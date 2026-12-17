import * as T from './vendor/three/three.module.min.js';

// Loose cargo is reset when the world is rebuilt. Reuse the boards as debris.
export function cargo(root,groundY) {
  const wood=new T.MeshLambertMaterial({color:0xb86a32});
  const trim=new T.MeshLambertMaterial({color:0xffbd68});
  const cube=new T.BoxGeometry();
  const crates=[[-1.65,17],[1.7,24],[-1.65,32],[-35,47],[-29,47]].map(([x,z])=>{
    const box=new T.Group();
    box.position.set(x,groundY(x,z),z);
    root.add(box);
    function board(mat,y,w,h,d,angle=0) {
      const mesh=new T.Mesh(cube,mat);
      mesh.position.y=y;
      mesh.scale.set(w,h,d);
      mesh.rotation.z=angle;
      box.add(mesh);
    }
    for(let j=0;j<4;j++) board(wood,.15+j*.26,1,.245,1);
    for(const y of [.08,1.02]) board(trim,y,1.09,.12,1.09);
    board(trim,.55,1.25,.105,1.035,.72);
    return {box,age:null};
  });
  function hit({x,y,z,yaw,reach,travel}) {
    for(const c of crates) {
      const pos=c.box.position;
      const dx=pos.x-x,dz=pos.z-z,d=Math.hypot(dx,dz);
      if(c.age!==null || Math.abs(pos.y-y)>.95) continue;
      const along=dx*Math.sin(yaw)+dz*Math.cos(yaw);
      if(travel!==undefined) {
        // Sweep the full bolt path even when a slow frame spans several metres.
        const u=T.MathUtils.clamp(along,0,travel);
        if(Math.hypot(dx-u*Math.sin(yaw),dz-u*Math.cos(yaw))>.82) continue;
      } else if(d>reach || (d>.6 && along<d*.52)) continue;
      c.age=0;
      return pos;
    }
  }
  function update(dt) {
    for(const c of crates) {
      if(c.age===null || !c.box.visible) continue;
      const t=c.age+=dt;
      c.box.visible=t<.65;
      c.box.children.forEach((part,i)=>{
        part.position.set(Math.cos(i*4)*t*2,Math.max(.05,part.position.y+dt*(3+i*.33-19*t)),Math.sin(i*4)*t*2);
        part.rotation.x+=dt*(i+1);
        part.scale.multiplyScalar(Math.exp(-dt*4));
      });
    }
  }
  return {crates,hit,update};
}
