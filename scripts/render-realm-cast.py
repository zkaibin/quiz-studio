"""Capture repeatable in-game views with Python Playwright and local Chromium."""
import base64
import os
from pathlib import Path
import sys
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


out = Path(sys.argv[1])
out.mkdir(exist_ok=True, parents=True)
server = ThreadingHTTPServer(('127.0.0.1', 0), Quiet)
threading.Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM', '/usr/bin/chromium'),
                                args=['--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width': 390, 'height': 844})
    page.set_default_timeout(120000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' and
            ('WebGL' in msg.text or 'Realm frame error' in msg.text) else None)
    page.goto(f'http://127.0.0.1:{server.server_port}/realm-adventure.html?debug=1')
    page.click('#play-now')
    page.wait_for_function('window.__realmDebug?.hero?.kind==="glb" && __realmDebug.world.markers.guide.userData.guideAvatar')
    page.on('console',lambda msg: print(msg.text[:800]) if msg.type=='error' else None)
    pictures=page.evaluate("""()=>{
      window.requestAnimationFrame=()=>0;
      const {renderer,scene,camera,world,hero,playerRoot}=__realmDebug;
      renderer.setPixelRatio(1);
      renderer.setSize(440,540,false);
      camera.aspect=440/540;
      camera.fov=32;
      camera.updateProjectionMatrix();
      playerRoot.rotation.set(0,.36,0);
      hero.root.rotation.set(0,0,0);
      hero.mixer.setTime(.28);
      const p=playerRoot.position;
      const results={};
      for(const mode of ['day','night','dawn']){
        world.cycle.mode=mode==='day'?'day':'night';
        world.weather.mode='clear';
        world.update(0,p);
        camera.position.set(p.x,p.y+1.21,p.z+hero.height*1.99);
        camera.lookAt(p.x,p.y+hero.height*.51,p.z);
        if(mode==='dawn') hero.setPower(true);
        world.updateVisibility(camera,renderer);
        renderer.render(scene,camera);
        results[mode]=renderer.domElement.toDataURL().split(',')[1];
      }
      return results;
    }""")
    for mode,shot in pictures.items():
        (out/(mode+'.png')).write_bytes(base64.b64decode(shot))
    assert not errors,errors
