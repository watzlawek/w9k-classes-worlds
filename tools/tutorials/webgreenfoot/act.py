import os
import functools, http.server, socketserver, threading, json
from playwright.sync_api import sync_playwright
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=socketserver.ThreadingTCPServer(('127.0.0.1',0),functools.partial(Q,directory=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..')))); threading.Thread(target=srv.serve_forever,daemon=True).start()
URL='http://127.0.0.1:%d/index.html'%srv.server_address[1]
S='shots/'; log={}
def shot(pg,n,wait=450): pg.wait_for_timeout(wait); pg.screenshot(path=S+n+'.png'); print('shot',n)
pos="(()=>{try{const w=wgApp.sim.world; const L=w.getObjects(null); const a=L.toArray?Array.from(L.toArray()):(L.a||L.items||L.elementData||[]); const r=Array.from(a).find(o=>o&&o.constructor&&o.constructor.$javaName==='Rover'); return r? [r.getX(),r.getY(),r.getRotation()]:String(Object.keys(L))}catch(e){return 'err '+e}})()"
with sync_playwright() as pw:
    br=pw.chromium.launch(executable_path='/opt/pw-browsers/chromium')
    pg=br.new_context(viewport={'width':1280,'height':880}, locale='de-DE').new_page()
    errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_function('window.wgApp && window.WG',timeout=30000); pg.wait_for_timeout(1200)
    comp=lambda: pg.locator('button.wg-compile-btn').filter(visible=True).first.click()
    pg.get_by_role('button',name='Szenario ▾').click(); pg.wait_for_timeout(300)
    pg.get_by_text('Beispiele',exact=True).hover(); pg.wait_for_timeout(300); pg.get_by_text('Krater-Rover (Mars)').click(); pg.wait_for_timeout(1500); comp(); pg.wait_for_timeout(1500)
    try: log['start']=pg.evaluate(pos)
    except Exception as e: log['poserr']=str(e)
    pg.get_by_text('Rover',exact=True).first.dblclick(); pg.wait_for_timeout(1200)
    log['ins']=pg.evaluate("""() => { const cm=wgApp.editor.cm; const v=cm.getValue(); const a='public void act() \\n    {\\n        \\n    }'; let i=v.indexOf('public void act()'); 
      const j=v.indexOf('{', i); const k=v.indexOf('}', j); const from=cm.posFromIndex(j+1), to=cm.posFromIndex(k);
      cm.replaceRange('\\n        fahre();\\n    ', from, to); cm.focus(); cm.setCursor({line:from.line+1,ch:16}); cm.scrollIntoView({line:from.line,ch:0},150);
      return cm.getValue().slice(i, i+80); }""")
    shot(pg,'a01_act_code')
    comp(); pg.wait_for_timeout(1500); shot(pg,'a02_kompiliert')
    log['after_compile']=pg.evaluate(pos)
    pg.locator('button', has_text='✕').filter(visible=True).first.click(); pg.wait_for_timeout(800)
    log['after_close']=pg.evaluate(pos)
    act=pg.locator('button', has_text='Act').filter(visible=True).first
    for i in range(3): act.click(); pg.wait_for_timeout(700)
    log['after_3act']=pg.evaluate(pos); shot(pg,'a03_drei_act')
    pg.locator('.wg-controls button').nth(1).click(); pg.wait_for_timeout(2500); log['mid_run']=pg.evaluate(pos); shot(pg,'a03b_laeuft',50); pg.wait_for_timeout(12000)
    log['after_run']=pg.evaluate(pos); log['runbtn']=pg.evaluate("Array.from(document.querySelectorAll('.wg-controls button')).map(b=>b.textContent)")
    pg.wait_for_timeout(4000); log['end']=pg.evaluate(pos)
    for k in range(6): shot(pg,'a04_run_rand%d'%k,250)
    pg.locator('.wg-controls button').nth(1).click(); pg.wait_for_timeout(500); log['btn_after']=pg.evaluate("document.querySelectorAll('.wg-controls button')[1].textContent")
    log['errs']=errs; print(json.dumps(log,ensure_ascii=False,indent=1))
