import * as T from './vendor/three/three.module.min.js';
import { lcg } from './city-gfx.js';

// Orthographic cockpit coordinates. Both the sweep and the clearing test
// use the same pivot, radius and blade angle, including after rotation.
export function createWindscreen(scene) {
  const pane = new T.Group();
  scene.add(pane);
  const material = new T.MeshBasicMaterial({color:0x101720,toneMapped:false});
  const blades = [-1,1].map(() => {
    const pivot = new T.Group();
    for (const [start,end,height] of [[0,0.82,0.019],[0.34,1.38,0.037]]) {
      const strip = new T.Mesh(new T.BoxGeometry(end-start,height,0.01),material);
      strip.position.x = (start+end)/2;
      pivot.add(strip);
    }
    pane.add(pivot);
    return pivot;
  });
  const rand = lcg(632);
  const count = 640;
  const geometry = new T.BufferGeometry();
  const points = new Float32Array(count*3);
  const sizes = new Float32Array(count);
  const ages = new Float32Array(count);
  const position = new T.BufferAttribute(points,3);
  const radii = new T.BufferAttribute(sizes,1);
  geometry.setAttribute('position',position);
  geometry.setAttribute('radius',radii);
  const drops = new T.Points(geometry,new T.ShaderMaterial({
    transparent:true, depthWrite:false,
    vertexShader:`attribute float radius;
      void main(){gl_PointSize=radius;gl_Position=radius>0.1?projectionMatrix*modelViewMatrix*vec4(position,1.):vec4(3.,3.,3.,1.);}`,
    fragmentShader:`void main(){
      vec2 d=gl_PointCoord*2.-1.;
      float r=length(d);
      if(r>1.) discard;
      float rim=smoothstep(.52,.96,r);
      float shine=1.-smoothstep(.08,.48,length(d+vec2(.28,.41)));
      gl_FragColor=vec4(vec3(.14+.42*rim+.44*shine),.08+.22*rim+.53*shine);
    }`
  }));
  drops.frustumCulled=false;
  pane.add(drops);
  let phase=0, last=0, width=0;
  return (aspect,wet,dt,height) => {
    pane.visible=wet>0.05;
    if (!pane.visible) { last=phase=0; ages.fill(0); return; }
    if (!dt && width===aspect) return;
    if (aspect!==width) ages.fill(0);
    width=aspect;
    phase += dt*(2.1+wet*2.8);
    const angle=0.07+1.05*(1-Math.cos(phase));
    const scale=Math.min(1,aspect*0.82);
    blades.forEach((p,i)=>{
      p.position.set(aspect*(i?0.04:-0.76),-0.68,-0.36);
      p.scale.set(scale,1,1);
      p.rotation.z=angle;
    });
    const active=Math.round(count*wet*Math.min(1,aspect/1.5));
    geometry.setDrawRange(0,active);
    for (let i=0;i<active;i++) {
      const k=i*3;
      ages[i]-=dt;
      if (ages[i]<=0) {
        ages[i]=0.4+rand()*3.1;
        points[k]=(rand()*2-1)*aspect;
        points[k+1]=rand()*1.64-0.64;
        points[k+2]=-0.46;
        sizes[i]=(0.002+rand()**3*0.007)*height;
      }
      points[k+1]-=dt*sizes[i]*0.003;
      for (const p of blades) {
        const dx=(points[k]-p.position.x)/scale, dy=points[k+1]-p.position.y;
        const r=Math.hypot(dx,dy), a=Math.atan2(dy,dx);
        if (r>0.34 && r<1.38 && a>=Math.min(last,angle)-0.015 && a<=Math.max(last,angle)+0.015) {
          sizes[i]=0;
          ages[i]=0.2+rand()*0.75;
        }
      }
    }
    last=angle;
    position.needsUpdate=radii.needsUpdate=true;
  };
}
