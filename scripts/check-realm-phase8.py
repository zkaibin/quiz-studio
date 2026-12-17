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
      window.result=runRealmBattle({hostEl,bossId:'city_echo',avatar:{presetId:'ren_kai'}});
    }""")
    p.set_default_timeout(35000)
    wait=p.wait_for_function
    wait('window.__battleDebug?.p1')
    p.locator('#battle-fly').hover()
    p.mouse.down()
    wait('__battleDebug.p1.y>2 && __battleDebug.p2.y>1')
    p.screenshot(path='/tmp/air81.png')
    p.mouse.up()
    wait('__battleDebug.p1.y===0')
    print('Air pursuit and landing passed')
    p.locator('#battle-dawn').tap()
    wait("__battleDebug.scene.getObjectByName('Dawn aura').visible")
    p.screenshot(path='/tmp/dawn82.png')
    assert 0<p.evaluate('__battleDebug.p1.sunTime')<=4
    p.evaluate("""()=>{const {p1,p2}=__battleDebug;
      Object.assign(p1,{x:-4,y:0,vx:0,vy:0,stun:0,stamina:100,attackTimer:0});
      Object.assign(p2,{x:4,y:0,vx:0,vy:0,stun:3,invuln:0,attackTimer:0})}""")
    p.locator("#battle-special").tap()
    wait("__battleDebug.p1.bolt?.travel>1")
    p.screenshot(path="/tmp/bolt83.png")
    wait("__battleDebug.p2.hp<__battleDebug.p2.maxHp")
    print("Ranged hit passed")
    p.evaluate('''()=>{
      const {p1,p2}=__battleDebug;
      __battleDebug.scene.onAfterRender=(renderer,scene,camera)=>{
        if(scene.getObjectByName('Knockout') && camera.position.z<5.5 && !window.finalShot)
          window.finalShot=renderer.domElement.toDataURL();
      };
      Object.assign(p1,{x:-1,attackTimer:0,stun:0,vx:0});
      Object.assign(p2,{x:1,hp:1,invuln:0,stun:2,vx:0});
    }''')
    p.locator('#battle-punch').tap()
    wait('!window.__battleDebug')

    assert p.evaluate('(async()=> (await window.result).result)()')=='win'
    assert p.locator('#battle-scene canvas').count()==0
    import base64
    shot=p.evaluate('window.finalShot')
    assert shot,'Missing closeup'
    open('/tmp/finish84.png','wb').write(base64.b64decode(shot.split(',')[1]))
    print('Knockout and cleanup passed')
    assert not errors,errors
