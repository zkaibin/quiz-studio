import assert from 'node:assert/strict';
import {readDriver, driverLevel, scoreDrive} from '../js/city-career.js';
const empty=readDriver(null);
assert.deepEqual(readDriver({xp:-1,peak:'x'}),empty);
assert.equal(scoreDrive(empty,{metres:0}),empty);
const a=scoreDrive(empty,{metres:1250,peak:30,finish:true,win:true});
assert.equal(a.xp,100);
const b=scoreDrive(a,{metres:5000,peak:20,mission:true});
assert.equal(driverLevel(b.xp),2);
assert.deepEqual(b,{stage:0,xp:250,peak:30,drives:2,metres:6250,missions:1,wins:1});
import {createMissionTracker} from '../js/city-progression.js';
const road=createMissionTracker('first_run');
assert.equal(road.tick(5,{travel:600,grounded:false}).progress,0);
assert(road.tick(20,{travel:500,grounded:true}).complete);
const pace=createMissionTracker('steady');
assert.equal(pace.tick(30,{grounded:true,kmh:85}).progress,0);
assert(pace.tick(25,{grounded:true,kmh:45}).complete);
assert(createMissionTracker('city_sprint').tick(90,{grounded:true,travel:1300}).failed);
const result={metres:500,peak:25,mission:true,stage:1};
const first=scoreDrive(empty,result);
assert.equal(first.xp,135);
assert.equal(scoreDrive(first,result).xp,195);
assert.equal(scoreDrive(empty,{...result,stage:2}).stage,0);
import {listMissions, jobPose} from '../js/city-progression.js';
import {coastDrive} from '../js/city-coast.js';
const jobs=listMissions().filter(m=>m.kind==='job');
assert.equal(jobs.length,3);
for(const job of jobs) for(const drive of ['left','right']){
  const tracker=createMissionTracker(job.id,drive);
  const spawn=jobPose(job,drive);
  assert(coastDrive(spawn.x,spawn.z));
  for(let i=0;i<job.target;i++){
    const stop=tracker.status().stop;
    assert(coastDrive(stop.x,stop.z));
    assert.equal(stop.x,job.stops[i][0]);
    const ctx={...stop,grounded:true,kmh:0};
    assert.equal(tracker.tick(2,{...ctx,kmh:20}).progress,i);
    assert.equal(tracker.tick(2,{...ctx,grounded:false}).progress,i);
    assert.equal(tracker.tick(0.7,ctx).progress,i);
    tracker.tick(0.1,{...ctx,z:0});
    assert.equal(tracker.tick(0.5,ctx).progress,i);
    assert.equal(tracker.tick(0.5,ctx).progress,i+1);
  }
  assert(tracker.status().complete);
  assert.equal(tracker.status().stop,null);
  if(job.timeLimit) assert(createMissionTracker(job.id,drive).tick(job.timeLimit,spawn).failed);
}
import {rivalPose} from '../js/city-progression.js';
for (const m of listMissions().filter(m=>m.kind==='event')) {
  const run=createMissionTracker(m.id);
  const ctx={grounded:true,z:-404,heading:Math.PI/2};
  assert.equal(run.tick(1,{...ctx,x:m.gates[0],z:-440}).progress,0);
  run.tick(1,{...ctx,x:m.depot});
  for(const x of m.gates) run.tick(8,{...ctx,x});
  assert(run.status().complete);
  assert(createMissionTracker(m.id).tick(100,{...ctx,x:m.depot}).failed);
  assert(createMissionTracker(m.id).tick(1,{...ctx,grounded:false}).failed);
}
assert.equal(rivalPose(36,'left').x,1700);
import {createDealer} from '../js/city-dealer.js';
const dealer=createDealer();
assert(dealer.owns('civic'));
assert(!dealer.claim('audi',1));
assert(dealer.claim('audi',2));
assert(!dealer.claim('audi',2));
assert.equal(dealer.selected,'audi');
dealer.select('other');
assert(!dealer.owns('audi'));
dealer.select();
assert(dealer.owns('audi'));
import {tune} from '../js/city-dealer.js';
dealer.customize('audi',{finish:'Satin',engine:2});
assert.equal(dealer.spec('audi').finish,'Satin');
assert.equal(tune(dealer.spec('audi'),1).upgrades.engine,1);
assert.equal(tune({engine:5},5,{engine:4,brakes:0,tires:0}).left,4);
assert.deepEqual(tune({engine:3,tires:2},4).upgrades,{engine:3,tires:1,brakes:0});
import {topRuns} from '../js/city-records.js';
import {dailyChallengeFor} from '../js/city-progression.js';
assert.deepEqual(topRuns([40,10,0,-1,15,20,18,60].map(time=>({time,car:'Test'}))).map(r=>r.time),[10,15,18,20,40]);
for(let day=1;day<=365;day++){
  const ch=dailyChallengeFor(new Date(2026,0,day));
  if(ch.kind==='race') assert.equal(ch.blurb.includes('Civic'),ch.carClass==='civic');
  if(ch.kind==='district') assert.equal(ch.blurb.includes('zero collisions'),ch.clean);
  if(ch.kind==='smash') assert(ch.smashTarget<=50);
}
