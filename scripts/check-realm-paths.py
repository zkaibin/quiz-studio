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
      schemaVersion:1,xp:150,flags:{skills:['strike','sun','shield']}})""")
    p.goto(base+'realm-adventure.html')
    p.click('#open-missions-welcome')
    p.get_by_text('Skill paths',exact=True).click()
    assert p.is_disabled('#skill-flare')
    for item in ['focus','pulse','flare']:
        p.click('#skill-'+item)
    p.screenshot(path='/tmp/paths.png')
    p.reload()
    p.click('#open-missions-welcome')
    p.get_by_text('Skill paths',exact=True).click()
    assert p.inner_text('#skills p').startswith('0 points')
    assert 'Learned' in p.inner_text('#skill-flare')
    assert 'Learned' in p.inner_text('#skill-sun')
    assert not errors,errors
    print('Skill prerequisites, old and new unlocks persisted')
