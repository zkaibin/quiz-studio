import assert from 'node:assert/strict';
import {Group} from '../js/vendor/three/three.module.min.js';
import {setCity,currentCity} from '../js/city-map.js';
import {buildGridRoadGraph} from '../js/city-road-graph.js';
import {createCityFlow} from '../js/city-flow.js';
import {createSignalController} from '../js/city-signals.js';
import {lcg} from '../js/city-gfx.js';
import {coastRoad,coastPose} from '../js/city-coast.js';

for(const id of ['singapore','newyork']){
  setCity(id);
  const scene=new Group();
  const graph=buildGridRoadGraph();
  const signals=createSignalController(graph);
  const drive=currentCity().drive;
  const flow=createCityFlow({scene,rand:lcg(123)});
  const key=graph.signalIds[3];
  for(let step=0;step<800;step++){
    signals.setTime(step/10);
    const ns=signals.phaseAt(key,0);
    const ew=signals.phaseAt(key,Math.PI/2);
    assert(ns==='red'||ew==='red');
    const u=signals.crossingAt(key,0);
    if(u>0&&u<1) assert.equal(ns,'red');
  }
  for(const rushHour of [false,true]){
    flow.setGraph(graph,{coastal:true,drive,rushHour});
    flow.ensurePopulation(1200,-400);
    assert.equal(flow.agents.length,rushHour?22:14);
    assert(flow.agents.some(a=>a.patrol));
    let passing=false;
    for(let i=0;i<400;i++){
      flow.update(0.05,{x:1200,z:-400,signals});
      for(const a of flow.agents){
        assert.equal(Math.sign(a.lane)*a.dir,drive==='left'?-1:1);
        if(Math.abs(a.lane)<9) passing=true;
        assert(Math.abs(a.model.position.y-coastRoad(a.x,a.z).height)<0.15);
      }
    }
    assert(passing);
  }
  flow.setGraph(graph,{coastal:true,drive});
  flow.ensurePopulation(1400,1400);
  const lead=flow.agents[0];
  lead.t=0.3;
  for(const a of flow.agents.slice(1)) if(a.edge===lead.edge) a.t=0;
  for(let step=0;step<240;step++) flow.update(0.05,{x:1400,z:1400,signals:{phaseAt:()=>'red'}});
  assert(Math.abs((1-lead.t)*lead.edge.length-35-lead.halfLen)<0.1);
  assert.equal(lead.speed,0);
  flow.update(0.05,{x:1400,z:1400,signals:{phaseAt:()=>'green'}});
  assert(lead.speed>0);
  // A perpendicular bus reaches further across a lane than its width.
  Object.assign(lead,{heading:Math.PI/2,halfLen:4.2,halfWidth:1});
  assert.equal(flow.findCollision(lead.x+4,lead.z,0),lead);
  assert.notEqual(flow.findCollision(lead.x,lead.z+4,0),lead);

  flow.setGraph(graph,{coastal:true,drive});
  flow.ensurePopulation(1200,-400);
  const follower=flow.agents[0];
  const stopped=coastPose(follower.s+follower.dir*26,follower.lane);
  follower.speed=18;
  follower.cooldown=20;
  const player={x:stopped.x,z:stopped.z,heading:follower.heading};
  for(let n=0;n<120;n++){
    flow.update(0.05,player);
    assert.notEqual(flow.findCollision(player.x,player.z,player.heading),follower);
  }
  assert.equal(follower.speed,0);
  assert(Math.hypot(follower.x-player.x,follower.z-player.z)<12);
  const previous=new Set(flow.agents);
  flow.update(0.05,{x:1800,z:1800});
  const newcomers=flow.agents.filter(a=>!previous.has(a));
  assert(newcomers.length>0);
  assert(newcomers.every(a=>Math.hypot(a.x-1800,a.z-1800)>310));
  flow.clear();
  assert.equal(scene.children.length,0);
  flow.ensurePopulation(-6000,-6000);
  assert.equal(flow.agents.length,0);
}
console.log('Traffic cycles, stop lines, overtaking, rush hour, patrols and cleanup OK');
