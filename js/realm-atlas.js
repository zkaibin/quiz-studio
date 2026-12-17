import {stops,known} from './realm-travel.js?atlas111';
import {sampleHeight} from './realm-world.js?quay95';

const byId=id=>document.getElementById(id);
const places=[...stops,{x:8,z:12,name:'Sun Court',id:'dojo'},{x:-9,z:16,name:'Jun’s workshop',id:'jun'},
  {x:72,z:28,name:'Forest arena',id:'forest'},{x:0,z:-107.8,name:'Tide Vault',id:'vault'}];
let terrain;
function relief() {
  if(terrain) return terrain;
  terrain=document.createElement('canvas');
  terrain.width=terrain.height=150;
  const ctx=terrain.getContext('2d');
  for(let j=0;j<150;j++) for(let i=0;i<150;i++){
    const x=2*i-150,z=150-2*j,h=sampleHeight(x,z);
    const water=h<-.9 || Math.hypot(x+32,z-42)<21;
    ctx.fillStyle=water?'#246780':h>18?'#e7e1bd':h>9?'#ada471':h>4?'#688459':h>1?'#428063':'#69a076';
    ctx.fillRect(i,j,1,1);
  }
  return terrain;
}

export function atlas(progress,pos,goal,pin,route,travel) {
  const dialog=byId('atlas'),canvas=byId('atlas-chart'),ctx=canvas.getContext('2d');
  const menu=byId('atlas-place'),jump=byId('atlas-jump');
  const X=p=>300+2*p.x,Y=p=>300-2*p.z;
  menu.replaceChildren(...places.map(p=>new Option(p.name,p.id)));
  menu.value=pin?.id||'city';
  function draw() {
    const place=places[menu.selectedIndex];
    ctx.clearRect(0,0,600,600);
    ctx.save();
    ctx.beginPath();ctx.arc(300,300,260,0,Math.PI*2);ctx.clip();
    ctx.drawImage(relief(),0,0,600,600);
    ctx.strokeStyle='#ffffff24';
    for(let i=0;i<600;i+=50){
      ctx.beginPath();ctx.moveTo(i,0);ctx.lineTo(i,600);ctx.moveTo(0,i);ctx.lineTo(600,i);ctx.stroke();
    }
    ctx.setLineDash([7,6]);ctx.lineWidth=3;ctx.strokeStyle='#fff1bb';
    ctx.beginPath();ctx.moveTo(X(pos),Y(pos));ctx.lineTo(X(place),Y(place));ctx.stroke();
    ctx.restore();
    function dot(p,r,color) {
      ctx.beginPath();ctx.arc(X(p),Y(p),r,0,Math.PI*2);
      ctx.fillStyle=color;ctx.fill();ctx.lineWidth=3;ctx.strokeStyle='#092833';ctx.stroke();
    }
    dot(place,21,'#ffab42');
    ctx.font='bold 19px sans-serif';
    for(const p of places) {
      dot(p,9,known(p,progress)?'#faffda':'#163447');
      if(p===place || ['city','pier','shrine','quay','hollow','vault'].includes(p.id)){
        ctx.textAlign=['pier','jun'].includes(p.id)?'right':'left';
        const x=X(p)+(['pier','jun'].includes(p.id)?-14:14),y=Y(p)+(p.id==='forest'?18:6);
        ctx.lineWidth=6;ctx.strokeText(p.name,x,y);
        ctx.fillStyle='#fff8da';ctx.fillText(p.name,x,y);
      }
    }
    if(goal) dot(goal,10,'#ffd25a');
    dot(pos,10,'#52dcff');
    ctx.textAlign='center';ctx.fillStyle='#ffe294';ctx.fillText('▲ N',300,26);
    jump.disabled=!stops.includes(place) || !known(place,progress);
    byId('atlas-info').textContent=Math.round(Math.hypot(pos.x-place.x,pos.z-place.z))+' m · '+
      (!stops.includes(place)?'Landmark':jump.disabled?'Visit to unlock travel':'Fast travel available');
    byId('atlas-track').onclick=()=>{dialog.close();route({...place,label:place.name});};
    jump.onclick=()=>{dialog.close();travel(place);};
  }
  canvas.onclick=e=>{
    const r=canvas.getBoundingClientRect();
    const distance=p=>Math.hypot(X(p)-(e.clientX-r.left)*600/r.width,Y(p)-(e.clientY-r.top)*600/r.height);
    menu.value=places.slice().sort((a,b)=>distance(a)-distance(b))[0].id;
    draw();
  };
  byId('atlas-reset').onclick=()=>{dialog.close();route(null);};
  byId('atlas-goal').textContent=goal?.label||'Free roam';
  menu.onchange=draw;
  draw();
  dialog.showModal();
}
