/**
 * Living traffic on a road graph for open / real city modes.
 * Agents path along edges, gap-keep, and recycle outside a player bubble.
 */
import {coastRoad,coastLength,coastPose} from './city-coast.js';
import {equipTraffic} from './city-traffic-lights.js';
import { buildVehicle, disposeVehicle, VEHICLE_TYPES } from './city-vehicles.js';
import {
  nearestGraphNode,
  pickForwardEdge,
  pointOnEdge
} from './city-road-graph.js';

const TYPE_WEIGHTS = Object.entries(VEHICLE_TYPES).map(([id, t]) => [id, t.weight || 1]);

function pickWeighted(rand, list) {
  const total = list.reduce((s, [, w]) => s + w, 0);
  let r = rand() * total;
  for (const [item, w] of list) {
    r -= w;
    if (r <= 0) return item;
  }
  return list[0][0];
}

function wrapDelta(d, size) {
  if (!size) return d;
  let v = d;
  if (Math.abs(v) > size * 0.5) v -= size * Math.round(v / size);
  return v;
}

function wrapCoord(v, size) {
  if (!size) return v;
  return ((v % size) + size) % size;
}

export function createCityFlow({ scene, rand = Math.random }) {
  const agents = [];
  let graph = null;
  let nodeIds=[];
  let driveSide = 'left';
  let wrapSize = 0;
  let active = false;
  const BUBBLE = 520;
  let coast=false, rush=false, time=0, serial=0;
  let siren=Infinity;
  const targets=()=>rush?42:26;
  function vehicle(type,patrol){
    const colors=VEHICLE_TYPES[type].colors;
    const model=buildVehicle(type,patrol?0xf6f8fb:colors[Math.floor(rand()*colors.length)]);
    const lights=equipTraffic(model,patrol);
    lights(false,0,time);
    scene.add(model);
    return {model,lights,patrol};
  }

  function laneOffset() {
    // Left-hand: drive on the left of centre (negative lateral in our +right convention).
    const mag = 3.6 + rand() * 1.4;
    return driveSide === 'left' ? -mag : mag;
  }

  let seeded=false;
  function clear() {
    seeded=false;
    for (const a of agents) {
      scene.remove(a.model);
      disposeVehicle(a.model);
    }
    agents.length = 0;
  }

  function setGraph(next, { drive = 'left', wrap = 0, coastal=false, rushHour=false } = {}) {
    clear();
    graph = next;
    nodeIds=graph?[...graph.nodes.keys()]:[];
    serial=0;
    coast=coastal;
    rush=rushHour;
    driveSide = drive || 'left';
    wrapSize = wrap || 0;
    active = !!(graph && graph.nodes.size > 4);
  }

  function setActive(on) {
    active = !!on && !!graph;
    if (!active) {
      for (const a of agents) a.model.visible = false;
    }
  }

  function spawnNear(px, pz) {
    if (!graph) return null;
    // Prefer a random node inside the bubble.
    const ids = nodeIds;
    let node = null;
    for (let attempt = 0; attempt < 12; attempt++) {
      const cand = graph.nodes.get(ids[Math.floor(rand() * ids.length)]);
      if (!cand?.edges?.length) continue;
      let dx = cand.x - px;
      let dz = cand.z - pz;
      dx = wrapDelta(dx, wrapSize);
      dz = wrapDelta(dz, wrapSize);
      const d = Math.hypot(dx, dz);
      if (d > 60 && d < BUBBLE) { node = cand; break; }
    }
    if (!node) node = nearestGraphNode(graph, px + (rand() - 0.5) * 200, pz + (rand() - 0.5) * 200, BUBBLE);
    if (!node?.edges?.length) return null;

    const edge = pickForwardEdge(node, rand() * Math.PI * 2, rand);
    if (!edge) return null;
    const patrol=serial%17===5;
    const type = patrol?'sedan':pickWeighted(rand, TYPE_WEIGHTS);
    const info = VEHICLE_TYPES[type];

    const cruise = (info.speed?.[0] || 12) + rand() * ((info.speed?.[1] || 18) - (info.speed?.[0] || 12));
    const t = rand() * 0.7;
    const lane = laneOffset();
    const pose = pointOnEdge(graph, edge, t, lane);
    if(Math.hypot(px-pose.x,pz-pose.z)>BUBBLE || Math.hypot(px-pose.x,pz-pose.z)<(seeded?315:30) ||
       agents.some(o=>Math.hypot(o.x-pose.x,o.z-pose.z)<13)) return null;
    serial++;
    const {model,lights}=vehicle(type,patrol);
    model.position.set(pose.x, 0, pose.z);
    model.rotation.y = -pose.heading;
    const agent = {
      model,lights,patrol,
      type,
      edge,
      t,
      lane,
      cruise: cruise * (rush?0.62:0.85),
      speed: cruise * 0.7,
      heading: pose.heading,
      x: pose.x,
      z: pose.z,
      halfLen: model.userData.halfLen || 2.2,
      halfWidth: model.userData.halfWidth || 0.9,
      cooldown: 0,
      wait: 0,
      kind: 'flow'
    };
    agents.push(agent);
    return agent;
  }

  function ensurePopulation(px, pz) {
    if (!active || !graph) return;
    const road=coast&&pz<0?coastRoad(px,pz):null;
    const highway=road&&!road.spur&&road.dist<45;
    const count=highway?(rush?22:14):0;
    // A player can fly over water or start outside the graph. Always bound retries.
    // Keep a small highway reserve while leaving a full downtown bubble.
    const cap=targets()+(highway?Math.min(6,count):0);
    const missing=cap-agents.length;
    if(missing<=0) return;
    let needed=count;
    if(highway) for(const a of agents) if(a.highway) needed--;
    if(needed<=0&&coast&&pz<=-260) return;
    for(let tries=0;tries<Math.min(60,missing*3)&&agents.length<cap;tries++){
      if(needed>0){
        if(spawnCoast(road.s,px,pz)) needed--;
      }else if(!coast||pz> -260) spawnNear(px,pz);
      else break;
    }
  }

  function spawnCoast(origin,px,pz){
    const s=origin+(rand()-0.5)*900;
    const dir=rand()<0.5?-1:1;
    if(s<12||s>coastLength-12||Math.abs(origin-s)<(seeded?315:38)||
       agents.some(o=>o.highway&&o.dir===dir&&Math.abs(o.s-s)<26)) return false;
    // Along-road distance overestimates separation on the headland bends.
    if(seeded){
      const point=coastPose(s,0);
      if(Math.hypot(px-point.x,pz-point.z)<335) return false;
    }
    const patrol=serial++%14===3;
    const type=patrol?'sedan':pickWeighted(rand,TYPE_WEIGHTS);
    const fleet=vehicle(type,patrol);
    const cruise=(patrol?37:VEHICLE_TYPES[type].speed[0]+rand()*9)*(rush?1:1.27);
    const side=(driveSide==='left'?-1:1)*dir;
    const lane=side*10;
    const a={...fleet,type,s,dir,side,highway:true,lane,goal:lane,cruise,speed:cruise,
      cooldown:0,turn:0,halfLen:fleet.model.userData.halfLen,halfWidth:fleet.model.userData.halfWidth};
    placeCoast(a);
    agents.push(a);
    return true;
  }

  function placeCoast(a){
    const p=coastPose(a.s,a.lane);
    a.x=p.x; a.z=p.z;
    a.heading=p.heading+(a.dir<0?Math.PI:0);
    a.model.position.set(p.x,p.y,p.z);
    a.model.rotation.set(Math.atan(p.grade*a.dir),-a.heading,0,'YXZ');
  }

  function advanceCoast(a,dt){
    let ahead=Infinity, leader=null;
    const other=a.side*(Math.abs(a.goal)>7?4:10);
    let clear=true;
    for(const b of agents){
      if(!b.highway||b===a||b.dir!==a.dir) continue;
      const gap=(b.s-a.s)*a.dir;
      const inLane=lane=>Math.abs(b.goal-lane)<3||Math.abs(b.lane-lane)<3;
      if(inLane(other)&&gap> -24&&gap<34) clear=false;
      if((inLane(a.goal)||inLane(a.lane))&&gap>0&&gap<ahead){
        ahead=gap; leader=b;
      }
    }
    a.cooldown=Math.max(0,a.cooldown-dt);
    const pass=leader&&ahead<54&&leader.speed<a.cruise-2;
    if(clear&&!a.cooldown&&a.goal===a.lane&&(Math.abs(a.goal)>7?pass:!pass)){
      a.goal=other;
      a.turn=0.55;
      a.cooldown=4;
    }
    const turn=Math.sign(a.goal-a.lane);
    a.turn=Math.max(0,a.turn-dt);
    if(!a.turn) a.lane+=turn*Math.min(Math.abs(a.goal-a.lane),dt*3.5);
    let target=leader?Math.min(a.cruise,Math.max(0,leader.speed+(ahead-12-a.speed*0.6)*0.7)):a.cruise;
    target=Math.min(target,a.limit);
    a.lights(target<a.speed-0.5,turn*a.dir,time);
    a.speed+=Math.max(-9*dt,Math.min(4*dt,target-a.speed));
    a.s+=a.dir*Math.min(a.speed*dt,Math.max(0,ahead-10));
    placeCoast(a);
  }

  function recycleFar(px, pz) {
    for (let i = agents.length - 1; i >= 0; i--) {
      const a = agents[i];
      let dx = a.x - px;
      let dz = a.z - pz;
      dx = wrapDelta(dx, wrapSize);
      dz = wrapDelta(dz, wrapSize);
      if(a.highway&&(a.s<=0||a.s>=coastLength)){
        const i=a.s<=0?4:26;
        const edge=graph.nodes.get(i+',0')?.edges.find(e=>e.to===i+',1');
        if(edge) Object.assign(a,{highway:false,edge,t:0,lane:laneOffset(),wait:0,cruise:16});
      }
      if (Math.hypot(dx, dz) > BUBBLE + 80) {
        scene.remove(a.model);
        disposeVehicle(a.model);
        agents.splice(i, 1);
      }
    }
    ensurePopulation(px, pz);
    seeded=true;
  }

  function gapAhead(agent) {
    let best = Infinity;
    for (const o of agents) {
      if (o === agent) continue;
      if (o.edge?.id !== agent.edge?.id) continue;
      const dt = o.t - agent.t;
      if (dt > 0.002 && dt < best) best = dt;
    }
    if (best === Infinity) return 40;
    return best * (agent.edge?.length || 40);
  }

  function advanceAgent(a, delta, signals) {
    a.cooldown = Math.max(0, a.cooldown - delta);
    a.wait = Math.max(0, a.wait - delta);
    const gap = gapAhead(a);
    let target = Math.min(a.cruise,a.limit);
    if (gap < 24) target = Math.min(target, Math.max(0, (gap - 9) * 1.1));
    if (gap < 5) target = 0;

    // Commit once across the stop line. Keep the zebra crossing clear.
    const remaining=(1-a.t)*a.edge.length;
    const line=(coast?35:Math.min(9,a.edge.length*0.2))+a.halfLen;
    const light=signals?.phaseAt(a.edge.to,a.edge.heading);
    const stopping=remaining>=line-0.01&&(light==='red'||light==='amber');
    if(stopping) target=Math.min(target,Math.sqrt(10*Math.max(0,remaining-line)));
    if (a.wait > 0) target = 0;

    a.lights(target<a.speed-0.2||a.speed<0.4,0,time);
    a.speed += Math.sign(target - a.speed) * Math.min(Math.abs(target - a.speed), 6 * delta);
    const move=Math.min(a.speed*delta,Math.max(0,gap-a.halfLen-5));
    const dist=stopping?Math.min(move,Math.max(0,remaining-line)):move;
    if(dist<move) a.speed=0;
    const len = Math.max(4, a.edge.length);
    a.t += dist / len;

    while (a.t >= 1) {
      a.t -= 1;
      const node = graph.nodes.get(a.edge.to);
      if (!node) { a.t = 0.5; break; }
      const next = pickForwardEdge(node, a.heading, rand, a.edge.from);
      if (!next) break;
      a.edge = next;
    }

    const pose = pointOnEdge(graph, a.edge, a.t, a.lane);
    // Follow the offset lane through corners without jumping across the junction.
    const dx=wrapDelta(pose.x-a.x,wrapSize), dz=wrapDelta(pose.z-a.z,wrapSize);
    const step=Math.min(1,dist*1.35/(Math.hypot(dx,dz)||1));
    a.x=wrapCoord(a.x+dx*step,wrapSize);
    a.z=wrapCoord(a.z+dz*step,wrapSize);
    const turn=pose.heading-a.heading;
    a.heading+=Math.atan2(Math.sin(turn),Math.cos(turn))*Math.min(1,dist/3);
    a.model.visible = true;
    a.model.position.set(a.x, 0, a.z);
    a.model.rotation.y = -a.heading;
  }

  // Test the two axes of each oriented vehicle footprint.
  function overlaps(a,dx,dz,h,len,width){
    if(Math.abs(dx)>12||Math.abs(dz)>12) return false;
    const c=Math.abs(Math.cos(h-a.heading)), s=Math.abs(Math.sin(h-a.heading));
    return Math.abs(dx*Math.sin(h)-dz*Math.cos(h)) < len+c*a.halfLen+s*a.halfWidth &&
      Math.abs(dx*Math.cos(h)+dz*Math.sin(h)) < width+s*a.halfLen+c*a.halfWidth &&
      Math.abs(dx*Math.sin(a.heading)-dz*Math.cos(a.heading)) < a.halfLen+c*len+s*width &&
      Math.abs(dx*Math.cos(a.heading)+dz*Math.sin(a.heading)) < a.halfWidth+s*len+c*width;
  }

  function findCollision(px,pz,h,len=2.3,width=0.95){
    return agents.find(a=>a.model.visible && overlaps(a,wrapDelta(px-a.x,wrapSize),
      wrapDelta(pz-a.z,wrapSize),h,len,width)) || null;
  }

  function update(delta,{x=0,z=0,signals=null,heading,halfLen=2.3,halfWidth=0.95}={}){
    if (!active || !graph) return;
    recycleFar(x,z);
    time+=delta;
    siren=Infinity;
    for(const a of agents){
      const dx=wrapDelta(x-a.x,wrapSize), dz=wrapDelta(z-a.z,wrapSize);
      const near=Number.isFinite(heading)&&Math.abs(dx)<100&&Math.abs(dz)<100;
      a.limit=Infinity;
      if(near){
        const ahead=dx*Math.sin(a.heading)-dz*Math.cos(a.heading);
        const side=Math.abs(dx*Math.cos(a.heading)+dz*Math.sin(a.heading));
        const c=Math.abs(Math.cos(heading-a.heading)), s=Math.abs(Math.sin(heading-a.heading));
        if(ahead>0&&side<a.halfWidth+c*halfWidth+s*halfLen+0.1){
          a.limit=Math.sqrt(12*Math.max(0,ahead-a.halfLen-c*halfLen-s*halfWidth-2));
        }
      }
      const prev=near&&Math.hypot(dx,dz)<16?
        {x:a.x,z:a.z,heading:a.heading,s:a.s,t:a.t,edge:a.edge,lane:a.lane}:null;
      if(a.highway) advanceCoast(a,delta);
      else advanceAgent(a,delta,signals);
      if(prev&&overlaps(a,wrapDelta(x-a.x,wrapSize),wrapDelta(z-a.z,wrapSize),heading,halfLen,halfWidth)){
        Object.assign(a,prev);
        a.speed=0;
        if(a.highway) placeCoast(a);
        else {
          a.model.position.set(a.x,0,a.z);
          a.model.rotation.y=-a.heading;
        }
        a.lights(true,0,time);
      }
      if(a.patrol) siren=Math.min(siren,Math.hypot(a.x-x,a.z-z));
    }
  }

  return {
    get patrolDistance(){ return siren; },
    get agents() { return agents; },
    get ready() { return active && !!graph; },
    setGraph,
    setActive,
    clear,
    update,
    findCollision,

    ensurePopulation
  };
}
