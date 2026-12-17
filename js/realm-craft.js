export const recipes=[
  {id:'sunset',name:'Sunset mantle',slot:'costume',cloth:2,brass:1,detail:'Scarlet and gold · +8 maximum HP'},
  {id:'breakwater',name:'Breakwater mantle',slot:'costume',cloth:3,brass:2,detail:'Sea blue and pearl · +16 stamina'}
];
export function salvage(p,dock) {
  const bag=p.flags.supplies??={cloth:0,brass:0};
  if(dock) bag.brass+=2;
  else bag.cloth+=2;
  return dock?'+2 brass':'+2 cloth';
}
export function craft(p,id) {
  const recipe=recipes.find(r=>r.id===id);
  if(!recipe) return false;
  if(!p.inventory.includes(id)) {
    const bag=p.flags.supplies;
    if(!bag || !(bag.cloth>=recipe.cloth && bag.brass>=recipe.brass) || p.inventory.length>=64) return false;
    bag.cloth-=recipe.cloth;
    bag.brass-=recipe.brass;
    p.inventory.push(id);
  }
  const gear=p.flags.gear??={};
  gear.costume=gear.costume===id?null:id;
  return true;
}
export function renderCraft(root,p,commit) {
  const {cloth=0,brass=0}=p.flags.supplies||{};
  const label=document.createElement('p');
  label.textContent=cloth+' cloth · '+brass+' brass. Break crates along the capital avenue for cloth and on the western dock for brass.';
  root.replaceChildren(label);
  for(const r of recipes) {
    const owned=p.inventory.includes(r.id),on=p.flags.gear?.costume===r.id;
    const btn=document.createElement('button'),title=document.createElement('strong');
    title.textContent=r.name+' · '+(on?'Remove':owned?'Equip':'Craft for '+r.cloth+' cloth + '+r.brass+' brass');
    btn.append(title,r.detail);
    btn.disabled=!owned && (cloth<r.cloth || brass<r.brass || p.inventory.length>=64);
    btn.className=on?'owned':'';
    btn.onclick=()=>{if(craft(p,r.id)) commit();};
    root.append(btn);
  }
}
