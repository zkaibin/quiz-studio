export const skills = [
  ['strike','Iron fist','Punch and kick deal 15% more damage.'],
  ['sun','Solar Dawn','Press G or Dawn for 6s of +30% damage. Recharges in 18s.','strike'],
  ['solstice','Solstice','Dawn recharges in 14s instead of 18s.','sun'],
  ['shield','Stone guard','Block 86% of incoming damage.'],
  ['counter','Reversal','Block, then strike within 2s for +50% damage.','shield'],
  ['anchor','Anchor','Halve the pushback from guarded hits.','counter'],
  ['glide','Glide','Use one-third less stamina while flying in duels.'],
  ['talon','Sky talon','Airborne kicks deal 20% more damage.','glide'],
  ['wind','Tailwind','Start each duel with 20 extra maximum stamina.','talon'],
  ['focus','Focus','Blast costs 20 stamina instead of 28.'],
  ['pulse','Twin pulse','Blast recharges in 1.4s instead of 1.8s.','focus'],
  ['flare','Star flare','Blasts deal 15% more damage.','pulse']
];
const paths={strike:'Attack',shield:'Defense',glide:'Flight',focus:'Energy'};
export function learned(p) {
  const list = Array.isArray(p.flags.skills) ? p.flags.skills : [];
  const owned=[];
  for(const [id,,,parent] of skills) {
    if(list.includes(id) && (!parent || owned.includes(parent))) owned.push(id);
  }
  return owned;
}
export const points = p => Math.max(0,Math.floor(p.xp/25)-learned(p).length);
export function unlock(p,id) {
  const skill = skills.find(s=>s[0]===id);
  const own=learned(p);
  if (!skill || !points(p) || own.includes(id) || (skill[3] && !own.includes(skill[3]))) return false;
  p.flags.skills=[...own,id];
  return true;
}
export function renderSkills(root,p,commit) {
  root.replaceChildren();
  const label=document.createElement('p');
  label.textContent=points(p)+' points · Earn one per 25 XP · Shared by all avatars';
  root.append(label);
  const own=learned(p);
  for (const [id,name,detail,parent] of skills) {
    if(!parent) {
      const heading=document.createElement('h3');
      heading.textContent=paths[id];
      root.append(heading);
    }
    const button=document.createElement('button');
    button.id='skill-'+id;
    const locked=parent && !own.includes(parent);
    button.disabled=!!locked || !points(p) || own.includes(id);
    button.className=own.includes(id)?'owned':'';
    const title=document.createElement('strong');
    title.textContent=(parent?'  › ':'')+name+' · '+(own.includes(id)?'Learned':locked?'Needs '+skills.find(s=>s[0]===parent)[1]:'1 point');
    button.append(title,detail);
    button.onclick=()=>{ if(unlock(p,id)) commit(); };
    root.append(button);
  }
}

export function powerTick(c,dt) {
  c.counterTime=Math.max(0,(c.counterTime||0)-dt);
  c.sunTime=Math.max(0,(c.sunTime||0)-dt);
  c.sunCooldown=Math.max(0,(c.sunCooldown||0)-dt);
  if (c.input.dawn && !c.dawnHeld && !c.sunCooldown && !c.stun) {
    c.sunTime=c.skills?.includes('sun')?6:4;
    c.sunCooldown=c.skills?.includes('solstice')?14:18;
  }
  c.dawnHeld=!!c.input.dawn;
}
export function damageFactor(c,id) {
  return (c.skills?.includes('strike') && ['punch','kick'].includes(id) ? 1.15 : 1)
    * (id==='kick' && c.airborne && c.skills?.includes('talon')?1.2:1)
    * (id==='special' && c.skills?.includes('flare')?1.15:1)
    * (c.sunTime ? (c.skills?.includes('sun')?1.3:1.15) : 1) * (c.counterTime ? 1.5 : 1);
}
