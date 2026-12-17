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
      schemaVersion:1,xp:665,activeMissionId:null,inventory:['echo-jewel'],
      completedMissions:['plaza_briefing','battle_city','forest_relics','lake_crossing','mountain_ascent','battle_forest','battle_peak','bell_rumor','bell_jewel','bell_keeper','bell_ring'],
      flags:{tutorialDone:true,echoJewel:true}})""")
    p.goto(base+'realm-adventure.html?debug=1')
    p.click('#play-now')
    p.wait_for_function("window.__realmDebug?.world?.crowd?.walkers[0].hero")
    p.set_default_timeout(22000)
    def arrive(x,z,prompt):
        p.evaluate("""([x,z])=>{
          const {world,playerRoot}=__realmDebug;
          playerRoot.position.set(x,world.groundY(x,z),z)
        }""",[x,z])
        p.wait_for_function("s=>document.querySelector('#interact-prompt').textContent.includes(s)",arg=prompt,timeout=45000)
        p.locator('#touch-interact').tap()
    arrive(-38,48,'Nori')
    p.wait_for_selector('#road-talk')
    p.screenshot(path='/tmp/nori.png')
    p.locator('#road-talk [value=next]').tap()
    p.wait_for_function("JSON.parse(localStorage.realmQuestProgress).activeMissionId==='tide_duel'")
    arrive(18,87.8,'Tide Warden')
    p.wait_for_function("document.querySelector('#bp2-name').textContent.includes('Warden')",timeout=60000)
    p.wait_for_timeout(3000)
    p.screenshot(path='/tmp/warden.png')
    print('Warden duel started')
    # Seed the post-victory checkpoint separately from combat.
    p.evaluate("""()=>{
      const s=JSON.parse(localStorage.realmQuestProgress);
      s.completedMissions.push('tide_duel');
      s.xp+=160;
      s.activeMissionId='tide_home';
      localStorage.realmQuestProgress=JSON.stringify(s)
    }""")
    p.set_default_timeout(150000)
    p.reload()
    p.click('#play-now')
    p.wait_for_function('window.__realmDebug?.world?.pier')
    arrive(-32,58,'last note')
    p.locator('#road-talk [value=next]').tap()
    p.wait_for_function("JSON.parse(localStorage.realmQuestProgress).xp===890",timeout=25000)
    assert p.evaluate("JSON.parse(localStorage.realmQuestProgress).activeMissionId==='quay_log'")
    assert not errors,errors
    print('Coral Quay unlocked')
