import { CARS, defaultUpgrades } from './city-cars.js';

// Career cars are local entitlements. Only the existing garage service
// can change account ownership or spend quiz points.
export const unlockLevel = car => 1 + Math.ceil(car.price / 40);
export function createDealer() {
  const profiles = new Map();
  let key, data, temporary = false;
  function select(uid) {
    key = 'city:dealer:1:' + (uid || 'guest');
    if (!profiles.has(key)) {
      let raw;
      try { raw = JSON.parse(localStorage.getItem(key)); } catch { temporary = true; }
      profiles.set(key, {
        owned: CARS.filter(c => !c.price || (Array.isArray(raw?.owned) && raw.owned.includes(c.id))).map(c=>c.id),
        specs: Object.fromEntries(CARS.map(c => [c.id, {...raw?.specs?.[c.id]}])),
        selected: raw?.selected
      });
    }
    data = profiles.get(key);
  }
  function save() {
    try { localStorage.setItem(key,JSON.stringify(data)); temporary = false; }
    catch { temporary = true; }
  }
  select();
  return {
    select,
    spec: id => data.specs[id],
    customize(id,patch) {
      Object.assign(data.specs[id],patch);
      save();
    },
    get temporary() { return temporary; },
    owns: id => data.owned.includes(id),
    get selected() { return data.selected; },
    choose(id) { data.selected = id; save(); },
    claim(id,level) {
      const car = CARS.find(c => c.id === id);
      if (!car || !(level >= unlockLevel(car)) || data.owned.includes(id)) return false;
      data.owned.push(id);
      data.selected = id;
      save();
      return true;
    }
  };
}

export const finishes = ['Gloss','Satin','Matte'];
export const alloys = {Stock:null, Graphite:0x282d35, Bronze:0xb67a46, Ice:0xb6e4ff};
export function tune(spec, level, base = defaultUpgrades()) {
  const upgrades = defaultUpgrades();
  let left = Math.min(15,level);
  for (const key of Object.keys(upgrades)) {
    const stock = base[key] || 0;
    const extra = Math.max(0,Math.min(left,5-stock,Math.floor(Number(spec[key])||0)));
    upgrades[key] = stock + extra;
    left -= extra;
  }
  return {upgrades,left};
}
export function applyFinish(model,spec) {
  const paint = model.userData.paint;
  if (spec.finish === 'Satin' || spec.finish === 'Matte') {
    const matte = spec.finish === 'Matte';
    paint.roughness = matte ? 0.84 : 0.49;
    paint.clearcoat = matte ? 0.05 : 0.4;
    paint.clearcoatRoughness = paint.roughness;
    paint.needsUpdate = true;
  }
  const tint = alloys[spec.alloy];
  if (typeof tint === 'number') for (const wheel of model.userData.wheels) {
    wheel.traverse(part => {
      if (part.material?.metalness >= 0.85) part.material.color.setHex(tint);
    });
  }
}
