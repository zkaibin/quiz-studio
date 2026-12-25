"""Run from repository root with Python Playwright and Chromium.

Default checks all starts. Use --profile for CPU streaming or --capture DIR for moving
camera samples for road seam, facade and parked-car inspection.
"""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from pathlib import Path
from playwright.sync_api import sync_playwright
import argparse, shutil

parser = argparse.ArgumentParser()
parser.add_argument('--capture', type=Path)
parser.add_argument('--profile', action='store_true')
parser.add_argument('--city', help='Limit geometry checks and captures to one city ID')
args = parser.parse_args()
class Handler(SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass

server = ThreadingHTTPServer(('127.0.0.1',0),Handler)
Thread(target=server.serve_forever,daemon=True).start()
AUDIT = """
    g.updateMatrixWorld(true);
    const audit=window.audit??={blocks:0,walls:0,intersections:0,coplanar:0};
    audit.blocks++;
    const lawn=g.children.find(m=>m.material===parkMat && m.position.y<0);
    const lawnBox=new THREE.Box3().setFromObject(lawn);
    if ((west && Math.abs(lawnBox.min.x-i*P)>.001) || (east && Math.abs(lawnBox.max.x-(i+1)*P)>.001) ||
        (north && Math.abs(lawnBox.min.z-j*P)>.001) || (south && Math.abs(lawnBox.max.z-(j+1)*P)>.001))
      throw Error('Lawn seam at '+i+','+j);
    const boxes=[];
    g.traverse(m=>{
      if(!m.material?.emissiveMap || m.geometry.index?.count!==24) return;
      const b=new THREE.Box3().setFromObject(m);
      audit.walls++;
      for(const o of boxes){
        const overlap=k=>Math.min(b.max[k],o.max[k])-Math.max(b.min[k],o.min[k]);
        if(overlap('y')<0.01) continue;
        if(overlap('x')>0.01&&overlap('z')>0.01) audit.intersections++;
        for(const k of ['x','z']) for(const end of ['min','max'])
          if(Math.abs(b[end][k]-o[end][k])<0.001&&overlap(k==='x'?'z':'x')>0.01) audit.coplanar++;
      }
      boxes.push(b);
    });
"""
# Run a repeatable camera path along the harbour approach. The player is
# positioned by the probe, so check traffic contacts separately in Node.
PROBE = """
window.drawProbe = () => {
  const {x,z}=player.position;
  camera.position.set(x,6,z+13);
  camera.lookAt(x,1,z-10);
  renderer.render(scene,camera);
  return renderer.info.render.calls;
};
window.sampleCity = (x,z) => {
  const start=performance.now();
  const loaded=freeCity.loaded;
  player.position.set(x,0,z);
  heading=0;
  presentFree(1/30);
  cityFlow.update(1/30,{x,z,signals:signalController});
  const ms=performance.now()-start;
  const agents=cityFlow.agents;
  const spawned=agents.filter(a=>!window.seen?.has(a));
  const near=spawned.filter(a=>Math.hypot(a.x-x,a.z-z)<300).length;
  window.seen=new Set(agents);
  return {ms,near,changed:loaded!==freeCity.loaded,count:agents.length};
};
window.cityName=()=>currentCity().id;
window.verifyParking=()=>{
  const parked=window.parkedCars.filter(c=>c.state==='parked');
  for(const c of parked){
    const d=nearestRoad(c.x,c.z,currentCity()).dist;
    if(!c.model.parent || !c.model.visible || d>13 || d<12 ||
       Math.abs(c.model.position.y-groundHeight(c.x,c.z))>.02) throw Error('Invalid parking '+c.id);
  }
  return parked.length;
};
"""
def intercept(route,needle,injection):
    res=route.fetch()
    body=res.text()
    assert needle in body
    route.fulfill(response=res,body=body.replace(needle,injection+needle,1))

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--enable-unsafe-swiftshader'])
    cities=['singapore','newyork','shanghai','tokyo','london','dubai']
    if args.city:
        if args.city not in cities or args.profile:
            parser.error('--city requires a valid city and geometry mode')
        cities=[args.city]
    for index,city in enumerate(['singapore']*2 if args.profile else cities):
        page=browser.new_page(viewport={'width':840,'height':490})
        page.set_default_timeout(90000)
        errors=[]
        page.on('pageerror',lambda e:(print(e,flush=True),errors.append(str(e))))
        page.add_init_script("localStorage.cityDrivingCity='"+city+"';const raf=requestAnimationFrame;window.requestAnimationFrame=f=>f.name==='animate'?(window.driveFrame=f,0):raf(f)")
        if not args.capture:
            page.add_init_script("for(const k of ['drawArrays','drawElements','drawElementsInstanced','drawArraysInstanced'])WebGL2RenderingContext.prototype[k]=()=>{}")
        page.route('https://**',lambda r:r.abort())
        if not args.profile:
            page.route('**/city-smash.js*',lambda r:intercept(r,'  return { addParked,','  window.parkedCars=cars;'))
            page.route('**/city-free.js*',lambda r:intercept(r,'    mergeStatics(g, chunk.ranges);',AUDIT))
        page.route('**/city-driving.js*',lambda r:intercept(r,'  window.__cityDriveDebug =',PROBE))
        page.goto('http://127.0.0.1:%d/city-driving.html'%server.server_port,wait_until='domcontentloaded')
        page.wait_for_function('!!window.__cityDriveDebug')
        page.dispatch_event('[data-mode=open]','click')
        if args.profile:
            rush=bool(index)
            page.evaluate('rush=>document.getElementById("rush-hour").checked=rush',rush)
        page.dispatch_event('#start-drive','click')
        page.wait_for_function("!document.querySelector('#pause-drive').disabled")
        assert page.evaluate("cityName()")==city
        if args.profile:
            result=page.evaluate("""()=>{
              const sample=z=>sampleCity(1816,z);
              for(let i=0;i<75;i++)sample(840);
              const rows=Array.from({length:621},(_,i)=>sample(840-i*2));
              const times=rows.map(r=>r.ms).sort((a,b)=>a-b);
              return {endDrawCalls:drawProbe(),p50:times[310],p95:times[589],worst:times.at(-1),
                changes:rows.filter(r=>r.changed).length,
                stalls:rows.filter(r=>r.ms>33).length,
                nearSpawns:rows.reduce((n,r)=>n+r.near,0),peak:Math.max(...rows.map(r=>r.count))};
            }""")
            print('rush' if rush else 'normal',result,flush=True)
            assert result['nearSpawns']==0 and result['peak']==(42 if rush else 26)
        else:
            result=page.evaluate('({...audit,parked:verifyParking()})')
            print(city,result,flush=True)
            assert result['walls'] and result['parked'] and not result['intersections'] and not result['coplanar'],result
            if args.capture:
                args.capture.mkdir(exist_ok=True,parents=True)
                for i in range(3):
                    page.evaluate('()=>{const d=__cityDriveDebug;d.setSpeed(22);d.pump(9,1/30,{render:false});window.driveFrame(performance.now()+34)}')
                    page.screenshot(path=str(args.capture/f'{city}-{i}.jpg'),timeout=90000)
        assert not errors,errors
        page.close()
    browser.close()
server.shutdown()
