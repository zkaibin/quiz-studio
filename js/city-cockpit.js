import { createWindscreen } from './city-windscreen.js';
import * as T from './vendor/three/three.module.min.js';

// A separate near-field pass keeps the instruments legible as the road FOV changes.
export function createCockpit() {
  const scene = new T.Scene();
  const windscreen = createWindscreen(scene);
  const themes = {
    civic: '#ff493e', audi: '#e88460', bmw: '#53b7ff', porsche: '#ffce45',
    q7: '#add8ef', x5: '#62a3f2', gls: '#d2b68c', rrs: '#99ce97',
    lambo: '#f3fa54', g63: '#ff9358', urus: '#ffc333', volt: '#47ffe6',
    amalfi: '#ffdd45', aether: '#ba94ff'
  };
  const camera = new T.OrthographicCamera(-1,1,1,-1,0.01,10);
  camera.position.z = 3;
  const leather = new T.MeshStandardMaterial({color:0x202631,roughness:0.78});
  const trim = new T.MeshStandardMaterial({color:0x909ca7,metalness:0.4});
  const inset = new T.MeshStandardMaterial({color:0x0a1019});
  const accent = new T.MeshBasicMaterial({color:0xff7240,toneMapped:false});
  const sun = new T.DirectionalLight(0xfff4dd,2.5);
  sun.position.set(-3,4,3);
  scene.add(sun,new T.HemisphereLight(0xddeeff,0x47586c,1.2));
  const group = new T.Group();
  scene.add(group);
  function mesh(parent,geo,material,x,y,z) {
    const part = new T.Mesh(geo,material);
    part.position.set(x,y,z);
    parent.add(part);
    return part;
  }
  const box = (parent,mat,x,y,z,w,h,d) => mesh(parent,new T.BoxGeometry(w,h,d),mat,x,y,z);
  box(scene,leather,0,-0.925,0,12,0.53,0.3).rotation.x = 0.32;
  box(scene,trim,0,-0.79,0.19,12,0.013,0.025);
  box(scene,inset,0,-0.81,0.19,12,0.023,0.025);
  for (const side of [-1,1]) {
    box(group,inset,side*0.8,-0.91,0.2,0.44,0.153,0.04);
    for (let i=0;i<4;i++) box(group,trim,side*0.8,-0.86-0.032*i,0.23,0.4,0.006,0.02);
  }
  const shroud = mesh(group,new T.CylinderGeometry(0.58,0.58,0.12,40),leather,0,-0.88,0.24);
  shroud.rotation.x = Math.PI/2;
  shroud.scale.z = 0.59;
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const screen = new T.CanvasTexture(canvas);
  screen.colorSpace = T.SRGBColorSpace;
  screen.generateMipmaps = false;
  screen.minFilter = T.LinearFilter;
  mesh(group,new T.PlaneGeometry(0.72,0.24),
    new T.MeshBasicMaterial({map:screen,toneMapped:false}),0,-0.77,0.32);
  const wheel = new T.Group();
  group.add(wheel);
  wheel.position.set(0,-0.99,0.5);
  mesh(wheel,new T.TorusGeometry(0.52,0.047,12,64),leather,0,0,0);
  mesh(wheel,new T.TorusGeometry(0.52,0.049,12,6,0.085),accent,0,0,0).rotation.z = 1.528;
  for (const side of [-1,1]) {
    box(wheel,trim,side*0.3,-0.01,0,0.4,0.083,0.035).rotation.z = side*0.13;
    box(wheel,leather,side*0.3,0,0.03,0.38,0.075,0.03).rotation.z = side*0.13;
  }
  mesh(wheel,new T.CylinderGeometry(0.119,0.15,0.09,32),leather,0,0,0.06).rotation.x = Math.PI/2;
  box(wheel,trim,0,0.035,0.114,0.09,0.015,0.01);
  const pillars = [-1,1].map(side=>{
    const post=box(scene,leather,0,0,-0.1,0.115,2.6,0.09);
    post.rotation.z=side*0.14;
    return post;
  });
  const stripe=box(scene,accent,0,-0.814,0.26,12,0.007,0.01);
  const badge=document.createElement('canvas');
  badge.width=768; badge.height=96;
  const badgeTexture=new T.CanvasTexture(badge);
  badgeTexture.colorSpace=T.SRGBColorSpace;
  const nameplate=mesh(group,new T.PlaneGeometry(0.58,0.072),
    new T.MeshBasicMaterial({map:badgeTexture,toneMapped:false}),0.94,-0.734,0.24);
  const paddles=[];
  for(const side of [-1,1]) {
    paddles.push(box(group,trim,side*0.4,-0.866,0.38,0.052,0.23,0.035));
    box(wheel,inset,side*0.29,0.01,0.061,0.111,0.07,0.018);
    for(const k of [-1,1]) box(wheel,trim,side*0.29+k*0.023,0.012,0.075,0.022,0.021,0.008);
  }
  let last = '', model;
  return function draw(renderer,aspect,steer,speed,gear,rpm,car,wet,dt) {
    windscreen(aspect,wet,dt,renderer.domElement.height);
    pillars.forEach((p,i)=>{p.visible=aspect>1; p.position.x=(i?1:-1)*(aspect-0.014);});
    nameplate.visible=aspect>1.28;
    if (model!==car.id) {
      model=car.id;
      last='';
      const hue=themes[model] || '#62f2cd';
      accent.color.set(hue);
      leather.color.set(car.build.suv ? 0x302926 : car.fly ? 0x15142a : 0x202631);
      stripe.scale.y=car.fly?2:1;
      shroud.scale.z=car.build.suv?0.63:0.59;
      wheel.scale.y=car.fly?0.89:1;
      for(const paddle of paddles) paddle.visible=!car.build.suv;
      const label=badge.getContext('2d');
      label.fillStyle='#101721'; label.fillRect(0,0,768,96);
      label.fillStyle=hue; label.fillRect(0,0,9,96);
      label.font='italic 700 50px system-ui';
      label.fillText(car.name.toUpperCase(),26,65,720);
      badgeTexture.needsUpdate=true;
    }
    camera.left = -aspect;
    camera.right = aspect;
    camera.updateProjectionMatrix();
    const scale = Math.min(1,aspect/0.62);
    group.scale.setScalar(scale);
    group.position.y = (scale-1)*0.76;
    wheel.rotation.z = -steer * 1.2;
    const bars = Math.round(rpm*32);
    const key = speed+'-'+gear+'-'+bars;
    if (last !== key) {
      last = key;
      ctx.fillStyle = '#07131d';
      ctx.fillRect(0,0,768,256);
      for (let i=0;i<32;i++) {
        ctx.fillStyle = i>=bars ? '#263943' : i>26 ? '#ff6936' : themes[model];
        ctx.fillRect(38+i*22,24,17,28);
      }
      ctx.textAlign='center';
      ctx.fillStyle='#ffffff';
      ctx.font='bold 144px system-ui';
      ctx.fillText(speed,370,202);
      ctx.fillStyle='#85ffe0';
      ctx.font='bold 80px system-ui';
      ctx.fillText(gear,130,172);
      ctx.font='bold 42px system-ui';
      ctx.fillText('km/h',620,164);
      screen.needsUpdate=true;
    }
    const clear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(scene,camera);
    renderer.autoClear = clear;
  };
}
