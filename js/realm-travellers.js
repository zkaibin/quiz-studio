import {loadModel} from './realm-cast.js?shade66';

// Walk the open avenues, stopping to look at the player or rest at each end.
const routes=[
  ['Sora','ember',-1.7,10,-1.7,23,'Jun tests new targets at Sun Court. Look for the red awning across the plaza.'],
  ['Tao','grove',1.7,29,1.7,14,'I follow the gold arrow to Pia. Press V to face it when the avenue bends.'],
  ['Nori','nova',-38,48,-26,48,'The keeper walks under the lanterns at the end of the pier. Bring her a target from Jun.']
];
export function createTravellers(root,groundY) {
  const walkers=routes.map(([name,castId,x,z,endX,endZ,line])=>{
    const length=Math.hypot(endX-x,endZ-z);
    return {name,castId,line,x,z,length,dx:(endX-x)/length,dz:(endZ-z)/length,step:0};
  });
  let last;
  const crowd={walkers,near:null,update(t,p){
    const dt=Math.max(0,Math.min(.1,t-(last??t)));
    last=t;
    crowd.near=null;
    if(!p) return;
    for(const w of walkers) {
      const half=w.length+2;
      const forward=w.step<half;
      const d=Math.min(w.length,w.step%half);
      const at=forward?d:w.length-d;
      const x=w.x+w.dx*at,z=w.z+w.dz*at;
      const dist=Math.hypot(x-p.x,z-p.z);
      if (!w.loading && dist<38) {
        w.loading=true;
        loadModel({castId:w.castId,visual:{}}).then(hero=>{
          w.hero=hero;
          hero.root.visible=false;
          hero.root.traverse(o=>o.castShadow=false);
          root.add(hero.root);
        }).catch(err=>console.warn('Traveller unavailable',err));
      }
      const y=groundY(x,z);
      const near=dist<2.65 && Math.abs(p.y-y)<2;
      if (!near) w.step=(w.step+dt*1.35)%(half*2);
      if (!w.hero) continue;
      const model=w.hero.root;
      model.visible=dist<38;
      if (!model.visible) continue;
      if (near) crowd.near=w;
      model.position.set(x,y,z);
      model.rotation.y=near ? Math.atan2(p.x-x,p.z-z) : Math.atan2(w.dx,w.dz)+(forward?0:Math.PI);
      w.hero.animate(dt,{moving:!near && d<w.length,moveSpeed:.7});
    }
  }};
  return crowd;
}
