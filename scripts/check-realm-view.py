"""Run with Python Playwright and Chromium. Optionally pass a deployed base URL."""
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
    p.goto(base+'realm-adventure.html?debug=1')
    p.click('#play-now')
    p.wait_for_function("window.__realmDebug?.hero?.kind==='glb'")
    p.click('#tutorial-skip')
    p.set_default_timeout(16000)
    yaw='__realmDebug.explorer.getYaw()'
    start=p.evaluate(yaw)
    p.keyboard.down('q')
    p.wait_for_function('v=>'+yaw+'>v+.32',arg=start)
    p.keyboard.up('q')
    left=p.evaluate(yaw)
    p.wait_for_timeout(600)
    assert abs(p.evaluate(yaw)-left)<.001
    p.locator('#turn-right').hover()
    p.mouse.down()
    p.wait_for_function('v=>'+yaw+'<v-.22',arg=left)
    p.mouse.move(260,390)
    p.mouse.up()
    end=p.evaluate(yaw)
    p.wait_for_timeout(750)
    assert abs(p.evaluate(yaw)-end)<.001
    print('Turn and release passed',start,left,end)
    p.screenshot(path='/tmp/turn.png')
    assert p.evaluate("""()=>!document.querySelector('canvas').dispatchEvent(
      new WheelEvent('wheel',{bubbles:true,cancelable:true,ctrlKey:true,deltaY:-80}))""")
    session=p.context.new_cdp_session(p)
    box=p.locator('#turn-left').bounding_box()
    session.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[
        {'x':box['x']+box['width']/2,'y':box['y']+box['height']/2}]})
    p.wait_for_function('v=>'+yaw+'>v+.12',arg=end)
    session.send('Input.dispatchTouchEvent',{'type':'touchCancel','touchPoints':[]})
    stopped=p.evaluate(yaw)
    p.wait_for_timeout(600)
    assert abs(p.evaluate(yaw)-stopped)<.001
    print('Touch cancellation passed')
    # Simulate a browser ignoring maximum-scale.
    p.evaluate("""()=>document.querySelector('meta[name=viewport]').content='width=device-width, initial-scale=1, maximum-scale=5'""")
    session.send('Emulation.setPageScaleFactor',{'pageScaleFactor':2})
    p.wait_for_function('visualViewport.scale>1.9')
    p.wait_for_function("""()=>Math.abs(document.querySelector('.realm-game').getBoundingClientRect().width-visualViewport.width)<2""")
    p.screenshot(path='/tmp/zoomed.png')
    session.send('Emulation.setPageScaleFactor',{'pageScaleFactor':1})
    p.wait_for_function("!document.querySelector('.realm-game').style.transform")
    assert not errors, errors
    print('Wheel and pinch recovery passed')
