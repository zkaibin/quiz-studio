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
    page.evaluate("""() => {
      window.requestAnimationFrame = () => 0;
      const {world} = __realmDebug;
      for (let z = -2; z <= 38; z += 0.25) {
        if (world.collision.overlaps(0, z, world.groundY(0,z), 0.48)) throw Error('Blocked avenue at ' + z);
      }
      for (const tree of world.collision.cylinders) {
        if (Math.abs(tree.x+32)<9 && Math.abs(tree.z-48)<4) throw Error('Tree on the dock');
      }
    }""")
    for name, width, height, eye, aim in [
        ('facade', 960, 540, [-1, 3.2, 31], [7, 5.6, 28]),
        ('roofs', 960, 540, [-11, 24, 1], [12, 11, 26]),
        ('ridge', 960, 540, [13, 6, 63], [18, 13, 83]),
        ('summit', 960, 540, [12, 21, 92], [2, 16, 104]),
        ('trees', 960, 540, [0, 2.3, 11], [-3, 3.5, 19]),
        ('avenue', 960, 540, [0, 2.45, 14], [0, 0.6, 21]),
        ('door', 960, 540, [2, 2.35, 12], [15, 2.25, 12]),
        ('inside', 960, 540, [9, 2.35, 12], [17, 2.3, 12]),
        ('side', 960, 540, [9, 2.35, 13.4], [17, 2.3, 13.4]),
        ('exit', 960, 540, [16, 2.35, 11], [7, 2.1, 12]),
        ('plaza', 1024, 576, [0, 2.62, -6.68], [0, 1.7, -2]),
        ('portrait', 390, 844, [0, 2.62, -6.68], [0, 1.7, -2]),
        ('city', 1024, 576, [-9, 15, -13], [2, 3, 8]),
        ('pier-water', 960, 540, [-44, 1.65, 49], [-32, .75, 59]),
        ('shore', 960, 540, [-24, 2.25, 47], [-31, .12, 57]),
        ('lake', 1024, 576, [-13, 6, 28], [-38, 1, 48]),
    ]:
        shot, stats = page.evaluate('''([width, height, eye, aim]) => {
          const {renderer, camera, scene, world} = __realmDebug;
          renderer.setPixelRatio(1);
          renderer.setSize(width, height, false);
          camera.aspect = width/height;
          camera.fov = 54;
          camera.position.set(...eye);
          camera.lookAt(...aim);
          camera.updateProjectionMatrix();
          world.update(0, __realmDebug.playerRoot.position);
          const frame=renderer.info.render.frame;
          world.updateVisibility(camera,renderer);
          const reflectionCalls=renderer.info.render.frame===frame ? 0 : renderer.info.render.calls;
          const reflectedFrame=renderer.info.render.frame;
          world.updateVisibility(camera,renderer);
          if(renderer.info.render.frame!==reflectedFrame) throw Error('Static reflection redrawn');
          renderer.render(scene,camera);
          return [renderer.domElement.toDataURL().split(',')[1], {...renderer.info.render,reflectionCalls}];
        }''', [width, height, eye, aim])
        (out / (name+'.png')).write_bytes(base64.b64decode(shot))
        print(name, stats)
    if '--benchmark' in sys.argv:
        for place,x,z in [('forest',58,22),('dojo',10,12)]:
            print(place,page.evaluate("""([x,z])=>{
              const {renderer,camera,scene,world,playerRoot}=__realmDebug;
              const gl=renderer.getContext(), pixel=new Uint8Array(4);
              renderer.setSize(390,844,false);
              renderer.setPixelRatio(.7);
              camera.aspect=390/844;
              camera.updateProjectionMatrix();
              const y=world.groundY(x,z);
              playerRoot.position.set(x+4,y,z);
              playerRoot.rotation.y=Math.PI/2;
              world.update(0,playerRoot.position);
              camera.position.set(x,y+2.1,z);
              camera.lookAt(x+5,y+1.15,z);
              const times=[];
              for(let i=0;i<14;i++){
                const t=performance.now();
                world.updateVisibility(camera,renderer); renderer.render(scene,camera);
                gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
                if(i>1) times.push(Math.round(performance.now()-t));
              }
              return times.sort((a,b)=>a-b);
            }""",[x,z]))
    assert not errors, errors
    browser.close()
