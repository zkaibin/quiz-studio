export const skills = [
  ['strike','Iron fist','Punch and kick deal 15% more damage.'],
  ['sun','Solar Dawn','Press G or Dawn for 6s of +30% damage. Recharges in 18s.','strike'],
  ['shield','Stone guard','Block 86% of incoming damage.'],
  ['counter','Reversal','Block, then strike within 2s for +50% damage.','shield']
];
export function learned(p) {
  const list = Array.isArray(p.flags.skills) ? p.flags.skills : [];
  return skills.filter(([id,,,parent])=>list.includes(id) && (!parent || list.includes(parent))).map(([id])=>id);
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
  for (const [id,name,detail,parent] of skills) {
    const button=document.createElement('button');
    const own=learned(p);
    const locked=parent && !own.includes(parent);
    button.disabled=!!locked || !points(p) || own.includes(id);
    button.className=own.includes(id)?'owned':'';
    const title=document.createElement('strong');
    title.textContent=(parent?'  › ':'')+name+' · '+(own.includes(id)?'Learned':locked?'Locked':'1 point');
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
    c.sunCooldown=18;
  }
  c.dawnHeld=!!c.input.dawn;
}
export function damageFactor(c,id) {
  return (c.skills?.includes('strike') && ['punch','kick'].includes(id) ? 1.15 : 1)
    * (c.sunTime ? (c.skills?.includes('sun')?1.3:1.15) : 1) * (c.counterTime ? 1.5 : 1);
}
