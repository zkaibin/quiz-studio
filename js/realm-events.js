import * as T from './vendor/three/three.module.min.js';

// Keep every route on the open lane, clear of houses and interaction triggers.
const routes=[
  [[0,6],[0,13],[0,22],[0,30]],
  [[-38,48],[-33,48],[-28,48],[-32,54]],
  [[0,-85],[0,-91],[0,-99],[0,-105]]
];
const distance=(p,q)=>Math.hypot(p.x-q[0],p.z-q[1]);
const nearby=p=>routes.find(path=>path.some(point=>distance(p,point)<12));
export function encounters(world,hud,toast,win) {
  const group=new T.Group();
  group.name='World event';
  world.root.add(group);
  const outline=new T.Shape();
  for(let i=0;i<10;i++) {
    const angle=i*Math.PI/5,r=i%2?.25:.55;
    const x=Math.sin(angle)*r,y=Math.cos(angle)*r;
    if(!i) outline.moveTo(x,y); else outline.lineTo(x,y);
  }
  outline.closePath();
  const star=new T.ExtrudeGeometry(outline,{depth:.1,bevelSize:.025,bevelThickness:.03,bevelSegments:1});
  const spirit=new T.IcosahedronGeometry(.43,1);
  const ring=new T.TorusGeometry(.84,.055,6,28).rotateX(Math.PI/2);
  const light=new T.MeshBasicMaterial({color:0xffdb56});
  const edge=new T.MeshBasicMaterial({color:0xfffada});
  const nodes=Array.from({length:3},()=>{
    const item=new T.Group();
    item.add(new T.Mesh(star,light),new T.Mesh(ring,edge));
    group.add(item);
    return item;
  });
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let route,elapsed=0,delay=35,chase,score,cooldown=0;
  function stop() {
    route=null;
    group.visible=false;
    hud.hidden=true;
    cooldown=60;
    delay=90+Math.random()*60;
  }
  function start(p) {
    const path=nearby(p);
    if(route || !path || world.rooms.active) return;
    route=path.slice();
    if(distance(p,path[0])<distance(p,path.at(-1))) route.reverse();
    score=elapsed=0;
    chase=Math.random()<.5;
    light.color.setHex(chase?0x41ffff:0xffdb56);
    nodes.forEach((n,i)=>{
      n.children[0].geometry=chase?spirit:star;
      n.visible=!chase || !i;
      const [x,z]=route[i];
      n.position.set(x,world.groundY(x,z)+1,z);
    });
    toast(chase?'Catch the wandering spirit · +10 XP':'Collect three golden stars · +15 XP');
  }
  function update(dt,p,disabled) {
    group.visible=false;
    hud.hidden=true;
    if(disabled) {
      if(route) stop();
      return;
    }
    if(world.rooms.active || document.hidden) return;
    cooldown=Math.max(0,cooldown-dt);
    if(!route && (delay-=dt)<=0) start(p);
    if(!route) return;
    elapsed+=dt;
    if(elapsed>=60 || !route.some(q=>distance(p,q)<36)) return stop();
    group.visible=true;
    let nearest=Infinity;
    for(const [i,n] of nodes.entries()) {
      if(!n.visible) continue;
      if(chase) {
        const phase=elapsed*.32;
        const j=Math.floor(phase)%route.length;
        const [x,z]=route[j], [u,v]=route[(j+1)%route.length];
        n.position.x=x+(u-x)*(phase%1);
        n.position.z=z+(v-z)*(phase%1);
      }
      const {x,z}=n.position;
      const y=world.groundY(x,z);
      n.position.y=y+1+(reduced.matches?0:.14*Math.sin(3*elapsed+i));
      n.children[1].position.y=y+.09-n.position.y;
      n.children[0].rotation.y=reduced.matches?0:.52*Math.sin(elapsed*2);
      const d=Math.hypot(p.x-x,p.z-z,p.y-y);
      if(d<1.75) {
        n.visible=false;
        if(++score===(chase?1:3)) {
          stop();
          win(chase?10:15);
          return;
        }
      } else nearest=Math.min(nearest,d);
    }
    if(!Number.isFinite(nearest)) nearest=Math.min(...nodes.filter(n=>n.visible).map(n=>p.distanceTo(n.position)));
    hud.hidden=false;
    hud.textContent=(chase?'Spirit':'Stars '+score+'/3')+' · '+Math.ceil(nearest)+'m · '+Math.ceil(60-elapsed)+'s';
  }
  function menu(button,p) {
    const available=nearby(p) && !world.rooms.active;
    button.disabled=!route && (!available || cooldown>0);
    button.textContent=route?'End current event':!available?'Find events at the capital, dock or quay':cooldown>0?'Next event in '+Math.ceil(cooldown)+'s':'Start a random event';
  }
  return {update,menu,toggle(p){if(route) stop();else start(p);}};
}
