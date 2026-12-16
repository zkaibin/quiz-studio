// The GLB owns joint placement, movement and timing. World travel and damage
// stay in the simulation, so a clip can never move a player's collision body.
import * as T from './vendor/three/three.module.min.js';
import { GLTFLoader } from './vendor/three/GLTFLoader.js';

const impacts = new Set(['punch','jab','cross','kick','frontkick','roundhouse',
  'special','blast','dash','hit','hitreact','dawn']);

export async function loadModel(def) {
  // Resolve the canonical preset before consulting saved palette overrides.
  const url = def.castId ? 'assets/realm/cast/' + def.castId + '.glb' : def.visual.glb;
  if (!/^assets\/realm\/cast\/[a-z_]+\.glb$/.test(url)) throw new Error('Unknown Realm character');
  const response = await fetch(url);
  if (!response.ok) throw new Error(url + ' HTTP ' + response.status);
  const {scene:root, animations} = await new GLTFLoader().parseAsync(await response.arrayBuffer(), '');
  const visual = def.visual;
  const mixer = new T.AnimationMixer(root);
  const actions = new Map(animations.map(clip => [clip.name, mixer.clipAction(clip)]));
  const height = new T.Box3().setFromObject(root,true).max.y;
  const meshes = [];
  root.traverse(node => {
    if (!node.isMesh) return;
    node.castShadow = true;
    meshes.push(node);
  });
  function dye(channel, value) {
    if (value == null) return;
    const color = new T.Color(value);
    for (const mesh of meshes) {
      const ranges = mesh.userData[channel];
      if (!ranges?.length) continue;
      const colors = mesh.geometry.attributes.color;
      for (const [start,end,shade] of ranges) {
        const c = color.clone().multiplyScalar(shade);
        for (let i=start; i<end; i++) colors.setXYZ(i,Math.min(1,c.r),Math.min(1,c.g),Math.min(1,c.b));
      }
      colors.needsUpdate = true;
    }
  }
  dye('outfit',visual.outfit);
  dye('hair',visual.hair);
  let current, powered=false, repeat=false;
  function setAnim(name) {
    const next = actions.get(name);
    if (!next || (current===next && !impacts.has(name))) return;
    const once = impacts.has(name) && !repeat;
    next.reset().setLoop(once ? T.LoopOnce : T.LoopRepeat,once ? 1 : Infinity);
    // Keep the planted foot in phase when crossing the walk/run threshold.
    const previous = current?.getClip();
    if ((name==='walk' && previous?.name==='run') || (name==='run' && previous?.name==='walk')) {
      next.time = (current.time / previous.duration % 1) * next.getClip().duration;
    }
    next.clampWhenFinished = once;
    next.setEffectiveWeight(1).play();
    if (current && current!==next) {
      const flight = name==='fly' || previous.name==='fly';
      next.crossFadeFrom(current,once ? .045 : flight ? .18 : .105,false);
    }
    current=next;
  }
  setAnim('idle');
  function animate(dt,state={}) {
    const name=current.getClip().name;
    if (!state.forcePose && name!=='victory' && !(impacts.has(name) && current.isRunning())) {
      const inStride = name==='walk' || name==='run';
      const moving = state.horizSpeed == null ? state.moving : state.horizSpeed > (inStride ? .22 : .4);
      setAnim(state.flying ? 'fly' : state.airborne ? 'jump' : state.guarding ? 'guard'
        : moving ? (state.sprint ? 'run' : 'walk') : 'idle');
    }
    if (state.moveSpeed != null && ['walk','run'].includes(current.getClip().name)) {
      const cadence = Math.max(0.35, Math.min(1, state.moveSpeed));
      current.timeScale += (cadence-current.timeScale) * (1-Math.exp(-16*dt));
    }
    mixer.update(dt);
  }
  function setPower(on) {
    if (powered===on) return;
    powered=on;
    dye('hair',on ? 0xffd14a : visual.hair);
    dye('outfit',on ? visual.aura : visual.outfit);
    if (on && current.getClip().name==='idle') setAnim('dawn');
  }
  return {
    root,height,mixer,animations,kind:'glb',url,setAnim,animate,setPower,
    get anim(){return current.getClip().name;},
    get power(){return powered;},
    setStrikeLoop(on){repeat=on;},
    setFacing(dir){root.rotation.y=dir>=0 ? 0 : Math.PI;},
    dispose(){
      mixer.stopAllAction();
      mixer.uncacheRoot(root);
      for (const mesh of meshes) mesh.geometry.dispose();
      for (const material of new Set(meshes.map(m=>m.material))) material.dispose();
    }
  };
}
