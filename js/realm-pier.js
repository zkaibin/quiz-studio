import * as T from './vendor/three/three.module.min.js';
import {mergeGeometries} from './vendor/three/BufferGeometryUtils.js';
import {loadModel} from './realm-cast.js?shade66';

export function onPier(x,z) {
  return Math.abs(x+32)<(z<56 ? 2.1 : 6) && z>=51.8 && z<=64;
}

export function buildPier(maps,y,collision) {
  const root=new T.Group();
  root.name='Lantern Pier';
  root.position.set(-32,y,60);
  const wood=[],trim=[];
  function box(x,h,z,w,d,l,color) {
    const g=new T.BoxGeometry(w,d,l).translate(x,h,z);
    if (!color) {
      const uv=g.attributes.uv;
      for(let i=0;i<uv.count;i++) uv.setX(i,uv.getX(i)*w/3);
      wood.push(g);
      return;
    }
    const rgb=new T.Color(color);
    const colors=[];
    for(let i=0;i<g.attributes.position.count;i++) colors.push(rgb.r,rgb.g,rgb.b);
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    trim.push(g);
  }
  for(let i=0;i<24;i++) box(0,-.14,-7.75+i*.5,i<8?4.2:12,.28,.492);
  const red=0xa13527, amber=0xffca58, blue=0x113f4a;
  for(const side of [-1,1]) {
    for(const z of [-7,-4,-1,3]) {
      const x=side*(z<-1?1.9:5.5);
      box(x,.5,z,.24,2.9,.24,red);
      box(x,1.9,z,.32,.16,.32,blue);
      box(x,2.22,z,.42,.52,.42,amber);
      box(x,2.54,z,.52,.13,.52,blue);
      collision.addBox(x-32,z+60,.26,.26,2.6,y);
    }
    for(const z of [-2.2,2.2]){
      box(side*4,1.65,z,.32,3.5,.32,red);
      box(side*4,3,z,.58,.28,.58,amber);
      collision.addBox(side*4-32,z+60,.34,.34,3.4,y);
    }
    box(side*3,.55,3,.5,.5,.5,amber);
    box(side*3,.2,3,.7,.4,.7,blue);
  }
  for(let i=0;i<8;i++) box(0,3.45+i*.16,0,10-i*.8,.19,6.2-i*.76,i===0?red:blue);
  for(let i=-3;i<=3;i++) {
    box(i,3.12,-2.24,.05,.56,.05,blue);
    box(i,2.78,-2.24,.36,.5,.36,i%2?amber:0xe95d32);
    box(i,2.5,-2.24,.23,.09,.23,red);
  }
  root.add(new T.Mesh(mergeGeometries(wood),new T.MeshLambertMaterial({map:maps.wood||null})));
  root.add(new T.Mesh(mergeGeometries(trim),new T.MeshBasicMaterial({vertexColors:true})));
  for(const g of [...wood,...trim]) g.dispose();
  const keeper=new T.Group();
  root.add(keeper);
  let hero;
  loadModel({castId:'tide',visual:{hair:0x223042}}).then(model=>{
    hero=model;
    keeper.add(hero.root);
  }).catch(err=>console.warn('Pier keeper unavailable',err));
  let phase=0,last;
  function update(t,player) {
    const dt=Math.min(.1,t-(last??t));
    last=t;
    if (!player || Math.hypot(player.x+32,player.z-60)>90) return;
    const dx=player.x-root.position.x-keeper.position.x;
    const dz=player.z-root.position.z;
    const talking=Math.hypot(dx,dz)<4;
    if (!talking) phase=(phase+dt)%12;
    // Four seconds across the pier, two inspecting the lights at each end.
    const offset=phase%6;
    const dir=phase<6?1:-1;
    const moving=!talking && offset<4;
    keeper.position.x=dir*(Math.min(offset,4)-2);
    keeper.rotation.y=talking ? Math.atan2(dx,dz) : moving ? dir*Math.PI/2 : Math.PI;
    hero?.animate(dt,{moving,moveSpeed:.6});
  }
  return {root,keeper,update};
}
