import { CARS } from './city-cars.js';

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
