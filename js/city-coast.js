// Metres in city coordinates. The grid ends at z=0. The harbour road
// joins the expressway at grade, between the viaduct and the tunnel.
export const exits = [4, 13, 26];
const smooth = t => t*t*(3-2*t);
const ramp = (x,a,b) => smooth(Math.max(0,Math.min(1,(x-a)/(b-a))));
const points = [];
function add(x,z,y=0) {
  const p = points.at(-1);
  const s = p ? p.s + Math.hypot(x-p.x,z-p.z) : 0;
  points.push({x,y,z,s});
}
for(let z=0;z>=-180;z-=10) add(560,z);
for(let i=1;i<=36;i++){
  const a=i*Math.PI/72;
  add(780-220*Math.cos(a),-180-220*Math.sin(a));
}
for(let x=790;x<=3420;x+=10) {
  const hill = Math.max(0,(x-2520)/900);
  add(x,-400-92*Math.sin(Math.PI*hill)**2,
    16*(ramp(x,940,1180)-ramp(x,1400,1660))+26*Math.sin(Math.PI*hill)**2);
}
for(let i=1;i<=36;i++){
  const a=i*Math.PI/72;
  add(3420+220*Math.sin(a),-180-220*Math.cos(a));
}
for(let z=-170;z<=0;z+=10) add(3640,z);
export const coastPath=points;
export const harbourPath=Array.from({length:41},(_,i)=>({x:1820,z:-10*i,y:0,s:10*i}));
export const coastLength=points.at(-1).s;
export function coastPose(s,lane=0) {
  let lo=0, hi=points.length-1;
  while(hi-lo>1){
    const mid=(hi+lo)>>1;
    if(points[mid].s>s) hi=mid;
    else lo=mid;
  }
  const a=points[lo], b=points[hi], d=b.s-a.s;
  const u=(b.x-a.x)/d, v=(b.z-a.z)/d;
  const t=Math.max(0,Math.min(d,s-a.s));
  return {x:a.x+t*u-v*lane,z:a.z+t*v+u*lane,y:a.y+(b.y-a.y)*t/d,
    heading:Math.atan2(u,-v),grade:(b.y-a.y)/d};
}
export function coastalStart(key,city){
  const lane=city.drive==='left'?-4:4;
  if(key==='port') return {x:1820+lane,z:-180,y:0,heading:0};
  const x={bridge:910,tunnel:2070,hills:2530}[key];
  if(x) return coastPose(points.find(p=>p.x===x).s,lane);
}

// Spatial buckets bound the work even during high-speed collision substeps.
const bins=new Map();
const bucket=(x,z)=>Math.floor(x/64)+128*Math.floor(z/64);
for(const path of [points,harbourPath]){
  path.slice(1).forEach((b,i)=>{
    const a=path[i], d=b.s-a.s, u=(b.x-a.x)/d, v=(b.z-a.z)/d;
    const segment={a,b,d,u,v,spur:path===harbourPath};
    for(let j=-1;j<=1;j++) for(let k=-1;k<=1;k++){
      const id=bucket(a.x+j*64,a.z+k*64);
      if(!bins.has(id)) bins.set(id,[]);
      bins.get(id).push(segment);
    }
  });
}
export function coastRoad(x,z){
  let road=null, best=Infinity;
  for(const {a,b,d,u,v,spur} of bins.get(bucket(x,z))||[]){
    const t=Math.max(0,Math.min(d,(x-a.x)*u+(z-a.z)*v));
    const centerX=a.x+u*t,centerZ=a.z+v*t;
    const dist=(x-centerX)**2+(z-centerZ)**2;
    if(dist>=best) continue;
    best=dist;
    road={axis:'coast',centerX,centerZ,dist:Math.sqrt(dist),heading:Math.atan2(u,-v),
      height:a.y+(b.y-a.y)*t/d,grade:(b.y-a.y)/d,s:a.s+t,spur};
  }
  return road;
}
export const inPlaza=(x,z)=>x>1740&&x<1900&&z>-398&&z< -245;
export function coastDrive(x,z){
  if(inPlaza(x,z)){
    if(x<1755&&z> -338&&z< -254 && Math.abs((z+356)%20-10)>7) return false;
    return !([1850,1870].some(px=>Math.abs(x-px)<2.4)&&Math.abs(z+305)<5);
  }
  return coastRoad(x,z)?.dist<=13.6;
}
export function coastArea(x,z,city){
  const port=inPlaza(x,z)||coastRoad(x,z)?.spur;
  const street=port?'Harbour Services':x<1660?'Skybridge':x<2180?'Beach Road':x<2490?'Cape Tunnel':'Summit Drive';
  return {district:city.name+' Coast',street,landmark:null};
}
