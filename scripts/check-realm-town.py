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
    p.wait_for_function("window.__realmDebug?.world?.crowd?.walkers[0].hero")
    p.click('#tutorial-skip')
    p.set_default_timeout(20000)
    p.evaluate("""()=>{
      const {playerRoot,world,explorer}=__realmDebug;
      const s=world.crowd.walkers[0].hero.root.position;
      playerRoot.position.set(s.x,world.groundY(s.x,s.z-2),s.z-2);
      explorer.setYaw(Math.PI);
    }""")
    p.wait_for_function("document.querySelector('#interact-prompt').textContent.includes('Sora')")
    p.wait_for_timeout(600)
    p.screenshot(path='/tmp/town.png')
    p.locator('#touch-interact').tap()
    p.locator('#road-talk').wait_for()
    assert p.locator('#road-name').inner_text()=='Sora'
    p.locator("#road-topic").tap()
    assert "mountain bell" in p.locator("#road-line").inner_text()
    p.screenshot(path="/tmp/topic.png")
    p.locator('#road-talk [value=next]').tap()
    assert p.evaluate('JSON.parse(localStorage.realmQuestProgress).xp')==0
    assert not errors,errors
    print('Travelling NPC and conversation passed')
