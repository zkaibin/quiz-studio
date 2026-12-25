import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {GLTFLoader} from '../js/vendor/three/GLTFLoader.js';
import {AnimationMixer,Box3} from '../js/vendor/three/three.module.min.js';
// Node lacks a browser image decoder. Check the embedded PNG signature here;
// rendering and UVs are exercised in Chrome.
globalThis.self=globalThis;
globalThis.createImageBitmap=async blob=>{
  assert.deepEqual([...new Uint8Array(await blob.arrayBuffer(),0,8)],[137,80,78,71,13,10,26,10]);
  return {width:464,height:680,close(){}};
};
const {presets}=JSON.parse(await readFile('data/realm/avatars.json','utf8'));
const required='idle walk run jump fly jab punch cross kick frontkick roundhouse guard block hit hitreact special blast dash dawn victory'.split(' ');
for(const id of [...presets.map(p=>p.id),'pia_brook']){
  const file=presets.find(p=>p.id===id)?.visual.glb || 'assets/realm/cast/'+id+'.glb';
  const data=await readFile(file);
  const {scene,animations}=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'');
  const mixer=new AnimationMixer(scene);
  for(const name of required){
    const clip=animations.find(c=>c.name===name);
    assert(clip?.validate() && clip.duration>0,id+' '+name);
    const action=mixer.clipAction(clip).play();
    const hand=scene.getObjectByName('LElbow');
    let first, changed=false;
    for(const t of [0,.25,.46,.75]){
      action.time=t*clip.duration;
      mixer.update(0);
      scene.updateMatrixWorld(true);
      first ??= hand.matrixWorld.clone();
      changed ||= !hand.matrixWorld.equals(first);
      const box=new Box3().setFromObject(scene,true);
      assert(Number.isFinite(box.max.y)&&box.max.y>1 && box.max.y<3,id+' '+name);
      if(name==='idle')assert(Math.abs(box.min.y)<.04,id+' floating');
    }
    assert(changed,id+' '+name+' static');
    mixer.stopAllAction();
  }
  console.log(id,required.length);
}

// Exercise the actual upgrades with local files in place of browser HTTP.
const {createCombatant,disposeCombatant}=await import('../js/realm-combat.js');
const {buildPlayerDef,getBossDef,getAvatarPreset}=await import('../js/realm-roster.js');
const {Scene}=await import('../js/vendor/three/three.module.min.js');
const {loadModel}=await import('../js/realm-cast.js');
// A failed content fetch must still resolve every Chibi Arena save slot.
for (const id of ['chibi_poppy','chibi_kai','chibi_mint','son_goku','nezha']) {
  const preset=presets.find(p=>p.id===id);
  assert.ok(preset, id+' missing from avatar selection');
  const fallback=getAvatarPreset(id);
  assert.equal(fallback.id,id);
  assert.equal(fallback.visual.glb,preset.visual.glb);
  assert.equal(buildPlayerDef({presetId:id}).castId,id);
}
const originalFetch=globalThis.fetch;
globalThis.fetch=async file=>String(file.url||file).startsWith('blob:') ? originalFetch(file) : new Response(await readFile(file));
try {
  const scene=new Scene();
  for(const preset of presets){
    const player=await loadModel(buildPlayerDef({presetId:preset.id}));
    assert.equal(player.kind,'glb');
    const original=new Map();
    player.root.traverse(mesh=>{
      if (!mesh.isMesh) return;
      const {normal,surfaceKind,position,color}=mesh.geometry.attributes;
      assert.equal(normal.count,position.count);
      assert.equal(surfaceKind.count,position.count);
      assert.ok(normal.array.every(Number.isFinite));
      if(mesh.geometry.attributes.uv) {
        assert.ok(mesh.material.map, preset.id+' missing texture');
        return;
      }
      original.set(mesh,color.array.slice());
    });
    player.setPower(true);
    if(['son_goku','nezha'].includes(preset.id)){
      for(const channel of ['hair','outfit']) assert.ok([...original].some(([mesh,before])=>
        mesh.userData[channel]?.length && mesh.geometry.attributes.color.array.some((v,i)=>v!==before[i])),preset.id+' '+channel);
    }
    player.setPower(false);
    for(const [mesh,before] of original) assert.deepEqual(mesh.geometry.attributes.color.array,before);
    player.setAnim('punch');
    player.animate(.11);
    assert.equal(player.anim,'punch');
    player.animate(.3);
    player.animate(.02,{sprint:true,moving:true});
    assert.equal(player.anim,'run');
    player.setPower(true);
    player.animate(.1,{flying:true});
    assert.equal(player.anim,'fly');
    player.animate(.2,{airborne:true});
    assert.equal(player.anim,'jump');
    player.animate(.12,{horizSpeed:3,moveSpeed:.8});
    assert.equal(player.anim,'walk');
    player.animate(.05,{horizSpeed:.3,moveSpeed:.1});
    assert.equal(player.anim,'walk');
    player.animate(.15,{horizSpeed:0});
    assert.equal(player.anim,'idle');
    if (['son_goku','nezha'].includes(preset.id)) {
      assert.equal(player.url,preset.visual.glb);
      assert.ok(player.root.getObjectByName('Head').children.some(m=>m.material?.map));
      for(const pose of ['punch','hit','victory','idle']) {
        player.previewPose(pose);
        player.animate(.55,{forcePose:true});
        assert.equal(player.anim,pose);
      }
    }
    player.dispose();
  }
  for (const id of ['city_echo','forest_echo','peak_echo']){
    const c=await createCombatant({scene,def:getBossDef(id),side:'p2'});
    assert.equal(c.model.kind,'glb');
    assert.equal(c.model.root.parent,scene);
    console.log(id,c.model.url);
    disposeCombatant(c,scene);
  }
} finally {
  globalThis.fetch=originalFetch;
}

// Legacy save IDs and Motion Studio preset IDs are separate namespaces.
const {arenaCast,buildArenaModel}=await import('../js/arena-cast.js');
const {FIGHTERS,resolveFighterId}=await import('../js/arena-roster.js');
const saved={goku:'ren_kai',son_goku:'son_goku',vegeta:'kael_voss',piccolo:'orin_quill',
  frieza:'vesper_lane',android18:'mira_sol',nezha:'nezha'};
for(const [id,slug] of Object.entries(saved)){
  assert.equal(resolveFighterId(id,null),id);
  assert.equal(arenaCast[id],slug,id);
}
for(const fighter of FIGHTERS){
  const slug=arenaCast[fighter.id];
  const preset=presets.find(p=>p.id===slug);
  assert.equal(preset?.visual.glb,'assets/realm/cast/'+slug+'.glb',fighter.id);
  assert.equal((await readFile('assets/arena/'+slug+'.webp')).toString('ascii',8,12),'WEBP',fighter.id);
}
globalThis.fetch=async request=>new Response(await readFile(new URL(request)));
try {
  const [a,b]=await Promise.all([buildArenaModel(FIGHTERS[0]),buildArenaModel(FIGHTERS[0])]);
  assert.notEqual(a.root.children[0],b.root.children[0]);
  a.animate(.1,{attack:'punch',attackProgress:.4});
  assert.notEqual(a.root.rotation.y,b.root.rotation.y);
  a.dispose();
  b.animate(.1,{moving:true});
  b.dispose();
} finally { globalThis.fetch=originalFetch; }
