// The arrival point can be offset from the discovery area to avoid doors and NPCs.
export const stops=[
  {id:'city',name:'Capital plaza',x:0,z:-2},
  {id:'pier',name:'Lantern Pier',x:-32,z:49,r:14,mission:'lake_crossing'},
  {id:'hollow',name:'Echo Hollow',x:52,z:35,r:12,mission:'bell_jewel'},
  {id:'shrine',name:'Mountain shrine',x:18,z:88,r:10,mission:'mountain_ascent'},
  {id:'quay',name:'Coral Quay',x:0,z:-80,r:14,angle:0}
];

export function known(stop,p) {
  return stop.id==='city' || p.flags['visited_'+stop.id] || p.completedMissions.includes(stop.mission);
}

export function discover(p,pos) {
  for(const stop of stops) {
    if(known(stop,p)) continue;
    if(Math.hypot(pos.x-stop.x,pos.z-stop.z)<=stop.r ||
       (stop.id==='quay' && Math.hypot(pos.x,pos.z+99)<17)) {
      p.flags['visited_'+stop.id]=true;
      return stop;
    }
  }
}

export function travelList(panel,p,pos,travel) {
  const list=panel.querySelector('div');
  list.replaceChildren();
  for(const stop of stops) {
    const button=document.createElement('button');
    const distance=Math.round(Math.hypot(pos.x-stop.x,pos.z-stop.z));
    const unlocked=known(stop,p);
    button.type='button';
    button.id='to-'+stop.id;
    button.disabled=!unlocked;
    button.textContent=stop.name+' · '+(unlocked?distance+' m':'Visit to unlock');
    button.onclick=()=>travel(stop);
    list.append(button);
  }
}
