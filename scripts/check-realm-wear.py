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
    p.add_init_script("""if(!localStorage.realmQuestProgress) localStorage.realmQuestProgress=JSON.stringify({schemaVersion:1,xp:125,inventory:["cord","bead"],flags:{gear:{belt:"cord",charm:"bead"}}})""")
    p.goto(base+'realm-adventure.html?debug=1')
    p.click('#enter-avatar')
    p.click('#wardrobe summary')
    p.click('#palettes button:nth-child(3)')
    p.click('.look-slot:first-child button:last-child')
    p.screenshot(path='/tmp/looks.png')
    p.reload()
    p.click('#enter-avatar')
    p.click('#wardrobe summary')
    p.click('.look-slot:first-child button:first-child')
    assert p.input_value('#outfit-color')=='#9442af'
    p.click('#preview-avatar')
    p.wait_for_selector('#preview-play:enabled')
    p.screenshot(path='/tmp/gear102.png')
    assert not errors,errors
    print('Saved look survived reload and preview')
