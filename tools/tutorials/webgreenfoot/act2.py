import os
import functools, http.server, socketserver, threading, json
from playwright.sync_api import sync_playwright
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=socketserver.ThreadingTCPServer(('127.0.0.1',0),functools.partial(Q,directory=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..')))); threading.Thread(target=srv.serve_forever,daemon=True).start()
URL='http://127.0.0.1:%d/index.html'%srv.server_address[1]
pos="(()=>{const L=wgApp.sim.world.getObjects(null); const r=Array.from(L.toArray()).find(o=>o.constructor.$javaName==='Rover'); return [r.getX(),r.getY(),r.getRotation()]})()"
with sync_playwright() as pw:
    pg=pw.chromium.launch(executable_path='/opt/pw-browsers/chromium').new_page(viewport={'width':1280,'height':880})
    pg.goto(URL); pg.wait_for_function('window.wgApp && window.WG',timeout=30000); pg.wait_for_timeout(1200)
    comp=lambda: pg.locator('button.wg-compile-btn').filter(visible=True).first.click()
    pg.get_by_role('button',name='Szenario ▾').click(); pg.wait_for_timeout(300)
    pg.get_by_text('Beispiele',exact=True).hover(); pg.wait_for_timeout(300); pg.get_by_text('Krater-Rover (Mars)').click(); pg.wait_for_timeout(1500); comp(); pg.wait_for_timeout(1500)
    box=pg.locator('canvas.wg-world').bounding_box()
    pg.mouse.click(box['x']+75, box['y']+275, button='right'); pg.wait_for_timeout(300); pg.get_by_text('void fahre()').click(); pg.wait_for_timeout(1200)
    print('vor compile', pg.evaluate(pos))
    pg.get_by_text('Rover',exact=True).first.dblclick(); pg.wait_for_timeout(1000)
    pg.evaluate("""() => { const cm=wgApp.editor.cm; const v=cm.getValue(); const i=v.indexOf('public void act()'); const j=v.indexOf('{', i); const k=v.indexOf('}', j);
      cm.replaceRange('\\n        fahre();\\n        drehe("rechts");\\n    ', cm.posFromIndex(j+1), cm.posFromIndex(k)); }""")
    comp(); pg.wait_for_timeout(1500); print('nach compile', pg.evaluate(pos))
    pg.locator('button', has_text='✕').filter(visible=True).first.click(); pg.wait_for_timeout(600)
    act=pg.locator('.wg-controls button').nth(0); out=[]
    for i in range(5): act.click(); pg.wait_for_timeout(900); out.append(pg.evaluate(pos))
    print(out)
