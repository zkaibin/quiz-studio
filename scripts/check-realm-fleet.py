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
      schemaVersion:1,xp:930,activeMissionId:null,inventory:['echo-jewel'],
      completedMissions:['plaza_briefing','battle_city','forest_relics','lake_crossing','mountain_ascent','battle_forest','battle_peak','bell_rumor','bell_jewel','bell_keeper','bell_ring','tide_signal','tide_duel','tide_home'],
      flags:{tutorialDone:true,echoJewel:true,quayGate:true,quayLight:true}})""")
    p.goto(base+'realm-adventure.html?debug=1')
    p.click('#play-now')
    p.wait_for_function("window.__realmDebug?.world?.crowd?.walkers[0].hero")
    p.set_default_timeout(22000)
    p.set_default_timeout(60000)
    p.click('#open-missions-hud')
    p.click('#ferry')
    def interact(label):
        p.wait_for_function('s=>document.querySelector("#interact-prompt").textContent.includes(s)',arg=label)
        p.click('#touch-interact')
    def advance(label,mission):
        interact(label)
        p.click('#road-talk [value=next]')
        p.wait_for_function('id=>JSON.parse(localStorage.realmQuestProgress).activeMissionId===id',arg=mission)
        print(mission)
    advance('ferry log','quay_signal')
    p.evaluate('__realmDebug.explorer.travel(0,-107.8)')
    advance('Check the beacon','quay_duel')
    p.evaluate('__realmDebug.explorer.travel(0,-80)')
    interact('Gale Captain')
    p.wait_for_function('window.__battleDebug?.p2')
    p.wait_for_timeout(1600)
    p.screenshot(path='/tmp/fleet.png')
    # Exercise the real hit and result path with a shortened final duel.
    p.evaluate("""()=>{
      const {p1,p2}=__battleDebug;
      Object.assign(p1,{x:-1,attackTimer:0,stun:0,vx:0});
      Object.assign(p2,{x:1,hp:1,invuln:0,stun:5,vx:0,attackTimer:0});
    }""")
    p.click('#battle-punch')
    p.wait_for_selector('#resume-explore:visible')
    assert 'fleet' in p.inner_text('#result-title'),p.inner_text('#result-title')
    p.click('#resume-explore')
    saved=p.evaluate('JSON.parse(localStorage.realmQuestProgress)')
    assert saved['xp']==1180 and saved['activeMissionId'] is None, saved
    assert len(saved['completedMissions'])==17 and not errors,errors
    print('Fleet saved, 17 missions complete')
