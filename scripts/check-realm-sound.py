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
    p.set_default_timeout(20000)
    p.click('#open-missions-hud')
    p.get_by_text('World settings',exact=True).click()
    for key in ['music','ambience']:
        p.locator('#realm-'+key).press('End')
    p.screenshot(path='/tmp/music.png')
    p.click('#close-missions')
    p.wait_for_function("window.__realmDebug.score?.area==='town'")
    p.evaluate("""()=>{const out=__realmDebug.score.output;
      window.meter=out.context.createAnalyser(); out.connect(meter)}""")
    p.wait_for_function("()=>{const a=new Float32Array(meter.fftSize);meter.getFloatTimeDomainData(a);return a.some(x=>Math.abs(x)>.001)}")
    p.click('#open-missions-hud')
    p.click('#ferry')
    p.wait_for_function("__realmDebug.score?.area==='coast'")
    p.click('#open-missions-hud')
    for key in ['music','ambience']:
        p.locator('#realm-'+key).press('Home')
    p.click('#close-missions')
    p.wait_for_function('__realmDebug.score.area===null')
    assert not errors,errors
    print('Audio signal, region transition and mute passed')
