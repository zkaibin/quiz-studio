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
    p.set_default_timeout(50000)
    for i,button in [(0,'attack'),(3,'attack')]:
        p.evaluate("""i=>{
          const {playerRoot,world,explorer}=__realmDebug;
          const {x,y,z}=world.cargo.crates[i].box.position;
          explorer.travel(x,z-1.9,Math.PI);
          playerRoot.rotation.y=0;
          explorer.setYaw(Math.PI);
        }""",i)
        p.wait_for_timeout(750)
        p.screenshot(path=f'/tmp/box{i}.png')
        p.locator('#touch-'+button).tap()
        p.wait_for_function('i=>!__realmDebug.world.cargo.crates[i].box.visible',arg=i)
        p.screenshot(path=f'/tmp/broken{i}.png')
    assert not errors,errors
    p.click('#open-missions-hud')
    p.get_by_text('Crafting',exact=True).click()
    p.locator('#craft button').first.click()
    p.screenshot(path='/tmp/craft.png')
    assert p.evaluate("JSON.parse(localStorage.realmQuestProgress).flags.gear.costume==='sunset'")
    p.click('#close-missions')
    p.wait_for_function("__realmDebug.playerRoot.getObjectByName('Equipment')?.children.length>=6")
    p.screenshot(path='/tmp/mantle.png')
    assert not errors,errors
    print('Materials collected and Sunset mantle worn')
