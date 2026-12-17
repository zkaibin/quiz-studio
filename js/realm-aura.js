import * as T from './vendor/three/three.module.min.js';

// A single ring of tapered light ribbons, independent of the skinned costume.
export function createAura(scene,solar) {
  const points=[];
  for(let i=0;i<28;i++) {
    const a=i*Math.PI/14;
    const vertex=(angle,r,y)=>points.push(r*Math.cos(angle),y,r*Math.sin(angle));
    vertex(a-.085,.59,.05);
    vertex(a+.085,.59,.05);
    vertex(a+.24,.73,1.1+.95*Math.sin(i*1.31)**2);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
  const color=solar?0xffbb20:0x38ddff;
  const fire=new T.Mesh(geometry,new T.MeshBasicMaterial({
    color,side:T.DoubleSide,transparent:true,opacity:.32,depthWrite:false
  }));
  const crest=new T.Mesh(new T.TorusGeometry(.72,.028,6,48),
    new T.MeshBasicMaterial({color,transparent:true,depthWrite:false}));
  crest.rotation.x=Math.PI/2;
  fire.name='Dawn aura';
  scene.add(fire,crest);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  return {
    update(c) {
      fire.visible=crest.visible=c.sunTime>0;
      if(!fire.visible) return;
      const elapsed=(solar?6:4)-c.sunTime;
      const phase=reduced.matches?0:elapsed;
      fire.position.copy(c.model.root.position);
      fire.rotation.y=phase*2;
      fire.scale.y=1+.08*Math.sin(phase*9);
      crest.position.copy(fire.position);
      crest.position.y+=.09;
      const wave=phase%1;
      crest.scale.setScalar(1+wave*.8);
      crest.material.opacity=.85*(1-wave);
    },
    dispose() {
      for(const m of [fire,crest]) {
        scene.remove(m);
        m.geometry.dispose();
        m.material.dispose();
      }
    }
  };
}
