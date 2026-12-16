// Each step advances on contact, never just on a button press.
export const drills = [
  ['punch','kick'],
  ['guard','punch','kick'],
  ['guard','kick','punch','kick']
];
export function practice(rank) {
  const level = Math.min(rank, drills.length-1);
  const steps = drills[level];
  let index = 0, delay = 1, window = 0;
  return {
    get complete() { return index === steps.length; },
    get cue() {
      return this.complete ? 'Complete' : 'Drill ' + (level+1) + ' · ' +
        steps.map((s,i)=>i < index ? '✓' : i === index ? s.toUpperCase() : s).join(' → ');
    },
    drive(cpu, player, dt) {
      const dx = player.x - cpu.x;
      const far = Math.abs(dx)>1.65;
      cpu.input.left = far && dx<0;
      cpu.input.right = far && dx>0;
      cpu.input.punch = false;
      if (index && (window-=dt)<=0) index=0;
      if (steps[index]==='guard' && !far && (delay-=dt)<=0) {
        cpu.input.punch = true;
        delay = level===2 ? 1 : 1.6;
      }
    },
    contact(hit, guarding) {
      const move = hit.victim==='p1' ? guarding ? 'guard' : 'miss' : hit.id;
      if (move===steps[index]) {
        index++;
        window = level===2 ? 1.6 : 2.6;
      } else if (move!==steps[index-1] || !index) index=0;
    }
  };
}
