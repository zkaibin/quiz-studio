// Each score has a root frequency, beat length and two answering phrases.
const scores={
  town:[294,.42,[0,4,7,11,9,7,4,null,2,4,9,7,2,null,0,null]],
  grove:[330,.51,[0,3,7,null,10,7,5,3,0,null,5,7,12,null,10,7]],
  coast:[262,.48,[7,9,12,null,14,12,9,7,4,2,0,null,2,4,7,null]],
  ridge:[220,.64,[0,7,null,12,14,10,null,7,5,null,3,2,0,null,7,null]],
  cave:[196,.75,[0,null,7,null,3,null,14,12,10,null,null,7,3,null,2,null]]
};
export function region(world,p,biome) {
  if(world.rooms.vault || (world.cave.inside(p.x,p.z) && p.y<world.hollow.y+5)) return 'cave';
  if(world.rooms.active) return 'town';
  if(Math.hypot(p.x+32,p.z-48)<24 || Math.hypot(p.x,p.z+99)<30 || ['lake','sea','beach'].includes(biome)) return 'coast';
  if(biome==='mountain') return 'ridge';
  return Math.hypot(p.x,p.z-14)<29 || biome==='city'?'town':'grove';
}

export function createScore(ctx,master) {
  const music=ctx.createGain(),air=ctx.createGain(),output=ctx.createGain();
  music.connect(output);
  air.connect(output);
  output.connect(master);
  output.gain.value=0;
  const buffer=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate);
  const data=buffer.getChannelData(0);
  for(let i=0;i<data.length;i++) data[i]=Math.random()*2-1;
  const filter=ctx.createBiquadFilter();
  filter.type='lowpass';
  filter.Q.value=.4;
  filter.connect(air);
  let next=0,beat=0,place,source,active=false,settings='';
  function note(bus,time,freq,length,level,end=freq) {
    const osc=ctx.createOscillator(),env=ctx.createGain();
    osc.frequency.setValueAtTime(freq,time);
    osc.frequency.exponentialRampToValueAtTime(end,time+length);
    env.gain.setValueAtTime(0,time);
    env.gain.linearRampToValueAtTime(level,time+.035);
    env.gain.exponentialRampToValueAtTime(.0001,time+length);
    osc.connect(env).connect(bus);
    osc.start(time);
    osc.stop(time+length+.01);
  }
  function pause() {
    if(!active) return;
    active=false;
    output.gain.setTargetAtTime(0,ctx.currentTime,.06);
    source?.stop(ctx.currentTime+.4);
    source=null;
  }
  function update(area,rain,flags) {
    const now=ctx.currentTime;
    if(document.hidden || (!flags.music && !flags.ambience)) return pause();
    const config=[area,flags.music,flags.ambience,Math.round(rain*10)].join('/');
    if(!active || config!==settings) {
      if(!active || place!==area) {beat=0;next=now+.04;}
      active=true;
      settings=config;
      place=area;
      output.gain.setTargetAtTime(1,now,.2);
      music.gain.setTargetAtTime(flags.music/100,now,.07);
      air.gain.setTargetAtTime(flags.ambience/100,now,.07);
      filter.frequency.setTargetAtTime(180+rain*3700+(area==='coast'?710:area==='ridge'?350:0),now,.55);
      if(!source) {
        source=ctx.createBufferSource();
        source.buffer=buffer;
        source.loop=true;
        source.connect(filter);
        source.start();
      }
    }
    const [root,tempo,phrase]=scores[place];
    next=Math.max(next,now);
    while(next<now+.48) {
      const step=beat++%phrase.length,semi=phrase[step];
      if(flags.music) {
        if(semi!==null) note(music,next,root*2**(semi/12),tempo*2.3,.29);
        if(step%4===0) note(music,next,root*(step===12?.375:.5),tempo*4,.2);
      }
      if(flags.ambience) {
        if(place==='grove' && step===5 && rain<.2) {
          note(air,next,1240,.16,.09,2100);
          note(air,next+.21,1720,.18,.07,1360);
        }
        if(place==='cave' && step%7===0) note(air,next,520,.42,.14,870);
        const swell=place==='coast'?.6+.45*Math.sin(beat*.55):.29;
        if(source) source.playbackRate.setTargetAtTime(.92+swell*.12,next,.3);
        filter.detune.setTargetAtTime(800*swell,next,.45);
      }
      next+=tempo;
    }
  }
  return {update,pause,get area(){return active?place:null;},output};
}
