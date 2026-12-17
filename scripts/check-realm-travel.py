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
    def menu():
        p.click('#open-missions-hud')
        if not p.is_visible('#to-city'): p.click('#travel-panel summary')
    menu()
    assert p.is_disabled('#to-quay')
    p.click('#ferry')
    p.wait_for_function('JSON.parse(localStorage.realmQuestProgress).flags.visited_quay')
    menu()
    p.screenshot(path='/tmp/travel.png')
    p.click('#to-city')
    p.wait_for_function('__realmDebug.playerRoot.position.z===-2')
    menu()
    p.click('#to-quay')
    p.wait_for_function('__realmDebug.playerRoot.position.z===-80')
    assert not errors,errors
    print('Discovery, travel and return passed')
