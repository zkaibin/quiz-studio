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
    p.evaluate("""async()=>{
      const src=document.querySelector('script[src*="realm-adventure.js"]').src;
      const version=new URL(src).searchParams.get('v');
      const {runRealmBattle}=await import('./js/realm-battle.js?'+version);
      for (const panel of document.querySelectorAll('.overlay')) panel.classList.add('hidden');
      const hostEl=document.querySelector('#battle-scene');
      hostEl.hidden=false;
      runRealmBattle({hostEl,bossId:'city_echo',avatar:{presetId:'ren_kai'}});
    }""")
    p.set_default_timeout(35000)
    p.wait_for_function("document.querySelector('#fight-cue').textContent.includes('Guard!')")
    p.keyboard.down('u')
    p.screenshot(path='/tmp/duel.png')
    p.wait_for_function('__battleDebug.p1.hp<100')
    hp=p.evaluate('__battleDebug.p1.hp')
    print('Guarded health',hp)
    assert hp>98 and not errors,errors
