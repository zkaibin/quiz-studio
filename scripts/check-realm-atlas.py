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
    p.keyboard.press('n')
    p.wait_for_selector("#atlas:visible")
    p.keyboard.press("Escape")
    p.wait_for_selector("#mission-overlay",state="hidden")
    p.keyboard.press("n")
    p.select_option('#atlas-place','quay')
    assert p.is_disabled('#atlas-jump')
    p.screenshot(path='/tmp/atlas.png')
    p.click('#atlas-track')
    p.wait_for_function("document.querySelector('#minimap-dest-label').textContent==='Coral Quay'")
    p.click('#open-missions-hud')
    p.click('#open-atlas')
    p.select_option('#atlas-place','city')
    p.set_viewport_size({'width':844,'height':390})
    p.screenshot(path='/tmp/wideatlas.png')
    p.click('#atlas-jump')
    p.wait_for_function('__realmDebug.playerRoot.position.z===-2')
    assert not errors, errors
    print('Map tracking and unlocked travel passed')
