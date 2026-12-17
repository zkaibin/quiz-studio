"""Run with Python Playwright and Chromium. Optionally pass a deployed base URL."""
import os, threading, sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args): pass

server = ThreadingHTTPServer(('127.0.0.1',0),Quiet)
threading.Thread(target=server.serve_forever,daemon=True).start()
base = sys.argv[1] if len(sys.argv)>1 and not sys.argv[1].startswith('--') else f'http://127.0.0.1:{server.server_port}/'
with sync_playwright() as w:
    browser=w.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--enable-unsafe-swiftshader'])
    p=browser.new_page(viewport={'width':390,'height':844},has_touch=True)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.set_default_timeout(150000)
    p.goto(base+'realm-adventure.html?debug=1')
    p.click('#play-now')
    p.wait_for_function("window.__realmDebug?.hero?.kind==='glb'")
    p.click('#tutorial-skip')
    import base64
    p.on('console',lambda m:errors.append(m.text) if 'Shader Error' in m.text else None)
    p.evaluate('window.requestAnimationFrame=()=>0')
    assert p.evaluate("!!__realmDebug.scene.getObjectByName('Wind grass')?.count")
    for t in [1,3]:
        shot=p.evaluate("""t=>{
          const {renderer,camera,world,scene,playerRoot}=__realmDebug;
          camera.position.set(1.2,world.groundY(1,11)+1.1,11);
          camera.lookAt(4,world.groundY(4,16)+1.7,16);
          world.update(t,playerRoot.position);
          world.updateVisibility(camera);
          renderer.render(scene,camera);
          return renderer.domElement.toDataURL().split(',')[1]
        }""",t)
        open(f'/tmp/wind{t}.png','wb').write(base64.b64decode(shot))
    assert not errors,errors
    print('Wind frames rendered')
