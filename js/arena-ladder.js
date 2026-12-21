import { FIGHTERS } from './arena-roster.js';

const levels = ['easy', 'normal', 'hard'];
const memory = new Map();

// Each fighter has a separate checkpoint. A loss keeps the current opponent.
export function ladderFor(id) {
  const key = 'arena.ladder.v1.' + id;
  const index = FIGHTERS.findIndex(f => f.id === id);
  let saved = memory.get(key);
  if (!saved) {
    try { saved = JSON.parse(localStorage.getItem(key)); } catch { /* Session only */ }
  }
  const stage = [0,1,2].includes(saved?.stage) ? saved.stage : 0;
  const badge = saved?.badge === true;
  const rival = FIGHTERS[(index + 1 + stage * 2) % FIGHTERS.length];
  return { stage, rival, badge, difficulty: levels[stage], advance() {
    const next = {stage: (stage+1)%3, badge: badge || stage===2};
    memory.set(key, next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* Session only */ }
    return next;
  }};
}
