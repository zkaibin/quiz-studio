import * as THREE from './vendor/three/three.module.min.js';
import {stdMat} from './city-vehicles.js';

const red=stdMat(0xff2200,{emissive:0xff0000,glow:3});
const gold=stdMat(0xffa000,{emissive:0xff8000,glow:3});
const blue=stdMat(0x167aff,{emissive:0x0055ff,glow:4});
export function equipTraffic(model,patrol){
  const {halfLen,halfWidth}=model.userData;
  const add=(material,x,y,z,w)=>{
    const lamp=new THREE.Mesh(new THREE.BoxGeometry(w,0.14,0.14),material);
    lamp.position.set(x,y,z);
    model.add(lamp);
    return lamp;
  };
  const brake=add(red,0,0.77,halfLen,halfWidth*0.86);
  const indicator=add(gold,0,0.7,halfLen,0.21);
  const bar=patrol?[add(red,-0.32,1.58,0,0.62),add(blue,0.32,1.58,0,0.62)]:[];
  return (slowing,direction,time)=>{
    brake.visible=slowing;
    indicator.visible=!!direction&&time%0.8<0.4;
    indicator.position.x=direction*halfWidth*0.85;
    bar.forEach((lamp,i)=>lamp.visible=Math.floor(time*6)%2===i);
  };
}
