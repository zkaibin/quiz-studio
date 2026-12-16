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
        p.on('request', lambda req: errors.append(req.url) if any(
            part in req.url for part in ('/spark/', '.sog', 'realm-splat-zone', 'forest-relics-ground')) else None)
        p.goto(base+'realm-adventure.html?debug=1&rev=forest3',wait_until='domcontentloaded')
        p.click('#play-now')
        p.wait_for_function("window.__realmDebug?.hero && document.querySelector('#waypoint-name').textContent==='Forest relic'")
        assert not p.evaluate("Boolean(__realmDebug.world.markers['splat-gate'])")
        for i in range(3):
            p.evaluate("""()=>{const d=__realmDebug,w=d.world;
              const {x,z}=d.explorer.nearestRelic(w.relics,Infinity).position;
              d.playerRoot.position.set(x,w.groundY(x,z),z)}""")
            p.wait_for_function('n=>JSON.parse(localStorage.realmQuestProgress).relics===n',arg=i+1)
            print('Relics collected',i+1)
            if i == 0:
                p.screenshot(path='/tmp/realm-forest.png')
        p.wait_for_function("document.querySelector('#waypoint-name').textContent==='Lake Dock'")
        assert p.evaluate('JSON.parse(localStorage.realmQuestProgress).xp') == 150
        assert p.evaluate('__realmDebug.world.relics.every(r=>!r.visible)')
        assert not errors,errors
        print('Main-world forest relics, XP and Lake Dock waypoint passed')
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
    workshop = '--workshop' in sys.argv
    if workshop or '--dojo' in sys.argv:
        p.set_default_timeout(30000)
        p.locator('#open-missions-hud').tap()
        def visit_jun():
            p.evaluate("""() => {
              const {world,playerRoot,explorer} = __realmDebug;
              playerRoot.position.set(-7,world.groundY(-7,16),16);
              explorer.setYaw(Math.PI/2);
            }""")
            p.wait_for_function("document.querySelector('#interact-prompt').textContent.includes('Jun')")
            p.wait_for_timeout(900)
            p.screenshot(path='/tmp/jun.png')
            p.locator('#touch-interact').tap()
            p.locator('#jun-talk').wait_for()
        if workshop:
            p.locator('#find-jun').tap()
            visit_jun()
            p.screenshot(path='/tmp/jun-talk.png')
            p.locator('#jun-talk [value=next]').tap()
            p.wait_for_function("JSON.parse(localStorage.realmQuestProgress).flags.targetTest==='testing'")
        else:
            p.locator('#find-dojo').tap()
            p.wait_for_function("document.querySelector('#waypoint-name').textContent==='Dojo approach'")
        # Start outside the doorway, then use the real controls to enter and leave.
        p.evaluate("""() => {
          const {world,playerRoot,explorer} = __realmDebug;
          playerRoot.position.set(4,world.groundY(4,12),12);
          explorer.setYaw(-Math.PI/2);
        }""")
        p.wait_for_function("document.querySelector('#waypoint-name').textContent==='Sun Court Dojo'")
        p.keyboard.down('KeyW')
        p.wait_for_function('__realmDebug.playerRoot.position.x>=13')
        p.keyboard.up('KeyW')
        p.wait_for_function('document.querySelector("#biome-tag").textContent==="DOJO"')
        print('Walked into dojo',p.evaluate('__realmDebug.playerRoot.position.toArray()'))
        p.screenshot(path='/tmp/dojo-play.png')
        for n,button in enumerate(['touch-attack','touch-kick','touch-attack'],1):
            p.locator('#'+button).tap()
            p.wait_for_function('n=>__realmDebug.world.dojoDummy.userData.hits===n',arg=n)
            print('Practice hit',n)
            p.wait_for_timeout(480)
        p.wait_for_function('__realmDebug.world.dojoDummy.userData.hp===3')
        p.keyboard.down('KeyS')
        p.wait_for_function('__realmDebug.playerRoot.position.x<7')
        p.keyboard.up('KeyS')
        if workshop:
            p.wait_for_function("document.querySelector('#waypoint-name').textContent==='Workshop path'")
            visit_jun()
            p.locator('#jun-talk [value=next]').tap()
            p.wait_for_function("JSON.parse(localStorage.realmQuestProgress).flags.targetTest==='done'")
            visit_jun()
            p.locator('#jun-talk [value=next]').tap()
            print('Workshop quest and repeat visit passed')
        p.wait_for_function("document.querySelector('#waypoint-name').textContent==='Realm Guide'")
        assert p.evaluate('JSON.parse(localStorage.realmQuestProgress).xp') == (20 if workshop else 0)
        assert p.evaluate('__realmDebug.world.root.getObjectByName("Outdoors").visible')
        print('Dummy reset, exit and mission restoration passed')
    if '--motion' in sys.argv:
        p.wait_for_function('!__realmDebug.playerRoot.userData.airborne')
        # Record short hops even when the remote browser finishes a tap after landing.
        p.evaluate("""() => {
          window.sawJump = false;
          function observe() {
            if (__realmDebug.playerRoot.userData.airborne) window.sawJump = true;
            else requestAnimationFrame(observe);
          }
          observe();
        }""")
        p.locator('#touch-jump').tap()
        p.wait_for_function('window.sawJump',timeout=15000)
        p.wait_for_function('!__realmDebug.playerRoot.userData.airborne')
        print('Touch jump and landing passed')
        p.keyboard.down('Space')
        p.wait_for_function('__realmDebug.explorer.isFlying()')
        p.keyboard.up('Space')
        p.wait_for_function('!__realmDebug.explorer.isFlying() && !__realmDebug.playerRoot.userData.airborne')
        print('Keyboard flight and landing passed')
        p.evaluate("""() => {
          const {playerRoot,world,explorer}=__realmDebug;
          explorer.velocity.set(0,0,0);
          playerRoot.position.set(0,world.groundY(0,32),32);
          explorer.setYaw(Math.PI);
        }""")
        p.wait_for_function("document.querySelector('#interact-prompt').textContent.includes('Realm Guide')")
        p.locator('#touch-interact').tap()
        dialog = p.locator('#guide-talk')
        dialog.wait_for(state='visible', timeout=15000)
        assert p.evaluate("document.activeElement.value==='next'")
        for selector in ['#waypoint-hud', '#touch-attack']:
            assert p.evaluate("""selector=>{
              const a=document.querySelector(selector).getBoundingClientRect(),
                    b=document.querySelector('#guide-talk').getBoundingClientRect();
              return a.bottom<=b.top || b.bottom<=a.top || b.right<=a.left || a.right<=b.left
            }""",selector)
        p.screenshot(path='/tmp/realm-talk.png')
        p.keyboard.press('Escape')
        dialog.wait_for(state='hidden')
        assert p.evaluate("JSON.parse(localStorage.realmQuestProgress).xp") == (20 if workshop else 0)
        p.locator('#interact-prompt').wait_for(state='visible',timeout=15000)
        p.keyboard.press('KeyE')
        dialog.wait_for(state='visible', timeout=15000)
        p.set_viewport_size({'width':640,'height':360})
        assert dialog.evaluate('e=>e.scrollHeight<=e.clientHeight+1')
        p.screenshot(path='/tmp/realm-talk-wide.png')
        p.locator('#guide-talk [value=later]').tap()
        p.set_viewport_size({'width':390,'height':844})
        dialog.wait_for(state='hidden')
        assert p.evaluate("JSON.parse(localStorage.realmQuestProgress).activeMissionId==='plaza_briefing'")
        p.locator('#interact-prompt').wait_for(state='visible',timeout=15000)
        p.keyboard.press('KeyE')
        dialog.wait_for(state='visible', timeout=15000)
        p.locator('#guide-talk [value=next]').tap()
        p.wait_for_function("JSON.parse(localStorage.realmQuestProgress).activeMissionId==='battle_city'")
        assert p.evaluate("JSON.parse(localStorage.realmQuestProgress).xp") == (45 if workshop else 25)
        print('Guide interaction, focus, layout, cancellation and 25 XP passed')
    assert not errors,errors
    print('Tutorial and GLB checks passed')
