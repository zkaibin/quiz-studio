// Derive eligibility from the same permanent records used by older saves.
const medals=[
  ['guide','First steps','Meet the Realm Guide.',p=>p.completedMissions.includes('plaza_briefing')],
  ['duel','First victory','Win a campaign duel.',p=>p.wins>0 || p.completedMissions.includes('battle_city')],
  ['dojo','Sun Court master','Complete all three dojo drills.',p=>p.flags.drillRank>=3],
  ['echo','Cave explorer','Find the Echo Jewel.',p=>p.flags.echoJewel],
  ['rival','Avenue champion','Defeat both roaming rivals.',p=>p.flags.rival_city_echo && p.flags.rival_forest_echo],
  ['tailor','Master tailor','Craft both mantles.',p=>p.inventory.includes('sunset') && p.inventory.includes('breakwater')],
  ['light','Lightkeeper','Restore the Tide Vault beacon.',p=>p.flags.quayLight],
  ['fleet','Safe harbour','Defeat the Gale Captain.',p=>p.completedMissions.includes('quay_duel')]
];
export const collected=p=>medals.filter(([id])=>p.flags.medals?.[id]===true).length;
export function claim(p,id) {
  const entry=medals.find(m=>m[0]===id);
  if(!entry || p.flags.medals?.[id] || !entry[3](p)) return false;
  p.flags.medals={...p.flags.medals,[id]:true};
  return true;
}
export function renderAwards(root,p,commit) {
  const count=collected(p);
  const ready=medals.filter(([id,,,eligible])=>!p.flags.medals?.[id] && eligible(p)).length;
  root.previousElementSibling.textContent='Achievements · '+count+'/'+medals.length+(ready?' · '+ready+' ready':'');
  const label=document.createElement('p');
  label.textContent='Each medal adds 3 shop coins. '+(count>=3?'Aurora colors unlocked in Avatar.':'Collect 3 to unlock Aurora colors.');
  root.replaceChildren(label);
  for(const [id,name,goal,eligible] of medals) {
    const owned=p.flags.medals?.[id];
    const button=document.createElement('button'),heading=document.createElement('strong');
    button.id='medal-'+id;
    button.disabled=!!owned || !eligible(p);
    button.className=owned?'owned':'';
    heading.textContent=(owned?'★ ':'☆ ')+name+(owned?' · Collected':button.disabled?'':' · Claim');
    button.append(heading,goal);
    button.onclick=()=>{if(claim(p,id)) commit();};
    root.append(button);
  }
}
