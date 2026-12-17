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
    p.add_init_script("""if(!localStorage.realmQuestProgress) localStorage.realmQuestProgress=JSON.stringify({
      schemaVersion:1,xp:100,completedMissions:['plaza_briefing','battle_city'],flags:{echoJewel:true}})""")
    p.goto(base+'realm-adventure.html?debug=1')
    p.click('#open-missions-welcome')
    p.click('#award-panel summary')
    for badge in ['guide','duel','echo']:
        p.click('#medal-'+badge)
    p.screenshot(path="/tmp/medals.png")
    p.get_by_text("Jun’s shop & inventory",exact=True).click()
    assert p.inner_text('#shop p').startswith('29 coins')
    p.reload()
    p.click('#enter-avatar')
    p.click('#wardrobe summary')
    p.get_by_text('Aurora',exact=True).click()
    assert p.input_value('#hair-color')=='#8ef9c3'
    assert not errors,errors
    print('Three rewards, coin balance and Aurora verified')
