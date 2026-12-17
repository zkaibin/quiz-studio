"""Run with Python Playwright and Chromium. Only the loopback server is used for the game."""
import os, threading, sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args): pass

server = ThreadingHTTPServer(('127.0.0.1',0),Quiet)
threading.Thread(target=server.serve_forever,daemon=True).start()

with sync_playwright() as w:
    browser=w.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--enable-unsafe-swiftshader'])
    p=browser.new_page(viewport={'width':390,'height':844},has_touch=True)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.set_default_timeout(150000)
    from pathlib import Path
    import base64
    out=Path(sys.argv[1])
    out.mkdir(exist_ok=True,parents=True)
    p.on('console',lambda msg:errors.append(msg.text) if msg.type=='error' and 'WebGL' in msg.text else None)
    p.goto(f'http://127.0.0.1:{server.server_port}/realm-adventure.html')
    for biome,boss in [('city','city_echo'),('forest','forest_echo'),('mountain','peak_echo')]:
        shots=p.evaluate("""async ([biome,boss])=>{
          const T=await import('./js/vendor/three/three.module.min.js');
          const {createBattleStage,createCombatant}=await import('./js/realm-combat.js');
          const {buildPlayerDef,getBossDef}=await import('./js/realm-roster.js');
          const scene=new T.Scene(), renderer=new T.WebGLRenderer({antialias:true});
          renderer.shadowMap.enabled=true;
          renderer.toneMapping=T.ACESFilmicToneMapping;
          const stage=createBattleStage(scene,biome);
          const a=await createCombatant({scene,def:buildPlayerDef({presetId:'ren_kai'}),side:'p1'});
          const b=await createCombatant({scene,def:getBossDef(boss),side:'p2'});
          const results=[];
          for(const [w,h,span] of [[960,540,3],[390,844,2.1],[390,844,9]]) {
            const camera=new T.PerspectiveCamera(42,w/h,.1,120);
            camera.position.set(0,3.5,Math.max(8,(span+2.4)/(camera.aspect*.72)));
            camera.lookAt(0,1.3,0);
            a.model.root.position.x=-span/2; b.model.root.position.x=span/2;
            stage.update(0,camera.position.z);
            renderer.setSize(w,h);
            renderer.render(scene,camera);
            results.push([renderer.domElement.toDataURL().split(',')[1],renderer.info.render.calls]);
          }
          stage.dispose(); renderer.dispose();
          return results;
        }""",[biome,boss])
        for name,(image,calls) in zip(['wide','phone','start'],shots):
            (out/(biome+'-'+name+'.png')).write_bytes(base64.b64decode(image))
        print(biome,[s[1] for s in shots])
    assert not errors,errors
