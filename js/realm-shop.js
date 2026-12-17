import {collected} from './realm-awards.js';
import {recipes} from './realm-craft.js';
export const goods = [
  {id:'sash', name:'Cedar sash',slot:'belt',price:5, effect:'+12 starting and maximum HP'},
  {id:'cord', name:'River cord',slot:'belt',price:9, effect:'+25 starting and maximum stamina'},
  {id:'bead', name:'Jade bead',slot:'charm',price:10, effect:'+5 stamina recovery per second'},
  {id:'seal', name:'Sun seal',slot:'charm',price:15, effect:'+10% damage on blasts'}
];
export const coins = p=>Math.max(0,Math.floor(p.xp/5)+3*collected(p)-(p.flags.spentCoins||0));
export const equipped = p=>[...goods,...recipes].filter(g=>p.inventory.includes(g.id) && p.flags.gear?.[g.slot]===g.id).map(g=>g.id);

export function trade(p,id) {
  const item=goods.find(g=>g.id===id);
  if (!item) return false;
  if (!p.inventory.includes(id)) {
    if (coins(p)<item.price || p.inventory.length>=64) return false;
    p.flags.spentCoins=(p.flags.spentCoins||0)+item.price;
    p.inventory.push(id);
  }
  const gear=p.flags.gear??={};
  gear[item.slot]=gear[item.slot]===id ? null : id;
  return true;
}
export function applyGear(c,gear) {
  if(gear.includes('sunset')) c.hp=c.maxHp+=8;
  if(gear.includes('breakwater')) c.stamina=c.maxStamina+=16;
  if (gear.includes('sash')) c.hp=c.maxHp+=12;
  if (gear.includes('cord')) c.stamina=c.maxStamina+=25;
  c.recovery=gear.includes('bead') ? 17 : 12;
  c.blastBonus=gear.includes('seal') ? 1.1 : 1;
}
export function renderShop(root,p,commit) {
  root.replaceChildren();
  const label=document.createElement('p');
  label.textContent=coins(p)+' coins · 1 per 5 XP · Equip one belt and one charm for duels.';
  root.append(label);
  for (const item of goods) {
    const {id,name,price,slot,effect}=item;
    const owned=p.inventory.includes(id);
    const on=equipped(p).includes(id);
    const button=document.createElement('button');
    const title=document.createElement('strong');
    title.textContent=name+' · '+slot+' · '+(on?'Equipped · Remove':owned?'Equip':'Buy & equip · '+price+' coins');
    button.append(title,effect);
    button.disabled=!owned && coins(p)<price;
    button.className=on?'owned':'';
    button.onclick=()=>{ if (trade(p,id)) commit(); };
    root.append(button);
  }
}
