"""KI-Werkstatt: Bedienoberfläche (BETA-Hinweis, Ziehleiste der Ausgaben). Aufruf: python3 tools/ki-werkstatt/ui_test.py --repo . [--chrome /pfad/zu/chrome]"""
import functools, http.server, socketserver, threading, sys
import argparse, os
ap = argparse.ArgumentParser(description='KI-Werkstatt: BETA-Hinweis ein-/ausblenden und Ziehleiste der Ausgaben im Browser prüfen')
ap.add_argument('--repo', default='.'); ap.add_argument('--chrome', default=None)
a = ap.parse_args(); REPO = os.path.abspath(os.path.expanduser(a.repo)); CHROME = a.chrome
from playwright.sync_api import sync_playwright
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*x): pass
socketserver.ThreadingTCPServer.request_queue_size = 128  # Chrome lädt ~60 Skripte gleichzeitig; beim Standard 5 gehen Verbindungen verloren → Skript fehlt → Folgefehler („awt.Color“, „WG.ui“)
srv=socketserver.ThreadingTCPServer(('127.0.0.1',0),functools.partial(Q,directory=REPO)); threading.Thread(target=srv.serve_forever,daemon=True).start()
BASE='http://127.0.0.1:%d/bluej.html?plugin=ki-werkstatt'%srv.server_address[1]
F=0
def ok(c,m):
    global F
    print(('ok    ' if c else 'FEHLER ')+m); F+= (not c)
with sync_playwright() as pw:
    br=pw.chromium.launch(**({'executable_path': CHROME} if CHROME else {}))
    ctx=br.new_context(viewport={'width':1400,'height':950}); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.goto(BASE); pg.wait_for_function('window.wgApp && wgApp.project',timeout=20000)
    pg.evaluate("async()=>{await WG.kiw.oeffnen(wgApp)}"); pg.wait_for_selector('.kiw-betahinweis')
    ok(pg.is_visible('.kiw-betahinweis'),'BETA-Hinweis anfangs sichtbar')
    pg.click('.kiw-betazu'); ok(not pg.is_visible('.kiw-betahinweis'),'✕ blendet aus')
    ok(pg.is_visible('.kiw-betaknopf.zu'),'BETA-Knopf zeigt ausgeblendet')
    pg.reload(); pg.wait_for_function('window.wgApp && wgApp.project'); pg.evaluate("async()=>{await WG.kiw.oeffnen(wgApp)}"); pg.wait_for_timeout(500)
    ok(not pg.is_visible('.kiw-betahinweis'),'bleibt nach Neuladen ausgeblendet')
    pg.click('.kiw-betaknopf'); ok(pg.is_visible('.kiw-betahinweis'),'Klick auf BETA blendet wieder ein')
    pg.click('.kiw-flaeche',position={'x':5,'y':5}); pg.wait_for_timeout(100); ok(pg.is_visible('.kiw-betahinweis'),'bleibt sichtbar nach Neuzeichnen')
    h0=pg.evaluate("document.querySelector('.kiw-erg').offsetHeight")
    b=pg.query_selector('.kiw-erg-grip').bounding_box(); x=b['x']+300; y=b['y']+3
    pg.mouse.move(x,y); pg.mouse.down(); pg.mouse.move(x,y-200,steps=5); pg.mouse.up()
    h1=pg.evaluate("document.querySelector('.kiw-erg').offsetHeight"); ok(abs(h1-(h0+200))<=3,f'Ziehen nach oben vergrößert Ausgaben {h0}→{h1}')
    pg.reload(); pg.wait_for_function('window.wgApp && wgApp.project'); pg.evaluate("async()=>{await WG.kiw.oeffnen(wgApp)}"); pg.wait_for_timeout(500)
    h2=pg.evaluate("document.querySelector('.kiw-erg').offsetHeight"); ok(h2==h1,f'Höhe nach Neuladen gemerkt ({h2})')
    b=pg.query_selector('.kiw-erg-grip').bounding_box(); pg.mouse.move(b['x']+300,b['y']+3); pg.mouse.down(); pg.mouse.move(b['x']+300,b['y']+600,steps=5); pg.mouse.up()
    h3=pg.evaluate("document.querySelector('.kiw-erg').offsetHeight"); ok(h3==60,f'Minimum 60 px ({h3})')
    pg.dblclick('.kiw-erg-grip'); h4=pg.evaluate("document.querySelector('.kiw-erg').offsetHeight"); ok(abs(h4-h0)<=2,f'Doppelklick: Standard ({h4})')
    w0=pg.evaluate("document.querySelector('.kiw-eigen').offsetWidth")
    b=pg.query_selector('.kiw-eigen-grip').bounding_box(); x=b['x']+3; y=b['y']+100
    pg.mouse.move(x,y); pg.mouse.down(); pg.mouse.move(x-150,y,steps=5); pg.mouse.up()
    w1=pg.evaluate("document.querySelector('.kiw-eigen').offsetWidth"); ok(abs(w1-(w0+150))<=3,f'Einstellungen breiter ziehen {w0}→{w1}')
    pg.reload(); pg.wait_for_function('window.wgApp && wgApp.project'); pg.evaluate("async()=>{await WG.kiw.oeffnen(wgApp)}"); pg.wait_for_timeout(500)
    w2=pg.evaluate("document.querySelector('.kiw-eigen').offsetWidth"); ok(w2==w1,f'Breite nach Neuladen gemerkt ({w2})')
    pg.dblclick('.kiw-eigen-grip'); w3=pg.evaluate("document.querySelector('.kiw-eigen').offsetWidth"); ok(w3==w0,f'Doppelklick: Standardbreite ({w3})')
    ok(not errs,'keine JS-Fehler '+';'.join(errs))
    br.close()
sys.exit(1 if F else 0)
