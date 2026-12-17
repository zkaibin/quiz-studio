import * as T from './vendor/three/three.module.min.js';
import {mergeGeometries} from './vendor/three/BufferGeometryUtils.js';

export const cave={x:52,z:44,
  inside(x,z) { return Math.abs(x-this.x)<5.5 && Math.abs(z-this.z)<6; },
  near(p,y) { return Math.hypot(p.x-this.x,p.z-this.z-3,p.y-y)<3.5; }
};

export function buildCave(root,y,collision) {
  const chamber=new T.Group();
  chamber.name='Echo Hollow';
  chamber.position.set(cave.x,y,cave.z);
  const stone=[],lit=[],lid=[];
  function shape(list,g,x,h,z,sx,sy,sz,color,angle=0) {
    g.scale(sx,sy,sz).rotateZ(angle).translate(x,h,z);
    const tint=new T.Color(color);
    const colors=[];
    for(let i=0;i<g.attributes.position.count;i++) colors.push(tint.r,tint.g,tint.b);
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    list.push(g);
  }
  const block=(...args)=>{const [list,...rest]=args;shape(list,new T.BoxGeometry(),...rest);};
  const rock=(...args)=>shape(stone,new T.DodecahedronGeometry(1,0),...args);
  const wall=(x,z,w,d,h=7,base=0)=>collision.addBox(cave.x+x,cave.z+z,w,d,h,y+base);
  block(stone,0,-.19,0,12,.46,12,0x607397);
  for(const s of [-1,1]) {
    wall(s*5,0,2.2,12);
    for(let i=0;i<6;i++) {
      rock(s*5.4,1.6,i*2-5,2.5,4.6,2.9,i%2?0x514f69:0x384a61,s*.12);
      rock(s*4.5,4.6,i*2-5,2.6,2.2,2.8,0x526580,s*.6);
    }
    for(const z of [-5,-1,3]) {
      for(let i=-1;i<=1;i++){
        shape(lit,new T.OctahedronGeometry(),s*3.35+i*.33,.6,z,.36,i?1.1:1.8,.44,i?0x3ca4cb:0x8cf8fb,-i*.43);
      }
      rock(s*3.45,0,z,.96,.56,.7,0x434865);
    }
  }
  wall(0,5.75,9,2);
  wall(0,0,11,12,3,4.7);
  for(let i=-2;i<=2;i++) rock(i*2,2,6,2.9,4.6,2.4,0x394661,i*.14);
  for(let i=-2;i<=2;i++) rock(0,6,i*2.4,5.7,1.7,3.4,i%2?0x546078:0x62738a,i*.05);
  wall(0,3,1.9,1.3,1.3);
  block(lit,0,.47,3,1.9,.91,1.18,0x812b23);
  block(lit,0,.93,3,2,.14,1.25,0xffae3a);
  block(lid,0,.18,-.6,1.95,.42,1.2,0xb95331);
  for(const x of [-.75,0,.75]){
    block(lit,x,.51,3,.14,.93,1.23,0xffbd54);
    block(lid,x,.2,-.6,.15,.46,1.23,0xffbd54);
  }
  block(lit,0,.78,2.34,.4,.42,.15,0xffed84);
  block(lit,0,.78,2.25,.1,.19,.04,0x342032);
  function batch(list,material) {
    const parts=list.map(g=>g.index?g.toNonIndexed():g);
    const mesh=new T.Mesh(mergeGeometries(parts),material);
    parts.forEach(g=>g.dispose());
    chamber.add(mesh);
    return mesh;
  }
  batch(stone,new T.MeshLambertMaterial({vertexColors:true,emissive:0x10182b}));
  const glow=new T.MeshBasicMaterial({vertexColors:true});
  batch(lit,glow);
  const top=batch(lid,glow);
  top.position.set(0,1,3.6);
  const jewel=new T.Mesh(new T.OctahedronGeometry(.29),new T.MeshBasicMaterial({color:0x7ffff3}));
  chamber.add(jewel);
  root.add(chamber);
  return {y,update(t,player,opened){
    chamber.visible=Math.hypot(player.x-cave.x,player.z-cave.z)<125;
    top.rotation.x=opened ? 1.45 : 0;
    jewel.visible=!opened;
    jewel.position.set(0,2.1+.13*Math.sin(3*t),3);
    jewel.rotation.y=t;
  }};
}
