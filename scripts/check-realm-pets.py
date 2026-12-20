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
    def choose(name):
        p.click('#open-missions-hud')
        if not p.is_visible('#companion'): p.get_by_text('Companion',exact=True).click()
        p.select_option('#companion',name)
        p.click('#close-missions')
    for name in ['Pip','Lumi','Maple','Mochi','Pebble','Boba']:
        choose(name)
        p.wait_for_function("name=>__realmDebug.world.companions.active?.name===name",arg=name)
        p.wait_for_timeout(1600)
        p.screenshot(path='/tmp/'+name+'.png')
        assert p.evaluate('JSON.parse(localStorage.realmQuestProgress).flags.pet')==name
    p.evaluate('__realmDebug.explorer.travel(0,-80)')
    p.wait_for_function('__realmDebug.world.companions.active.position.z < -75')
    p.keyboard.down('Space')
    p.wait_for_function('__realmDebug.explorer.isFlying() && __realmDebug.world.companions.active.position.y>3')
    p.screenshot(path='/tmp/pet-flight.png')
    p.keyboard.up('Space')
    choose('')
    p.wait_for_function('!__realmDebug.world.companions.active')
    assert not errors,errors
    print('All six pets, ferry relocation, flight and solo passed')
