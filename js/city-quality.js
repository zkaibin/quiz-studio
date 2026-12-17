import {createResolutionController} from './city-drive-response.js';

export const profiles = {
  auto: {title:'Automatic',cap:1.6},
  eco: {title:'Battery saver',cap:0.85},
  balanced: {title:'Balanced',cap:1.15},
  high: {title:'High detail',cap:2}
};

export function setupQuality(renderer, world, surfaces) {
  const mobile=matchMedia('(pointer: coarse)').matches;
  const menus=[];
  let controller, selected;
  function apply(key) {
    selected=key;
    const profile=profiles[key];
    const light=key==='eco';
    const ratio=Math.min(devicePixelRatio||1,profile.cap);
    controller=createResolutionController(ratio,mobile,profile.cap);
    renderer.setPixelRatio(controller.ratio);
    renderer.domElement.style.width=renderer.domElement.style.height='100%';
    world.detail.value=light?0:1;
    const shadow=world.sun.shadow;
    const side=light?512:key==='balanced'||(mobile&&key==='auto')?1024:2048;
    if(shadow.mapSize.width!==side){
      shadow.mapSize.set(side,side);
      shadow.map?.dispose();
      shadow.map=null;
      shadow.needsUpdate=true;
    }
    for(const mat of surfaces) {
      mat.map.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),light?1:key==='high'?12:4);
      mat.map.needsUpdate=true;
    }
    for (const menu of menus) menu.value=key;
  }
  for(const slot of document.querySelectorAll('.graphics-choice')){
    const select=document.createElement('select');
    for(const [value,preset] of Object.entries(profiles)) select.add(new Option(preset.title,value));
    select.onchange=()=>{
      apply(select.value);
      try { localStorage.setItem('cityQuality',select.value); } catch {}
    };
    menus.push(select);
    slot.append(select);
  }
  let saved;
  try { saved=localStorage.getItem('cityQuality'); } catch {}
  apply(Object.hasOwn(profiles,saved)?saved:'auto');
  return {
    get reflections() { return selected==='high'; },
    sample(ms) {
      const next=controller.sample(ms);
      if (next!==null) renderer.setPixelRatio(next);
      return next;
    }
  };
}
