// Measure in CSS pixels, independently of rendering resolution and frame rate.
export function playGesture(start, respond, surface=window) {
  const listeners=new AbortController();
  const options={capture:true,signal:listeners.signal};
  let far=0,kind='tap';
  const hold=setTimeout(()=>finish('hug'),600);
  function cancel() {
    clearTimeout(hold);
    listeners.abort();
  }
  function finish(action) {
    cancel();
    respond(action);
  }
  function move(e) {
    if(e.pointerId!==start.pointerId) return;
    const x=e.clientX-start.clientX, y=e.clientY-start.clientY;
    const distance=Math.hypot(x,y);
    if(distance>12) clearTimeout(hold);
    if(kind==='tickle') return;
    if(far>=30 && distance<far-20) kind='tickle';
    else if(distance>=20 && distance>=far) kind=y<-32 && -y>Math.abs(x) ? 'leap':'stroke';
    far=Math.max(distance,far);
  }
  surface.addEventListener('pointermove',move,options);
  surface.addEventListener('pointerup',e=>{
    if(e.pointerId!==start.pointerId) return;
    move(e);
    finish(kind);
  },options);
  for(const type of ['pointercancel','lostpointercapture','pointerdown','blur','pagehide'])
    surface.addEventListener(type,cancel,options);
  return cancel;
}

const replies={
  hug:['I can hear your heartbeat.','Five more minutes?','My favorite place is right here.'],
  stroke:['A little behind the ears…','Ooh, that’s the spot!','My turn to pet you!'],
  tickle:['Hee hee! That tickles!','Mercy! My cheeks hurt!','I challenge you to a wiggle-off!'],
  leap:['Catch me!','Did you see that jump?','Next stop, the moon!']
};
const tricks={
  Pip:'My tail is a rocket!', Lumi:'One small hop for bunnykind!',
  Maple:'Look! A flying red panda!', Mochi:'Cats always land on their paws!',
  Pebble:'Who says penguins can’t fly?', Boba:'Pop! Up like a bubble!'
};
export function playReply(name,action,index) {
  if(action==='leap' && index%4===0) return tricks[name];
  const lines=replies[action];
  return lines[index%lines.length];
}

// Shape each pet's own call into a hum, trill, rising whistle or soft coo.
export function playNotes(notes,action) {
  const pitch=notes[0][0];
  switch(action) {
    case 'hug': return [[pitch*.55,-35,.42],[pitch*.41,-24,.44]];
    case 'stroke': return [[pitch*.8,105,.19],[pitch,-150,.29]];
    case 'tickle': return [1,1.3,1.1,1.45].map(scale=>[pitch*scale,115,.09]);
    case 'leap': return [[pitch*.7,pitch*.6,.15],[pitch*1.3,230,.14],[pitch*1.6,-200,.24]];
    default: return notes;
  }
}
