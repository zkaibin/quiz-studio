"""Run with Python Playwright and Chromium. Only the loopback server is used for the game."""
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
    p.on('pageerror',lambda e:print(e))
    p.goto(base+'realm-adventure.html?debug=1')
    p.click('#play-now')
    p.wait_for_function("window.__realmDebug?.hero?.kind==='glb'")
    p.click('#tutorial-skip')
    p.set_default_timeout(30000)
    p.evaluate("""()=>{
      const {world,playerRoot,explorer}=__realmDebug;
      playerRoot.position.set(52,world.groundY(52,34),34);
      explorer.setYaw(Math.PI);
    }""")
    p.wait_for_timeout(1800)
    p.screenshot(path='/tmp/cave-door.png')
    p.keyboard.down('w')
    p.wait_for_function('__realmDebug.playerRoot.position.z>44')
    p.keyboard.up('w')
    p.wait_for_function("document.querySelector('#interact-prompt').textContent.includes('crystal')")
    p.wait_for_timeout(650)
    p.screenshot(path='/tmp/cave.png')
    p.locator('#touch-interact').tap()
    p.locator('#road-talk [value=next]').tap()
    p.wait_for_function('__realmDebug.world.hollow.opened')
    p.locator('#touch-interact').tap()
    p.keyboard.down('s')
    p.wait_for_function('__realmDebug.playerRoot.position.z<37')
    p.keyboard.up('s')
    assert p.evaluate("JSON.parse(localStorage.realmQuestProgress).xp===25")
    assert not errors,errors
    print('Cave, reward and exit passed')
