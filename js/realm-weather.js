import * as T from './vendor/three/three.module.min.js';

// One local volume, with fixed world coordinates as the player moves through it.
export function createWeather(root,scene,sky,sun,sheltered,biome) {
  const count=500;
  const positions=new T.BufferAttribute(new Float32Array(count*6),3);
  positions.setUsage(T.DynamicDrawUsage);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',positions);
  const rain=new T.LineSegments(geometry,new T.LineBasicMaterial({color:0xc5e6ff,transparent:true,depthWrite:false}));
  const snow=new T.Points(geometry,new T.PointsMaterial({size:.105,transparent:true,depthWrite:false}));
  root.add(rain,snow);
  rain.frustumCulled=snow.frustumCulled=false;
  const gray=new T.Color(0x8298ad);
  const wrap=(n,size)=>n-size*Math.floor(n/size);
  const weather={
    mode:matchMedia('(prefers-reduced-motion: reduce)').matches?'clear':'auto',
    update(t,p) {
      weather.amount=0;
      snow.visible=rain.visible=false;
      scene.fog.density=.012;
      if (!p || weather.mode==='clear' || sheltered(p)) return;
      const auto=weather.mode==='auto';
      const amount=auto ? T.MathUtils.smoothstep(Math.sin(t*Math.PI/90-1.6)+.32*Math.sin(t*.074)+.15*Math.sin(t*.18),.08,.94) : 1;
      weather.amount=amount;
      if (!amount) return;
      const flakes=auto ? biome(p.x,p.z)==='mountain' : weather.mode==='snow';
      const effect=flakes?snow:rain;
      effect.visible=true;
      effect.material.opacity=(flakes ? .88 : .55)*amount;
      scene.fog.density+=amount*.007;
      scene.fog.color.lerp(gray,.2*amount);
      sky.material.color.multiplyScalar(1-.38*amount);
      sun.intensity*=1-.35*amount;
      geometry.setDrawRange(0,flakes?count:2*count);
      const gust=amount*(.5+.35*Math.sin(t*1.7));
      for(let i=0;i<count;i++) {
        const x=p.x-10+wrap(i*4.721+t*.85+.7*Math.sin(t*1.7)-p.x,20);
        const z=p.z-10+wrap(i*11.318-p.z,20);
        const y=p.y-2+wrap(i*3.717-t*(flakes?1.2:14)-p.y,13);
        if(flakes) positions.setXYZ(i,x+.35*Math.sin(t+i),y,z);
        else {
          positions.setXYZ(i*2,x,y,z);
          positions.setXYZ(i*2+1,x+.04+.13*gust,y-.47,z);
        }
      }
      positions.needsUpdate=true;
    }
  };
  return weather;
}
