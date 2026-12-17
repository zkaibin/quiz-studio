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
    p.add_init_script("""if(!localStorage.realmQuestProgress) localStorage.realmQuestProgress=JSON.stringify({
      schemaVersion:1,xp:520,activeMissionId:null,inventory:['echo-jewel'],
      completedMissions:['plaza_briefing','battle_city','forest_relics','lake_crossing','mountain_ascent','battle_forest','battle_peak'],
      flags:{tutorialDone:true,echoJewel:true}})""")
    p.goto(base+'realm-adventure.html?debug=1')
    p.click('#play-now')
    p.wait_for_function("window.__realmDebug?.world?.crowd?.walkers[0].hero")
    p.set_default_timeout(22000)
    for i,(prompt,xp) in enumerate([('Talk to Sora',540),('Read the carving',570),('Ask about the bell',605),('Ring the bell',665)]):
        p.evaluate("""i=>{
          const {world,playerRoot,explorer}=__realmDebug;
          const sora=world.crowd.walkers[0].hero.root.position;
          const [x,z]=[[sora.x,sora.z-2],[52,44.8],[-32,58],[18,87.8]][i];
          playerRoot.position.set(x,world.groundY(x,z),z);
          explorer.setYaw(Math.PI);
        }""",i)
        p.wait_for_function("s=>document.querySelector('#interact-prompt').textContent.includes(s)",arg=prompt)
        if i==3:
            p.wait_for_timeout(1800)
            p.screenshot(path='/tmp/shrine.png')
        p.locator('#touch-interact').tap()
        p.locator('#road-talk').wait_for()
        p.screenshot(path=f'/tmp/bell{i}.png')
        p.locator('#road-talk [value=next]').tap()
        p.wait_for_function('xp=>JSON.parse(localStorage.realmQuestProgress).xp===xp',arg=xp)
        print(prompt,xp)
    saved=p.evaluate('JSON.parse(localStorage.realmQuestProgress)')
    assert saved['activeMissionId']=='tide_signal' and saved['inventory']==['echo-jewel']
    assert len(saved['completedMissions'])==11 and not errors,errors
    print('Chapter complete')
