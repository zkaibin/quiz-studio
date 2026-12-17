import assert from 'node:assert/strict';
import {Group} from '../js/vendor/three/three.module.min.js';
import {setCity,currentCity} from '../js/city-map.js';
import {buildGridRoadGraph} from '../js/city-road-graph.js';
import {createCityFlow} from '../js/city-flow.js';
import {createSignalController} from '../js/city-signals.js';
import {lcg} from '../js/city-gfx.js';
import {coastRoad} from '../js/city-coast.js';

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
  flow.clear();
  assert.equal(scene.children.length,0);
  flow.ensurePopulation(-6000,-6000);
  assert.equal(flow.agents.length,0);
}
console.log('Traffic cycles, stop lines, overtaking, rush hour, patrols and cleanup OK');
