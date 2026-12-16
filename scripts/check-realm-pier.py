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
    p.add_init_script("""localStorage.realmQuestProgress=JSON.stringify({schemaVersion:1,xp:20,flags:{tutorialDone:true,targetTest:'done'}})""")
    p.goto(base+'realm-adventure.html?debug=1')
    p.click('#play-now')
    p.wait_for_function("window.__realmDebug?.world?.pier?.keeper.children.length")
    p.set_default_timeout(30000)
    p.locator('#open-missions-hud').tap()
    p.locator('#pier-route').tap()
    p.wait_for_function("document.querySelector('#waypoint-name').textContent==='Western dock'")
    p.evaluate("""()=>{
      const {playerRoot,world,explorer}=__realmDebug;
      playerRoot.position.set(-32,world.groundY(-32,49),49);
      explorer.setYaw(Math.PI);
    }""")
    p.wait_for_timeout(900)
    p.screenshot(path='/tmp/pier.png')
    p.keyboard.down('w')
    p.wait_for_function('__realmDebug.playerRoot.position.z>57')
    p.keyboard.up('w')
    p.wait_for_function("document.querySelector('#interact-prompt').textContent.includes('Lian')")
    p.screenshot(path='/tmp/keeper.png')
    for _ in range(2):
        p.locator('#touch-interact').tap()
        p.locator('#lian-talk [value=next]').tap()
        p.wait_for_function("document.querySelector('#waypoint-name').textContent==='Realm Guide'")
    assert p.evaluate("JSON.parse(localStorage.realmQuestProgress).xp") == 50
    assert not errors,errors
    print('Pier approach, delivery, repeat visit and restored campaign passed')
