import * as T from './vendor/three/three.module.min.js';
import {mergeGeometries} from './vendor/three/BufferGeometryUtils.js';

export const radius=(x,z)=>Math.hypot(x,(z+99)*.92);
export function buildIsle(parent,collision,maps,residence) {
  const island=new T.Group(), parts=[];
  parent.add(island);
  const wood=0x763c2a, ivory=0xffedc0, coral=0xc44738, teal=0x167985;
  function paint(g,x,y,z,c) {
    const color=new T.Color(c), data=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<data.length;i+=3) color.toArray(data,i);
    g.setAttribute('color',new T.BufferAttribute(data,3));
    parts.push(g.translate(x,y,z));
  }
  function box(x,y,z,w,h,d,c) {paint(new T.BoxGeometry(w,h,d),x,y,z,c);}
  for(const side of [-1,1]) {
    for(let i=0;i<2;i++) {
      const x=side*8,z=-94-i*10;
      const home=residence(6,5,5.4,maps,i+(side+1));
      home.position.set(x,.6,z);
      home.rotation.y=-side*Math.PI/2;
      island.add(home);
      collision.addBox(x,z,5.3,6.3,5.4,.6,home);
      box(side*5.43,1.75,z,.18,2.3,1.6,wood);
      box(side*5.29,1.65,z,.14,2.1,1.25,side<0?teal:coral);
      for(let j=-3;j<=3;j++) box(side*4.82,3.04,z+j*.43,1.5,.18,.43,j%2?ivory:side<0?teal:coral);
    }
    for(let j=0;j<3;j++) {
      const x=side*(j===1?13:5),z=-89-j*10;
      paint(new T.CylinderGeometry(.14,.26,4.6,8),x,2.8,z,wood);
      for(let n=0;n<8;n++) {
        const a=n*Math.PI/4;
        paint(new T.SphereGeometry(1,8,5).scale(1.44,.19,.48).rotateZ(n%2?.28:-.35).rotateY(a),
          x+1.05*Math.cos(a),5,z-1.05*Math.sin(a),n%2?0x409448:0x216b43);
      }
    }
    for(let j=0;j<9;j++) box(side*1.85,.45,-84+j*1.2,.2,1.65,.2,wood);
  }
  for(let j=0;j<27;j++) box(0,.56,-84+j*.39,3.6,.16,.37,j%2?0xc6894f:0xd99e60);
  for(let j=0;j<25;j++) box(0,.61,-84-j,3.5,.04,.98,j%2?0xf0ca95:0xeabc89);
  for(let i=0;i<4;i++) paint(new T.CylinderGeometry(1.93-i*.27,2.2-i*.27,2.1,18),0,1.65+i*2.1,-111,i%2?coral:ivory);
  paint(new T.CylinderGeometry(1.65,1.65,.35,18),0,9,-111,wood);
  paint(new T.CylinderGeometry(1,1,1.65,12),0,10,-111,0xffca48);
  paint(new T.ConeGeometry(1.85,1.3,16),0,11.4,-111,teal);
  collision.addCylinder(0,-111,2.2,11,.6,null);
  const details=new T.Mesh(mergeGeometries(parts),new T.MeshLambertMaterial({vertexColors:true}));
  details.castShadow=details.receiveShadow=true;
  island.add(details);
  island.name='Coral Quay';
  return island;
}
