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
    p.wait_for_timeout(2500)
    p.set_default_timeout(25000)
    for value,hour in [('day',12),('dusk',18),('night',0)]:
        p.locator('#open-missions-hud').tap()
        if not p.locator('#realm-time').is_visible():
            p.get_by_text('World settings',exact=True).tap()
        p.select_option('#realm-time',value)
        p.locator('#close-missions').tap()
        p.wait_for_function('h=>__realmDebug.world.cycle.hour===h',arg=hour,timeout=15000)
        p.wait_for_timeout(400)
        p.screenshot(path='/tmp/'+value+'.png')
        print(value,p.evaluate('__realmDebug.renderer.info.render.calls'))
    assert not errors,errors
    for value in ['rain','snow','clear']:
        p.locator('#open-missions-hud').tap()
        p.select_option('#realm-weather',value)
        p.select_option('#realm-time','day')
        p.locator('#close-missions').tap()
        p.wait_for_timeout(550)
        p.screenshot(path='/tmp/'+value+'.png')
        print(value,p.evaluate('__realmDebug.renderer.info.render.calls'))
        assert p.evaluate('__realmDebug.scene.fog.density>.012') == (value!='clear')
    assert not errors,errors
