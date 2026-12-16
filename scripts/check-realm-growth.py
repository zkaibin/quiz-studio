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
    p.add_init_script("""if(!localStorage.realmQuestProgress) localStorage.realmQuestProgress=JSON.stringify({schemaVersion:1,xp:50,flags:{tutorialDone:true}})""")
    p.route('**/realm/missions.json*',lambda route: (p.wait_for_timeout(1200),route.continue_()),times=1)
    p.goto(base+'realm-adventure.html')
    p.get_by_text('View missions',exact=True).first.tap()
    p.get_by_text('Skill paths',exact=True).tap()
    p.locator('#skills button').first.tap()
    p.locator('#skills button').nth(1).tap()
    p.screenshot(path='/tmp/skills.png')
    assert p.evaluate('JSON.parse(localStorage.realmQuestProgress).flags.skills')==['strike','sun']
    assert not errors,errors
    print('Skills saved')
    p.wait_for_timeout(1600)
    p.get_by_text('Skill paths',exact=True).tap()
    p.get_by_text('Jun’s shop & inventory',exact=True).tap()
    p.locator('#shop button').first.tap()
    p.screenshot(path='/tmp/shop.png')
    p.reload()
    p.get_by_text('View missions',exact=True).first.tap()
    p.get_by_text('Jun’s shop & inventory',exact=True).tap()
    assert 'Equipped' in p.locator('#shop button').first.inner_text()
    assert p.locator('#shop button').nth(1).is_disabled()
    assert '5 coins' in p.locator('#shop p').inner_text()
    assert not errors,errors
    print('Purchase, balance, save and reload passed')
