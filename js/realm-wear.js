import * as T from './vendor/three/three.module.min.js';

// All Realm rigs share Chest coordinates, including their built-in cloth belt.
export function wardrobeRig(root) {
  const chest=root.getObjectByName('Chest');
  const group=new T.Group();
  group.name='Equipment';
  let key='';
  function clear(){
    for(const mesh of group.children) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    group.clear();
    group.removeFromParent();
  }
  function add(geometry,tint,x,y,z) {
    const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({color:tint,toneMapped:false}));
    mesh.position.set(x,y,z);
    group.add(mesh);
    return mesh;
  }
  function wear(items=[]) {
    if(!chest || items.join()===key) return;
    key=items.join();
    clear();
    if(!key) return;
    chest.add(group);
    const gold=0xffc451;
    const sunset=items.includes('sunset');
    if(sunset || items.includes('breakwater')) {
      const cloth=sunset?0xc5233d:0x1265a9, trim=sunset?gold:0xbffcf6;
      add(new T.CylinderGeometry(.144,.255,.125,16),cloth,0,.413,0).scale.z=.79;
      add(new T.TorusGeometry(.249,.012,6,18).rotateX(Math.PI/2),trim,0,.352,0).scale.z=.79;
      for(const side of [-1,1]) {
        const tail=add(new T.BoxGeometry(.141,.67,.035),cloth,side*.114,.098,-.206);
        tail.rotation.z=side*.21;
        tail.rotation.x=.22;
        const hem=add(new T.BoxGeometry(.145,.04,.04),trim,side*.18,-.194,-.273);
        hem.rotation.copy(tail.rotation);
      }
    }
    if(items.includes('sash') || items.includes('cord')) {
      const color=items.includes('sash')?0xbc2935:0x126da1;
      add(new T.CylinderGeometry(.199,.203,.096,24),color,0,.012,0).scale.z=.79;
      for(const y of [-.028,.052])
        add(new T.TorusGeometry(.201,.008,6,24).rotateX(Math.PI/2),gold,0,y,0).scale.z=.79;
      add(new T.OctahedronGeometry(.072),gold,0,.01,.165).scale.z=.53;
      add(new T.OctahedronGeometry(.036),color,0,.01,.2);
    }
    if(items.includes('bead') || items.includes('seal')) {
      const tint=items.includes('bead')?0x2fffd1:0xff6720;
      for(const side of [-1,1]) {
        const z=side*.193;
        add(new T.TorusGeometry(.067,.012,6,16),gold,0,.3,z);
        add(new T.OctahedronGeometry(.061),tint,0,.3,z).scale.z=.54;
      }
    }
  }
  return {wear,clear};
}
