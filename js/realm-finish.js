import * as T from './vendor/three/three.module.min.js';

// The result is already settled. Only advance presentation during this shot.
export async function knockout({winner,loser,scene,camera,renderer,stage,fx}) {
  const start=camera.position.clone();
  const target=camera.getWorldDirection(new T.Vector3()).multiplyScalar(start.z).add(start);
  const focus=new T.Vector3(winner.x,1.05,0);
  const end=new T.Vector3(winner.x+.45*winner.facing,1.35,Math.max(4.5,2.15/camera.aspect));
  const aim=new T.Vector3();
  const halo=new T.Mesh(new T.RingGeometry(.91,1,56),new T.MeshBasicMaterial({
    color:0xffdf87,transparent:true,depthWrite:false,side:T.DoubleSide
  }));
  halo.name='Knockout';
  halo.position.set(loser.x,loser.y+1,.45);
  scene.add(halo);
  const events=new AbortController();
  const options={signal:events.signal};
  let skip=false;
  window.addEventListener('pointerdown',()=>skip=true,options);
  window.addEventListener('keydown',e=>{if(!e.repeat) skip=true;},options);
  let last=performance.now();
  const startTime=last;
  const turn=winner.model.root.rotation.y;
  try {
    while(!skip) {
      const now=await new Promise(resolve=>requestAnimationFrame(resolve));
      const t=(now-startTime)/1000, dt=(now-last)/1000;
      if(t>=1.85 || skip) break;
      last=now;
      const cut=T.MathUtils.smoothstep(t,.23,1.25);
      halo.scale.setScalar(.25+4*t);
      halo.material.opacity=Math.max(0,1-t*2);
      const slow=dt*(.18+.82*T.MathUtils.smoothstep(t,.18,.65));
      fx.update(slow);
      loser.model.animate(slow,{forcePose:true});
      loser.model.root.position.x=loser.x+winner.facing*1.8*T.MathUtils.smoothstep(t,0,.82);
      loser.model.root.position.y=Math.max(0,loser.y+2*t-6*t*t);
      winner.model.root.position.y=Math.max(0,winner.y-5*t*t);
      winner.model.root.rotation.y=turn*(1-cut);
      winner.model.animate(slow,{forcePose:true});
      camera.position.lerpVectors(start,end,cut);
      camera.lookAt(aim.lerpVectors(target,focus,cut));
      stage.update(dt,camera.position.z);
      renderer.render(scene,camera);
    }
  } finally {
    events.abort();
    scene.remove(halo);
    halo.geometry.dispose();
    halo.material.dispose();
  }
}
