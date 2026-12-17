// Local calendar days avoid a one-hour shift when daylight saving changes.
export function dayNumber(now=new Date()) {
  return Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())/86400000;
}
export function challenges(day) {
  const trip=day%2 ? ['quay','Visit Coral Quay',1]:['pier','Visit Lantern Pier',1];
  const movement=Math.floor(day/2)%2 ? ['fly','Take flight while exploring',1]:['jump','Jump three times',3];
  const trial=[
    ['cargo','Break two cargo crates',2],
    ['event','Finish a world event',1],
    ['duel','Win a duel or finish a dojo drill',1]
  ][day%3];
  return [trip,movement,trial];
}
function state(p,day) {
  if(p.flags.daily?.day!==day) p.flags.daily={day,counts:{},claimed:[]};
  return p.flags.daily;
}
export function record(p,id,day=dayNumber()) {
  const task=challenges(day).find(t=>t[0]===id);
  if(!task) return false;
  const {counts}=state(p,day);
  if(counts[id]>=task[2]) return false;
  counts[id]=(counts[id]||0)+1;
  return true;
}
export function takeReward(p,id,shownDay,today=dayNumber()) {
  if(shownDay!==today) return 0;
  const {counts,claimed}=state(p,today);
  const task=challenges(today).find(t=>t[0]===id);
  if(!task || !(counts[id]>=task[2]) || claimed.includes(id)) return 0;
  claimed.push(id);
  return claimed.length===3?30:10;
}
export function renderDaily(root,p,claim) {
  const day=dayNumber(),{counts,claimed}=state(p,day);
  const tasks=challenges(day);
  const ready=tasks.filter(([id,,goal])=>counts[id]>=goal && !claimed.includes(id));
  root.previousElementSibling.textContent='Daily challenges · '+claimed.length+'/3'+(ready.length?' · '+ready.length+' ready':'');
  const label=document.createElement('p');
  label.textContent='Resets at local midnight. '+(claimed.length===3?'All rewards claimed · 50 XP':'10 XP each + 20 XP for all three.');
  root.replaceChildren(label);
  for(const [id,text,goal] of tasks) {
    const done=claimed.includes(id),value=counts[id]||0;
    const btn=document.createElement('button'),title=document.createElement('strong');
    btn.id='daily-'+id;
    btn.disabled=done || value<goal;
    if(done) btn.className='owned';
    title.textContent=text;
    btn.append(title,done?'✓ Claimed':value<goal?value+' / '+goal:'Claim +'+(claimed.length===2?30:10)+' XP');
    btn.onclick=()=>claim(id,day);
    root.append(btn);
  }
}
