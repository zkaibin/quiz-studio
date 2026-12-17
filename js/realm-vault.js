import * as T from './vendor/three/three.module.min.js';
import {mergeGeometries} from './vendor/three/BufferGeometryUtils.js';

export function buildVault(root) {
  const hall=new T.Group();
  hall.position.set(0,-18,-99);
  hall.visible=false;
  root.add(hall);
  const parts=[];
  function stone(x,y,z,w,h,d,c) {
    const g=new T.BoxGeometry(w,h,d).translate(x,y,z);
    const data=new Float32Array(g.attributes.position.count*3),color=new T.Color(c);
    for(let i=0;i<data.length;i+=3) color.toArray(data,i);
    g.setAttribute('color',new T.BufferAttribute(data,3));
    parts.push(g);
  }
  const shell=new T.Mesh(new T.BoxGeometry(12,7,23),new T.MeshBasicMaterial({side:T.BackSide,color:0x10253d}));
  shell.position.set(0,3.48,-5);
  hall.add(shell);
  const gold=0xffca61,cyan=0x6ee9ee;
  for(let j=0;j<22;j++) {
    const z=5.5-j;
    for(let i=-3;i<3;i++) stone(2*i+1,-.06,z,1.96,.12,.97,(j+i)%2?0x314964:0x293f59);
    for(const side of [-1,1]) {
      stone(side*1.6,.012,z,.05,.02,1,cyan);
      if(j%4) continue;
      stone(side*4.7,3.5,z,1,7,1,0x3b5673);
      for(const y of [.4,4.6]) stone(side*4.7,y,z,1.4,.38,1.4,gold);
      stone(side*4.13,2.6,z,.22,1.7,.25,cyan);
      stone(0,5,z,10,.42,.7,0x405d7c);
    }
  }
  for(const [x,z] of [[-2,-3],[0,-14]]) {
    for(let j=0;j<3;j++) stone(x,.18+j*.34,z,2.4-.38*j,.33,2-.3*j,j===1?gold:0x557090);
    const gem=new T.Mesh(new T.OctahedronGeometry(.68),new T.MeshBasicMaterial({color:x?cyan:gold,wireframe:true}));
    gem.position.set(x,1.96,z);
    hall.add(gem);
    stone(x,1.96,z,.43,.43,.43,x?cyan:gold);
  }
  stone(0,1.7,6,2.6,3.4,.18,0x966337);
  const gate=new T.Group();
  const bars=new T.InstancedMesh(new T.BoxGeometry(.19,5,.22),new T.MeshBasicMaterial({color:gold}),13);
  for(let i=0;i<13;i++) bars.setMatrixAt(i,new T.Matrix4().makeTranslation((i-6)*.64,2.5,-5));
  gate.add(bars);
  hall.add(gate,new T.Mesh(mergeGeometries(parts),new T.MeshBasicMaterial({vertexColors:true})));
  return {hall,gate};
}

export function solveSeal(second) {
  const dialog=document.getElementById('seal');
  const hint=document.getElementById('seal-hint');
  const buttons=[...dialog.querySelectorAll('[type=button]')];
  let step=0,lights=[false,true,false];
  const signs=['Sun','Wave','Moon'];
  function paint() {
    buttons.forEach((b,i)=>b.textContent=second?signs[i]+(lights[i]?' ●':' ○'):signs[i]);
  }
  hint.textContent=second?'Light all three. Each switch flips its own lamp and the next one, wrapping around.':'First dawn breaks, then the tide rises. Night comes last.';
  paint();
  buttons.forEach((b,i)=>b.onclick=()=>{
    if(second) {
      lights[i]=!lights[i];
      lights[(i+1)%3]=!lights[(i+1)%3];
      paint();
      if(!lights.every(Boolean)) return;
    } else {
      if(i!==step) {
        step=0;
        hint.textContent='The seal resets. Start with sunrise, then tide, then night.';
        return;
      }
      hint.textContent=signs.slice(0,++step).join(' → ');
      if(step<3) return;
    }
    dialog.close('next');
  });
  return dialog;
}
