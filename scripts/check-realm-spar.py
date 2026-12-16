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
    p.evaluate("""()=>{const {playerRoot,world}=__realmDebug;playerRoot.position.set(13,world.groundY(13,12),12)}""")
    p.wait_for_function("document.querySelector('#interact-prompt').textContent.includes('spar')")
    p.locator('#touch-interact').tap()
    p.set_default_timeout(35000)
    p.wait_for_function("window.__battleDebug?.p2 && document.querySelector('#fight-cue').textContent.includes('PUNCH')")
    p.screenshot(path='/tmp/spar.png')
    print('Started practice')
    p.locator('#battle-punch').tap()
    p.wait_for_function("document.querySelector('#fight-cue').textContent.includes('KICK')")
    p.keyboard.down('k')
    p.locator('#result-title').wait_for()
    p.keyboard.up('k')
    assert p.evaluate("JSON.parse(localStorage.realmQuestProgress).xp===15")
    assert not errors,errors
    print('Drill reward passed')
