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
    if '--forest' in sys.argv:
        p.on('console',lambda msg:print(msg.text[:160]) if msg.type=='error' else None)
        p.add_init_script("""if (!localStorage.realmQuestProgress) localStorage.realmQuestProgress=JSON.stringify({schemaVersion:1,xp:105,completedMissions:['plaza_briefing','battle_city'],activeMissionId:'forest_relics',flags:{tutorialDone:true},wins:1})""")
        p.goto(base+'realm-adventure.html?debug=1&splat=on&zone=forest',wait_until='domcontentloaded')
        p.wait_for_function('window.__realmDebug?.inClearing')
        print('in clearing')
        for i in range(3):
            p.evaluate("""i=>{const d=__realmDebug,w=d.explorer.getWorld(),{x,z}=w.relics[i].position;
              d.playerRoot.position.set(x,w.groundY(x,z),z)}""",i)
            p.wait_for_function('n=>JSON.parse(localStorage.realmQuestProgress).relics===n',arg=i+1)
            print(i+1)
        p.wait_for_function("document.querySelector('#waypoint-name').textContent==='Exit ring'")
        p.evaluate("""()=>{const d=__realmDebug,w=d.explorer.getWorld(),{x,z}=w.markers.exit.position;
              d.playerRoot.position.set(x,w.groundY(x,z),z)}""")
        p.wait_for_function('!__realmDebug.inClearing')
        p.wait_for_function("document.querySelector('#waypoint-name').textContent==='Lake Dock'")
        assert p.evaluate('JSON.parse(localStorage.realmQuestProgress).xp') == 150
        assert not errors,errors
        print('Forest relics, XP and exit passed')
        sys.exit(0)
    p.goto(base+'realm-adventure.html?debug=1',wait_until='networkidle')
    p.click('#play-now')
    p.wait_for_function("window.__realmDebug?.hero?.kind==='glb' && window.__realmDebug.world.markers.guide.userData.guideAvatar?.kind==='glb'")
    p.wait_for_function("document.querySelector('#waypoint-name').textContent==='Golden ring'")
    assert not p.locator('#hud-mission-summary').is_visible()
    assert p.locator('#tutorial').evaluate('(e)=>e.scrollHeight<=e.clientHeight+1')
    assert p.locator('#tutorial-body').inner_text().find('MOVE')>=0
    p.screenshot(path='/tmp/realm-lesson.png')
    if '--quick' not in sys.argv:
        print(p.evaluate("""async()=>{
      const d=__realmDebug, times=[];
      for(let i=0;i<13;i++)times.push(await new Promise(requestAnimationFrame));
      const ms=times.slice(1).map((v,i)=>Math.round(v-times[i])).sort((a,b)=>a-b);
      return {frameIntervals:ms,calls:d.renderer.info.render.calls,triangles:d.renderer.info.render.triangles,
        character:d.hero.url,visible:d.hero.root.visible};
    }"""))
    p.click('#tutorial-skip')
    p.wait_for_function("document.querySelector('#waypoint-name').textContent==='Realm Guide'")
    assert not errors,errors
    print('Tutorial and GLB checks passed')
