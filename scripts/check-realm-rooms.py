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
    def ferry():
        p.click('#open-missions-hud')
        p.click('#ferry')
    ferry()
    p.wait_for_function('__realmDebug.playerRoot.position.z < -75')
    p.wait_for_timeout(1300)
    p.screenshot(path='/tmp/isle.png')
    def go(x,z,prompt):
        p.evaluate('([x,z])=>__realmDebug.explorer.travel(x,z)',[x,z])
        p.wait_for_function('s=>document.querySelector("#interact-prompt").textContent.includes(s)',arg=prompt)
        p.click('#touch-interact')
    for x,name in [(-4,'home'),(4,'shop')]:
        go(x,-94,'Enter')
        p.wait_for_function('__realmDebug.world.rooms.active')
        p.wait_for_timeout(900)
        p.screenshot(path='/tmp/'+name+'92.png')
        go(0,-101,'journal' if x<0 else 'goods')
        if x<0:
            p.click('#road-talk [value=next]')
        else:
            p.wait_for_selector('#shop button')
            p.click('#close-missions')
        go(0,-95,'Return')
        p.wait_for_function('!__realmDebug.world.rooms.active')
        print(name,'passed')
    assert not errors,errors
