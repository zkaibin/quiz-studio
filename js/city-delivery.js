import {PITCH, avenueX, streetZ, nearestRoad} from './city-map.js';
import {landmarkName} from './city-routes.js';

// Depot, collection point, optional scenic checkpoint, delivery address.
const itineraries = {
  singapore: ['merlion','esplanade','supertrees','mbs'],
  newyork: ['wtc','flatiron','timessq','empire'],
  shanghai: ['bund','pearl','swfc','shtower'],
  tokyo: ['tocho','shibuya','kaminarimon','tokyotower'],
  london: ['bigben','londoneye','stpauls','shard'],
  dubai: ['emirates','museum','dubaiframe','burj']
};

// Pull into the outer lane on the landmark side of each street.
function address(city,id) {
  const {i,j,face}=city.landmarks.find(site=>site.id===id);
  const northSouth=face==='W'||face==='E';
  const side=face==='W'||face==='N'?1:-1;
  let x=(i+.5)*PITCH, z=(j+.5)*PITCH;
  if(northSouth) x=avenueX(i+Number(face==='E'),z,city)+side*8;
  else z=streetZ(j+Number(face==='S'),x,city)+side*8;
  const road=nearestRoad(x,z,city);
  const reverse=(side<0)!==(city.drive==='left');
  return {x,z,y:0,heading:road.heading+(reverse?Math.PI:0),name:landmarkName(id)};
}

export function deliveryRoute(city,scenic) {
  const [base,collect,via,drop]=itineraries[city.id];
  return (scenic?[base,collect,via,drop]:[base,collect,drop]).map(id=>address(city,id));
}

export function deliveryBest(uid,cityId,missionId,time=Infinity) {
  const key=['city','courier',uid||'guest',cityId,missionId].join(':');
  try {
    const old=Number(localStorage.getItem(key));
    if(old>0 && old<=time) return old;
    if(Number.isFinite(time) && time>0) localStorage.setItem(key,String(time));
  } catch { /* Storage can be unavailable in private browsing. */ }
  return time;
}
