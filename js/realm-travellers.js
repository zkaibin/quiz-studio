import {loadModel} from './realm-cast.js?shade66';

// Walk the open avenues, stopping to look at the player or rest at each end.
import {getBossDef} from './realm-roster.js?tide77';
const routes=[
  ['Sora','ember',-1.7,10,-1.7,23,'Jun tests new targets at Sun Court. Look for the red awning across the plaza.'],
  ['Tao','grove',1.7,29,1.7,14,'I follow the gold arrow to Pia. Press V to face it when the avenue bends.'],
  ['Nori','nova',-38,48,-26,48,'The keeper walks under the lanterns at the end of the pier. Bring her a target from Jun.']
];
const stories={
  Sora:['Plaza watch','What did you hear?', 'On quiet nights I can hear the mountain bell all the way from here. Once it stopped, and every boat stayed out until dawn.'],
  Tao:['Gate watch','Any flying tips?', 'I follow the avenue above the rooftops, then look down for the gold compass. It always brings me home.'],
  Nori:['Dock watch','What lives in the lake?', 'Watch the water beside the dock. The silver bellies flash first, then the orange tails slip under.']
};
export function createTravellers(root,groundY) {
  const walkers=routes.map(([name,castId,x,z,endX,endZ,line])=>{
    const length=Math.hypot(endX-x,endZ-z);
    const [post,question,answer]=stories[name];
    return {post,question,answer,name,castId,line,x,z,length,dx:(endX-x)/length,dz:(endZ-z)/length,step:0};
  });
  for(const [bossId,x,z,length] of [['city_echo',-1.55,27,8],['forest_echo',1.45,6,6]]) {
    const def=getBossDef(bossId);
    walkers.push({name:def.name.split(', ').pop(),bossId,def,x,z,dx:0,dz:1,length,step:0});
  }
  let last;
  const crowd={walkers,near:null,update(t,p,hour){
    const dt=Math.max(0,Math.min(.1,t-(last??t)));
    last=t;
    crowd.near=null;
    if(!p) return;
    for(const w of walkers) {
      // Walk to a post at dusk and return at dawn, without teleporting.
      const night=!w.bossId && (hour<6 || hour>=19);
      const morning=!w.bossId && hour>=6 && hour<9;
      const nightPost=w.name==='Tao'?w.length:0;
      const target=night?nightPost:morning?w.length-nightPost:w.returning?0:w.length;
      const at=w.step;
      const forward=target>at;
      w.activity=night?w.post:morning?'Morning rounds':'Afternoon stroll';
      const x=w.x+w.dx*at,z=w.z+w.dz*at;
      const dist=Math.hypot(x-p.x,z-p.z);
      if (!w.loading && dist<38) {
        w.loading=true;
        loadModel(w.def || {castId:w.castId,visual:{}}).then(hero=>{
          w.hero=hero;
          if(w.bossId) hero.setPower?.(true);
          hero.root.visible=false;
          hero.root.traverse(o=>o.castShadow=false);
          root.add(hero.root);
        }).catch(err=>console.warn('Traveller unavailable',err));
      }
      const y=groundY(x,z);
      const near=dist<2.65 && Math.abs(p.y-y)<2;
      const moving=!near && target!==at && t>=(w.restUntil??0);
      if(moving) w.step+=Math.sign(target-at)*Math.min(Math.abs(target-at),dt*1.35);
      if(!night && !morning && at===target) {
        w.returning=target===w.length;
        w.restUntil=t+2;
      }
      if (!w.hero) continue;
      const model=w.hero.root;
      model.visible=dist<38;
      if (!model.visible) continue;
      if (near && (!crowd.near || !w.bossId)) crowd.near=w;
      model.position.set(x,y,z);
      model.rotation.y=near ? Math.atan2(p.x-x,p.z-z) : Math.atan2(w.dx,w.dz)+(forward?0:Math.PI);
      w.hero.animate(dt,{moving,moveSpeed:.7});
    }
  }};
  return crowd;
}
