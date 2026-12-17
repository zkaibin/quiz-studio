import * as T from './vendor/three/three.module.min.js';

export function createSkyCycle({root,scene,sky,sun,hemi,rim,lakeMat}) {
  const points=[];
  for(let i=0;i<640;i++) {
    const angle=i*2.39996, y=(i+.5)/640, r=Math.sqrt(1-y*y);
    points.push(new T.Vector3(Math.cos(angle)*r,y,Math.sin(angle)*r).multiplyScalar(270));
  }
  const stars=new T.Points(new T.BufferGeometry().setFromPoints(points),
    new T.PointsMaterial({size:1.6,sizeAttenuation:false,transparent:true,depthWrite:false,fog:false}));
  stars.renderOrder=11;
  root.add(stars);
  const colors = [
    [0x425685,0x718dff,0x253662,1.15],
    [0xff9366,0xff9959,0xdd9289,2.3],
    [0xffffff,0xfff0d6,0xbad3e6,3.2]
  ];
  const palette=colors.map(([sky,key,fog,power])=>[sky,key,fog].map(x=>new T.Color(x)).concat(power));
  const fill=new T.Color(0x9eb0ff);
  let previous=-1;
  const cycle={
    mode:matchMedia('(prefers-reduced-motion: reduce)').matches?'day':'auto',
    hour:12,
    update(t,focus) {
      const hour=({day:12,dusk:18,night:0})[cycle.mode] ?? (12+t/30)%24;
      cycle.hour=hour;
      const elevation=Math.cos((hour-12)*Math.PI/12);
      const light=T.MathUtils.smoothstep(elevation,-.44,.44);
      const idx=light<.5?0:1;
      const lo=palette[idx], hi=palette[idx+1], f=light*2-idx;
      sky.material.color.lerpColors(lo[0],hi[0],f);
      scene.fog.color.lerpColors(lo[2],hi[2],f);
      scene.background.copy(scene.fog.color);
      sun.color.lerpColors(lo[1],hi[1],f);
      sun.intensity=T.MathUtils.lerp(lo[3],hi[3],f);
      hemi.color.copy(fill).lerp(dayFill,light);
      rim.intensity=.62+.38*(1-light);
      stars.visible=light<.45;
      stars.material.opacity=Math.max(0,1-light/.45);
      if (focus) stars.position.copy(focus);
      const arc=Math.round(hour*4);
      if (arc!==previous) {
        previous=arc;
        const angle=(arc/4-12)*Math.PI/12;
        offset.set(-31*Math.cos(angle)+37*Math.sin(angle),22+26*Math.abs(Math.cos(angle)),-23);
        sun.shadow.needsUpdate=true;
      }
      sun.position.copy(sun.target.position).add(offset);
    }
  };
  const dayFill=hemi.color.clone(), offset=new T.Vector3();
  lakeMat.uniforms.dayTint={value:sky.material.color};
  lakeMat.fragmentShader='uniform vec3 dayTint;\n'+lakeMat.fragmentShader.replace('vec4(lake,1.)','vec4(lake*dayTint,1.)');
  return cycle;
}
