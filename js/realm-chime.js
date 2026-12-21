// Checkpoint 3 is the receipt for the one-time reward.
export const chimeStops = [
  {x:0,z:12,label:'Plaza arch',action:'Read the ribbon',
    clue:'A gold ribbon hangs from the plaza arch.',
    line:'Someone tied a torn ribbon around the arch. A trail of brass filings leads west, toward the path to Jun’s workshop.'},
  {x:-6,z:12,label:'Workshop path',action:'Inspect the brass',
    clue:'Look for brass filings west of the arch.',
    line:'The brass pieces fit together into a tiny bell. A note inside reads “Ring at the Sun Court gate to call the guardian.”'},
  {x:6,z:12,label:'Sun Court gate',action:'Challenge the guardian',
    clue:'Take the bell east to the dojo entrance.'}
];
export function chimeStep(flags) {
  return [1,2,3].includes(flags.chimeStep) ? flags.chimeStep : 0;
}
export function advanceChime(flags, step, won=false) {
  if (!flags.chimeTracking || chimeStep(flags)!==step || !chimeStops[step] || (step===2 && !won)) return 0;
  flags.chimeStep=step+1;
  if (step<2) return 0;
  flags.chimeTracking=false;
  return 40;
}
