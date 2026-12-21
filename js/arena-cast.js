// Original Realm Clash designs. Saved fighter ids and combat rules remain unchanged.
import * as T from './vendor/three/three.module.min.js';
import {GLTFLoader} from './vendor/three/GLTFLoader.js';

export const arenaCast = {
  son_goku:'son_goku', nezha:'nezha',
  goku:'ren_kai', vegeta:'kael_voss', piccolo:'orin_quill',
  frieza:'vesper_lane', android18:'mira_sol'
};

// Keep only the last pair of downloads. Each fighter gets a fresh scene and mixer.
const downloads = new Map();
function fighterBytes(id) {
  const url = new URL('../assets/realm/cast/'+arenaCast[id]+'.glb', import.meta.url);
  let bytes = downloads.get(id);
  if (!bytes) {
    bytes = fetch(url, {signal: AbortSignal.timeout(20000)}).then(response => {
      if (!response.ok) throw new Error(id+' HTTP '+response.status);
      return response.arrayBuffer();
    });
    bytes.catch(() => { if (downloads.get(id) === bytes) downloads.delete(id); });
  }
  downloads.delete(id);
  downloads.set(id, bytes);
  if (downloads.size > 2) downloads.delete(downloads.keys().next().value);
  return bytes;
}

export async function buildArenaModel(def) {
  const {scene:body, animations} = await new GLTFLoader().parseAsync(await fighterBytes(def.id), '');
  const root = new T.Group();
  root.add(body);
  const height = new T.Box3().setFromObject(body,true).max.y;
  body.scale.setScalar(1.63);
  const paint = new T.MeshBasicMaterial({vertexColors:true, side:T.DoubleSide, toneMapped:false});
  const old = new Set();
  const mapped = new Set();
  body.traverse(mesh=>{
    if (!mesh.isMesh) return;
    if (mesh.material.map) {
      mesh.material.toneMapped=false;
      mapped.add(mesh.material);
      return;
    }
    old.add(mesh.material);
    const g=mesh.geometry;
    g.computeVertexNormals();
    // Bake a two-tone fill once so small features survive the darkest stages.
    const {normal,color}=g.attributes;
    for(let i=0;i<color.count;i++) {
      const light=normal.getY(i)*.65+normal.getZ(i)*.5-normal.getX(i)*.25;
      if(light<-.12) color.setXYZ(i,color.getX(i)*.61,color.getY(i)*.67,color.getZ(i)*.81);
    }
    mesh.material=paint;
    mesh.castShadow=true;
  });
  old.forEach(m=>m.dispose());
  const shadow = new T.Mesh(new T.CircleGeometry(.63,24),
    new T.MeshBasicMaterial({color:0x1c1934,transparent:true,opacity:.3,depthWrite:false}));
  shadow.rotation.x=-Math.PI/2;
  root.add(shadow);
  const mixer=new T.AnimationMixer(body);
  const actions=new Map(animations.map(c=>[c.name,mixer.clipAction(c)]));
  let current, facing=1, restart=false;
  function setFacing(dir) { facing=dir>=0?1:-1; }
  function setAnim() { restart=true; }
  function animate(dt,state={}) {
    const attack=state.hurt?null:state.attack;
    const move=state.hurt?'hit':attack==='punch'?(state.attackHand==='rear'?'cross':'jab'):
      attack==='kick'?'frontkick':attack==='uppercut'?'punch':attack==='dash'?'dash':
      attack?'blast':state.guarding?'guard':state.airborne?'jump':state.moving?'run':'idle';
    const next=actions.get(move);
    if(current!==next || restart) {
      next.reset().setEffectiveWeight(1).play();
      if(current && current!==next) next.crossFadeFrom(current,attack ? .04 : .09,false);
      current=next;
      restart=false;
    }
    const t=state.attackProgress || 0;
    const drive=attack?Math.sin(Math.PI*t)**2:0;
    next.paused=!!attack;
    if(attack) next.time=next.getClip().duration*Math.min(.999,t<.3?t*1.5:.45+(t-.3)*.55/.7);
    mixer.update(dt);
    root.rotation.y=facing*(.95+.46*drive);
    body.position.z=drive*(move==='blast' ? .12 : .53);
    body.rotation.x=attack==='uppercut'?-.36*drive:0;
    shadow.position.y=.02-root.position.y;
    shadow.scale.setScalar(state.airborne ? .65 : 1);
    paint.color.setRGB(1,state.hurt ? .45 : 1,state.hurt ? .48 : 1);
    if(state.charging) paint.color.setRGB(1.35,1.4,1.65);
  }
  animate(0);
  return {root,kind:'arena',height:height*1.63,setFacing,setAnim,animate,dispose(){
    mixer.stopAllAction();
    mixer.uncacheRoot(body);
    root.traverse(n=>n.geometry?.dispose());
    mapped.forEach(m=>{m.map.dispose();m.dispose();});
    paint.dispose();
    shadow.material.dispose();
  }};
}
