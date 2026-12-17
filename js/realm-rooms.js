import {buildVault} from './realm-vault.js?vault93';
import {mergeGeometries} from './vendor/three/BufferGeometryUtils.js';
import * as T from './vendor/three/three.module.min.js';

export function interiors(root) {
  const doors=[];
  for(const z of [-94,-104]) {
    doors.push({x:-4,z,name:z===-94?'Pearl Cottage':'Keeper’s House',type:'home'},
      {x:4,z,name:z===-94?'Shell Market':'Harbour Outfitters',type:'shop'});
  }
  doors.push({x:0,z:-107.8,name:'Tide Vault',type:'vault'});
  const vault=buildVault(root);
  const rooms=new Map([['vault',vault.hall]]);
  for(const type of ['home','shop']) {
    const shop=type==='shop';
    const group=new T.Group();
    group.position.set(0,65,-99);
    root.add(group);
    rooms.set(type,group);
    group.visible=false;
    const parts=[];
    function block(x,y,z,w,h,d,color) {
      const g=new T.BoxGeometry(w,h,d).translate(x,y,z);
      const tint=new T.Color(color);
      const data=new Float32Array(g.attributes.position.count*3);
      for(let i=0;i<data.length;i+=3) tint.toArray(data,i);
      g.setAttribute('color',new T.BufferAttribute(data,3));
      parts.push(g);
    }
    const wall=new T.Mesh(new T.BoxGeometry(10,5.6,12),new T.MeshBasicMaterial({
      color:shop?0x194455:0x904333,side:T.BackSide
    }));
    wall.position.y=2.79;
    group.add(wall);
    for(let i=0;i<12;i++) block(0,-.06,i-5.5,10,.12,.98,i%2?0xb7794e:0xbf8357);
    const trim=0xffd185,oak=0x683b30;
    block(0,.01,0,4,.018,6,trim);
    block(0,.024,0,3.75,.018,5.75,shop?0x942f43:0x14646a);
    for(const x of [-3,3]) {
      block(x,2.55,-5.9,2.6,2.9,.12,trim);
      block(x,2.55,-5.8,2.3,2.6,.12,0xa4e8f3);
      block(x,2.55,-5.7,.12,2.7,.1,oak);
      block(x,2.55,-5.7,2.3,.12,.1,oak);
      for(let i=0;i<4;i++) {
        block(x*1.43,.7+i*.82,-2,1.3,.13,4,oak);
        for(let j=0;j<6;j++) block(x*1.43,1+i*.82,-3.55+j*.61,.8,.47,.46,[trim,0x268f95,0xf6eee2,0xe24c33][(i+j)%4]);
      }
    }
    block(0,1.6,5.91,2.7,3.2,.12,oak);
    block(0,1.6,5.8,2.3,3,.12,0x2a9992);
    block(.8,1.55,5.68,.18,.18,.2,trim);
    block(0,.55,-4,5,1,1.55,oak);
    block(0,1.1,-4,5.35,.15,1.7,trim);
    if(shop) for(let i=-2;i<=2;i++) block(i,1.45,-4,.75,.6,.75,i%2?0x149eac:0xd54d46);
    else block(0,1.2,-4,1.5,.07,.96,0xfff3ce);
    for(let j=-2;j<=2;j++) {
      block(j,.55,-3.2,.88,.85,.06,0x985334);
      block(j,.55,-3.16,.73,.71,.06,oak);
      block(j,.72,-3.1,.21,.08,.06,trim);
      if(shop) {
        block(j,1.46,-3.61,.09,.6,.05,trim);
        block(j,1.64,-3.6,.8,.09,.05,trim);
      }
    }
    for(const side of [-1,1]) {
      block(side*1.65,.04,0,.055,.015,5.68,trim);
      block(side*.95,2.95,-5.82,.12,3.8,.16,oak);
      block(side*2,1.56,-4,.12,.78,.13,oak);
      block(side*2,2,-4,.45,.55,.45,0xffde88);
    }
    for(let i=-2;i<=2;i++) block(0,1.25,-4+i*.15,.88,.04,.04,oak);
    block(0,3.1,-5.85,1.6,1.8,.12,trim);
    block(0,3.1,-5.72,1.4,1.6,.12,0x227983);
    for(let i=0;i<3;i++) block(0,2.7+i*.35,-5.6,1-i*.23,.13,.12,0xffedc0);
    block(0,4.8,-1,.1,1.5,.1,oak);
    block(0,4,-1,.73,.76,.73,0xffec9e);
    group.add(new T.Mesh(mergeGeometries(parts),new T.MeshBasicMaterial({vertexColors:true})));
  }
  const state={
    active:null,
    get vault(){return state.active?.type==='vault';},
    unlock(open){vault.gate.visible=!open;},
    get floor(){return state.vault?-18:65;},
    get limit(){return state.vault?(vault.gate.visible?-103:-111.6):-101.6;},
    set(door) {
      state.active=door;
      for(const [type,g] of rooms) g.visible=door?.type===type;
    },
    near(p) {
      if(!state.active) {
        const door=doors.find(d=>Math.hypot(d.x-p.x,d.z-p.z,p.y-.66)<1.95);
        if(door) return {label:'Enter '+door.name,door};
      } else if(p.z>=-96) return {label:'Return to Coral Quay',exit:true};
      else if(state.vault) {
        if(vault.gate.visible && Math.hypot(p.x+2,p.z+102)<2.65) return {label:'Read the first seal',seal:1};
        if(!vault.gate.visible && p.z<-110 && Math.abs(p.x)<2.5) return {label:'Inspect the beacon',seal:2};
      }
      else if(p.z<=-100 && Math.abs(p.x)<3) return {label:state.active.type==='shop'?'Browse goods':'Read journal'};
    }
  };
  return state;
}
