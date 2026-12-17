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
    go(0,-107.8,'Vault')
    p.wait_for_function('__realmDebug.world.rooms.vault')
    p.screenshot(path='/tmp/vault.png')
    go(-1,-101,'first seal')
    def press(i):
        p.locator('#seal [type=button]').nth(i).click()
    press(2)
    assert 'reset' in p.inner_text('#seal-hint')
    for i in range(3): press(i)
    p.wait_for_function('JSON.parse(localStorage.realmQuestProgress).flags.quayGate')
    go(0,-111,'beacon')
    p.screenshot(path='/tmp/lamps.png')
    press(0)
    press(1)
    p.wait_for_function('JSON.parse(localStorage.realmQuestProgress).flags.quayLight')
    assert p.evaluate('JSON.parse(localStorage.realmQuestProgress).xp')==40
    go(0,-95,'Return')
    assert not errors, errors
    print('Gate, beacon and exit passed')
