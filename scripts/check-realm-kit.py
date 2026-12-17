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
      window.result=runRealmBattle({hostEl,skills:['glide','talon','wind','focus','pulse','flare'],gear:['breakwater','cord','seal'],bossId:'city_echo',avatar:{presetId:'ren_kai'}});
    }""")
    p.set_default_timeout(35000)
    wait=p.wait_for_function
    wait('window.__battleDebug?.p1')
    p.add_style_tag(content='.overlay {display:none!important}')
    assert p.evaluate('__battleDebug.p1.maxStamina')==161
    assert p.evaluate("__battleDebug.p1.model.root.getObjectByName('Equipment').children.length")>=15
    p.evaluate("""()=>{const {p1,p2}=__battleDebug;
      Object.assign(p1,{x:-3,vx:0,stun:0,attackTimer:0});
      Object.assign(p2,{x:3,vx:0,stun:5,attackTimer:0,guarding:false,invuln:0})}""")
    p.click('#battle-special')
    wait('__battleDebug.p1.attackHit')
    damage=p.evaluate('__battleDebug.p2.maxHp-__battleDebug.p2.hp')
    assert abs(damage-22*1.1*1.15)<.001,damage
    p.screenshot(path='/tmp/kit105.png')
    assert not errors,errors
    print('Equipment, skill stacking and blast verified',damage)
