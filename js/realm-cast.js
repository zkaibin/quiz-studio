import {facialRig} from './realm-faces.js';
import {wardrobeRig} from './realm-wear.js?craft103';
// The GLB owns joint placement, movement and timing. World travel and damage
// stay in the simulation, so a clip can never move a player's collision body.
import * as T from './vendor/three/three.module.min.js';
import { GLTFLoader } from './vendor/three/GLTFLoader.js';

const impacts = new Set(['punch','jab','cross','kick','frontkick','roundhouse',
  'special','blast','dash','hit','hitreact','dawn']);

// The cast has rigid, unindexed joint meshes and painted colour bands. Keep
// those bands, and use the GLB dye ranges as a second, per-vertex material mask.
function prepareSurface(mesh) {
  const geometry=mesh.geometry;
  if (!geometry.attributes.normal) geometry.computeVertexNormals();
  const count=geometry.attributes.position.count;
  const mask=new Uint8Array(count);
  // Pale trousers and wrist trim can share the face palette. Limit the
  // warm fill to exposed upper-body regions before applying the dye masks.
  if (/^(Head|Chest|[LR](Arm|Elbow))$/.test(mesh.name)) mask.fill(3);
  for(const [channel,id] of [['hair',1],['outfit',2]]) {
    for(const [start,end] of mesh.userData[channel] || []) mask.fill(id,start,end);
  }
  geometry.setAttribute('surfaceKind',new T.BufferAttribute(mask,1));
}

function castMaterial(power) {
  const material=new T.MeshLambertMaterial({
    vertexColors:true,side:T.DoubleSide,toneMapped:false
  });
  material.onBeforeCompile=shader=>{
    shader.uniforms.dawnPower=power;
    shader.vertexShader='attribute float surfaceKind; varying float kind;\n'+
      shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n kind=surfaceKind;');
    shader.fragmentShader='uniform float dawnPower; varying float kind;\n'+
      shader.fragmentShader.replace('#include <opaque_fragment>',`
        // A view-space fill keeps eyes readable even with the sun behind the hero.
        vec3 eye=normalize(vViewPosition);
        vec3 fill=normalize(vec3(-.48,.68,.55));
        vec3 key=fill;
        vec3 tint=vec3(1.);
        #if NUM_DIR_LIGHTS > 0
          key=directionalLights[0].direction;
          vec3 lightColor=directionalLights[0].color;
          tint=mix(vec3(1.),lightColor/max(.01,max(lightColor.r,max(lightColor.g,lightColor.b))),.52);
        #endif
        float hair=1.-step(.5,abs(kind-1.));
        float cloth=1.-step(.5,abs(kind-2.));
        float skin=step(2.5,kind)*smoothstep(.025,.14,diffuseColor.r-diffuseColor.b);
        float facing=dot(normal,fill);
        float sunlight=dot(normal,key);
        float band=smoothstep(-.14,.12,.65*facing+.35*sunlight);
        band=mix(band,smoothstep(-.6,.38,facing),skin);
        float rim=pow(1.-clamp(dot(normal,eye),0.,1.),3.);
        vec3 shadow=mix(vec3(.56,.60,.73),vec3(.82,.65,.64),skin);
        vec3 light=mix(shadow,vec3(1.03,.99,.94),band)+.16*max(sunlight,0.);
        float sheen=smoothstep(.72,.94,dot(normal,normalize(fill+eye)));
        vec3 edge=mix(vec3(.46,.73,1.),vec3(1.,.62,.16),dawnPower);
        vec3 base=diffuseColor.rgb*light*mix(tint,vec3(1.),.55*dawnPower);
        base+=mix(vec3(.065,.075,.115),vec3(1.,.85,.35),dawnPower)*hair*sheen*.48;
        base+=sheen*(.024*cloth+.045*skin)*tint;
        outgoingLight=base+edge*rim*(.12+.14*hair+.36*dawnPower);
        #include <opaque_fragment>
      `);
  };
  return material;
}

// The Arena meshes store paint as linear RGB bytes instead of dye ranges.
// Match only deliberate palette entries, leaving eyes, trim and skin alone.
const sharedHeroes = new Set(['son_goku','nezha']);
function arenaDyes(mesh, id) {
  const colors=mesh.geometry.attributes.color;
  if (!colors) return;
  const part=mesh.parent.name==='Head' ? 'Head' : mesh.name;
  const hair=part==='Head';
  const palette=hair ? [[0x191820,1],[0x383744,1.55]] :
    id==='nezha' ? [[0xed3043,1]] :
    [[0xff900d,1],[0xffab14,1.15],[0xff8f09,1],[0xe76a08,.76]];
  const shades=new Map(palette.map(([hex,shade])=>{
    const bytes=new T.Color(hex).toArray().map(v=>Math.round(v*255));
    return [bytes[0]*65536+bytes[1]*256+bytes[2],shade];
  }));
  const ranges=[];
  let start=0,last=0;
  for(let i=0;i<=colors.count;i++){
    const j=i*3, data=colors.array;
    const shade=shades.get(data[j]*65536+data[j+1]*256+data[j+2]) || 0;
    if(shade===last) continue;
    if(last) ranges.push([start,i,last]);
    start=i; last=shade;
  }
  mesh.userData[hair?'hair':'outfit']=ranges;
}

export async function loadModel(def) {
  // Resolve the canonical preset before consulting saved palette overrides.
  const shared=sharedHeroes.has(def.castId);
  const url = def.castId ? 'assets/realm/cast/' + def.castId + '.glb' : def.visual.glb;
  if (!/^assets\/realm\/cast\/[a-z_]+\.glb$/.test(url)) throw new Error('Unknown Realm character');
  const response = await fetch(url);
  if (!response.ok) throw new Error(url + ' HTTP ' + response.status);
  const {scene:root, animations} = await new GLTFLoader().parseAsync(await response.arrayBuffer(), '');
  const visual = def.visual;
  const mixer = new T.AnimationMixer(root);
  const actions = new Map(animations.map(clip => [clip.name, mixer.clipAction(clip)]));
  const height = new T.Box3().setFromObject(root,true).max.y;
  const power={value:0};
  const paint=castMaterial(power);
  const originals=new Set();
  const giTint={value:new T.Color(visual.outfit ?? (def.castId==='nezha' ? 0xed3043 : 0xff900d))};
  const meshes = [];
  root.traverse(node => {
    if (!node.isMesh) return;
    if(shared) arenaDyes(node,def.castId);
    prepareSurface(node);
    if(node.material.map) {
      // Keep the original unlit face. Recolour only orange cloth in the
      // lower atlas, preserving the neck, blue undershirt and emblem.
      node.material.toneMapped=false;
      if(def.castId==='nezha') node.material.onBeforeCompile=shader=>{
        // Preserve the gold embroidery and skin between the red vest panels.
        shader.uniforms.vestTint=giTint;
        shader.fragmentShader='uniform vec3 vestTint;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
          #include <map_fragment>
          vec3 c=diffuseColor.rgb;
          float red=1.-smoothstep(.08,.25,c.g/max(.001,c.r));
          vec3 dyed=max(vec3(0.),c+(vestTint-vec3(.847,.03,.056))*c.r);
          diffuseColor.rgb=mix(c,dyed,red);
        `);
      };
      else node.material.onBeforeCompile=shader=>{
        shader.uniforms.giTint=giTint;
        shader.fragmentShader='uniform vec3 giTint;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
          #include <map_fragment>
          vec3 c=diffuseColor.rgb;
          float mask=step(.52,vMapUv.y)*smoothstep(.08,.25,c.r-c.g)*(1.-smoothstep(.04,.17,c.b));
          vec3 dyed=giTint*c.r+vec3(0.,c.g-.279*c.r,c.b-.004*c.r);
          diffuseColor.rgb=mix(c,max(dyed,vec3(0.)),mask);
        `);
      };
      node.castShadow=true;
      meshes.push(node);
      return;
    }
    originals.add(node.material);
    node.material=paint;
    node.castShadow = true;
    meshes.push(node);
  });
  originals.forEach(m=>m.dispose());
  function dye(channel, value) {
    if (value == null) return;
    const color = new T.Color(value);
    if(channel==='outfit') giTint.value.copy(color);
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
  const gear=wardrobeRig(root);
  gear.wear(def.gear);
  const expression=shared && facialRig(root,def.castId);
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
    if(expression) expression(name,powered,mixer.time);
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
    if(expression) expression(current.getClip().name,powered,mixer.time);
  }
  function setPower(on) {
    if (powered===on) return;
    powered=on;
    power.value=on?1:0;
    dye('hair',on ? 0xffd14a : visual.hair);
    dye('outfit',on ? visual.aura : visual.outfit);
    if (on && current.getClip().name==='idle') setAnim('dawn');
  }
  function previewPose(name) {
    mixer.stopAllAction();
    current=undefined;
    repeat=true;
    setAnim(name);
    animate(0,{forcePose:true});
  }
  return {
    previewPose,
    wear:gear.wear,
    root,height,mixer,animations,kind:'glb',url,setAnim,animate,setPower,
    get anim(){return current.getClip().name;},
    get power(){return powered;},
    setStrikeLoop(on){repeat=on;},
    setFacing(dir){root.rotation.y=dir>=0 ? 0 : Math.PI;},
    dispose(){
      mixer.stopAllAction();
      gear.clear();
      mixer.uncacheRoot(root);
      for (const mesh of meshes) mesh.geometry.dispose();
      for (const material of new Set(meshes.map(m=>m.material))) { material.map?.dispose(); material.dispose(); }
    }
  };
}
