import {GLTFLoader} from './vendor/three/GLTFLoader.js';
import * as T from './vendor/three/three.module.min.js';
import {mergeGeometries} from './vendor/three/BufferGeometryUtils.js';

const animals = ['Maple', 'Mochi', 'Pebble', 'Boba'];

async function loadPet(id) {
  const {scene:root} = await new GLTFLoader().loadAsync('assets/realm/pets/' + id + '.glb');
  const [head,eyes,tail,left,right] = ['Head','Eyes','Tail','Left','Right'].map(name => root.getObjectByName(name));
  head.attach(eyes);
  return {root,head,eyes,tail,wings:[left,right]};
}

// Rigid pieces share one draw per moving joint. Both companions face local +Z.
function buildPet(fox) {
  const root=new T.Group();
  const fur=fox?0xf47731:0xa490f5,cream=0xfff4dc,ink=0x261935,rose=0xff939b;
  const material=new T.MeshLambertMaterial({vertexColors:true});
  let parts=[];
  function oval(color,x,y,z,w,h,d,tilt=0) {
    const g=new T.SphereGeometry(1,14,10).scale(w,h,d).rotateZ(tilt).translate(x,y,z);
    const rgb=new T.Color(color), data=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<data.length;i+=3) rgb.toArray(data,i);
    g.setAttribute('color',new T.BufferAttribute(data,3));
    parts.push(g);
  }
  function joint(parent,x,y,z) {
    const mesh=new T.Mesh(mergeGeometries(parts),material);
    parts.forEach(g=>g.dispose());
    parts=[];
    mesh.position.set(x,y,z);
    parent.add(mesh);
    return mesh;
  }
  oval(fur,0,-.12,0,.205,.24,.18);
  oval(cream,0,-.14,.09,.155,.18,.11);
  for(const s of [-1,1]) {
    oval(cream,s*.12,-.29,.04,.08,.07,.115);
    oval(fur,s*.19,-.12,.085,.068,.107,.072,s*.45);
  }
  oval(0x176980,0,.012,0,.211,.054,.19);
  oval(0xffca31,0,-.022,.193,.052,.056,.04);
  joint(root,0,0,0);
  oval(fur,0,0,0,.301,.254,.25);
  oval(cream,0,-.084,.193,.151,.089,.073);
  oval(ink,0,-.041,.263,.033,.021,.019);
  for(const s of [-1,1]) {
    oval(ink,s*.123,.007,.227,.047,.064,.027);
    oval(0xffffff,s*.123-.012,.033,.25,.015,.018,.01);
    oval(rose,s*.181,-.063,.191,.043,.02,.016);
    oval(fox?ink:fur,s*.173,fox?.208:.305,-.018,.094,fox?.15:.245,.079,-s*.32);
    oval(rose,s*.182,fox?.23:.329,.043,.049,fox?.092:.165,.025,-s*.32);
  }
  const head=joint(root,0,.22,.02);
  oval(fox?fur:cream,0,.044,-.112,.11,.11,fox?.22:.105);
  if(fox) oval(cream,0,.053,-.31,.086,.08,.125);
  const tail=joint(root,0,-.14,-.119);
  const wings=[];
  for(const s of [-1,1]) {
    for(let i=0;i<3;i++) oval(i===1?0xa2e9ee:cream,s*(.135-i*.015),.09-i*.07,0,.17-i*.016,.054,.03,s*.37);
    wings.push(joint(root,s*.155,-.017,-.074));
  }
  return {root,head,tail,wings};
}

export function companions(world) {
  const pets=new Map(),goal=new T.Vector3(),last=new T.Vector3();
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const pending=new Set();
  let current,clock=0,joy=0,action='tap';
  const look=new T.Vector3();
  function register(id, pet) {
    pet.root.name=id;
    pet.root.scale.setScalar(.71);
    pet.root.visible=false;
    pets.set(id,pet);
    world.root.add(pet.root);
  }
  return {
    cuddle(camera,gesture='tap') {
      action=gesture;
      if (!current) return;
      look.copy(camera.position);
      joy=1;
    },
    get active(){return current?.root;},
    update(id,p,yaw,dt,close=false,interest=null) {
      if(current?.root.name!==id) {
        if(current) current.root.visible=false;
        current=null;
        joy=0;
        if(!pets.has(id)) {
          if(id==='Pip'||id==='Lumi') register(id,buildPet(id==='Pip'));
          else {
            if(animals.includes(id) && !pending.has(id)) {
              pending.add(id);
              // Only the current selection can reveal a model, even on slow connections.
              loadPet(id).then(pet=>{
                register(id,pet);
                pending.delete(id);
              })
                .catch(error=>{
                  console.warn('Companion unavailable',id,error);
                  setTimeout(()=>pending.delete(id),15000);
                });
            }
            return;
          }
        }
        current=pets.get(id);
        current.root.visible=true;
        last.copy(p);
        current.root.position.copy(p);
      }
      if(!current) return;
      const {root,head,tail,wings}=current;
      clock+=dt;
      const t=reduced.matches?0:clock;
      joy=Math.max(0,joy-dt*.8);
      const happy=reduced.matches?0:Math.sin(joy*Math.PI);
      const hug=action==='hug', leap=action==='leap', tickle=action==='tickle';
      const lift=leap ? .84:hug?-.12:tickle ? .18*Math.abs(Math.sin(t*14)):action==='stroke' ? .07:.24;
      const moving=last.distanceToSquared(p)>.00001;
      const offset=close ? .40 : world.rooms.active ? .52:.65;
      const x=p.x+Math.cos(yaw)*offset,z=p.z-Math.sin(yaw)*offset;
      const y=p.y+1.12+lift*happy+.072*Math.sin(t*3);
      goal.set(x,Math.max(y,world.groundY(x,z)+.59),z);
      if(world.collision.overlaps(goal.x,goal.z,goal.y,.28)) goal.set(p.x,y+.91,p.z);
      const jump=root.position.distanceToSquared(goal)>36;
      root.position.lerp(goal,jump?1:1-Math.exp(-(close?14:8)*dt));
      const angle=happy>.1 ? Math.atan2(look.x-x,look.z-z) : interest ? Math.atan2(interest.x-x,interest.z-z) : moving?Math.atan2(p.x-last.x,p.z-last.z):yaw-.28;
      const delta=angle-root.rotation.y;
      root.rotation.y+=Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-6*dt));
      root.rotation.z=happy*(tickle ? .26*Math.sin(t*24):hug ? .18:0);
      head.rotation.z=happy*(action==='stroke' ? .42*Math.sin(t*7):leap?-.2:.33)+.09*Math.sin(t*1.8);
      if(current.eyes) {
        const blink=Math.max(0,1-Math.abs((t%3.7)-3.48)/.105);
        current.eyes.scale.y=1-.93*Math.max(blink,hug?happy:0);
        head.rotation.x=.055*Math.sin(t*2.4);
      }
      tail.rotation.y=(id==='Boba' ? .8 : .52)*(Math.sin(t*4.8)+happy*.8*Math.sin(t*22));
      wings[0].rotation.z=-(wings[1].rotation.z=.49*Math.sin(t*10)+(leap ? .45*happy*Math.sin(t*28):0));
      last.copy(p);
    }
  };
}
