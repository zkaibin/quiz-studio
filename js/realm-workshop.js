import * as T from './vendor/three/three.module.min.js';
import { canvasTexture } from './city-gfx.js';
import { mergeGeometries } from './vendor/three/BufferGeometryUtils.js';
import { loadModel } from './realm-cast.js?shade66';

// Open service window against the east wall of the plaza residence.
export function buildWorkshop(collision, y) {
  const shop = new T.Group();
  shop.position.set(-11,y,16);
  shop.rotation.y = Math.PI/2;
  const parts = [];
  function box(x,h,z,w,d,l,color) {
    const geo = new T.BoxGeometry(w,d,l).translate(x,h,z);
    const rgb = new T.Color(color);
    const colors = [];
    for(let i=0;i<geo.attributes.position.count;i++) colors.push(rgb.r,rgb.g,rgb.b);
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    parts.push(geo);
  }
  const oak=0x713b29, gold=0xffbc57, teal=0x12494c;
  box(0,1.5,-1.25,5,3.8,.18,teal);
  box(0,.37,.95,4.9,1.16,.52,oak);
  box(0,.97,.95,5.2,.14,.78,gold);
  for(const x of [-2.32,2.32]) {
    box(x,1.45,.91,.22,3.6,.22,oak);
    box(x,2.74,.91,.32,.15,.32,gold);
  }
  for(let i=-4;i<=4;i++) {
    const color=i%2 ? 0xfde3a7 : 0xc44030;
    box(i*.6,3.4,0,.6,.18,3.5,color);
    box(i*.6,3.2,1.7,.6,.36,.12,color);
  }
  // Recessed cabinet panels and spools of thread behind the counter.
  for (const side of [-1,1]) {
    box(side*1.34,2,-1.05,1.85,.08,.32,oak);
    for (let i=0;i<5;i++) {
      box(side*(.68+i*.31),2.22,-1,.23,.36,.24,[gold,0xc04c38,0x459c98][i%3]);
    }
  }
  for (let i=-2;i<=2;i++) {
    box(i*.94,.43,1.22,.87,.68,.04,0x50271c);
    box(i*.94,.43,1.25,.78,.59,.04,0x954d2e);
    box(i*.94,.64,1.28,.18,.04,.04,gold);
  }
  const mesh = new T.Mesh(mergeGeometries(parts),new T.MeshBasicMaterial({vertexColors:true}));
  shop.add(mesh);
  parts.forEach(g=>g.dispose());
  const sign=canvasTexture(1024,256,c=>{
    c.fillStyle='#12383c'; c.fillRect(0,0,1024,256);
    c.strokeStyle='#ffc970'; c.lineWidth=10; c.strokeRect(10,10,1004,236);
    c.fillStyle='#ffe4a5'; c.textAlign='center'; c.font='bold 108px Georgia, serif';
    c.fillText('Jun’s Targets',512,164);
  });
  const board=new T.Mesh(new T.PlaneGeometry(3.5,.875),new T.MeshBasicMaterial({map:sign}));
  board.position.set(0,3.47,1.8);
  shop.add(board);
  const rings=canvasTexture(256,256,c=>{
    ['#ffdf99','#10454a','#fff0c8','#b93d24','#ffcf65'].forEach((color,i)=>{
      c.beginPath(); c.arc(128,128,126-i*25,0,Math.PI*2); c.fillStyle=color; c.fill();
    });
  });
  const target=new T.Mesh(new T.CircleGeometry(.54,32),new T.MeshBasicMaterial({map:rings}));
  target.position.set(-1.55,1.57,1);
  shop.add(target);
  const other=target.clone();
  other.position.x=1.55;
  shop.add(other);
  collision.addBox(-11,16,3,5,3.9,y,mesh);
  loadModel({name:'Jun',visual:{model:'glb',glb:'assets/realm/cast/scout.glb'}}).then(hero=>{
    hero.root.scale.multiplyScalar(2.25/hero.height);
    shop.add(hero.root);
    shop.userData.vendor=hero;
  }).catch(err=>console.warn('Workshop attendant unavailable',err));
  return shop;
}
