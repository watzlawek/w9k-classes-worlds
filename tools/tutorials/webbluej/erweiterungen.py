import os
"""Screenshots für Abschnitt 10 „Erweiterungen“ des W9K-Classes-Tutorials (GLOOP, KI-Werkstatt) – Playwright.
Aufruf (im Ordner webbluej): python3 erweiterungen.py <Repo>   → shots/e*.png"""
import functools, http.server, socketserver, threading, json, sys
from playwright.sync_api import sync_playwright
REPO = sys.argv[1] if len(sys.argv) > 1 else os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..'))
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Q, directory=REPO)); threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:%d/bluej.html' % srv.server_address[1]
S = 'shots/'; log = {}
def shot(pg, n, wait=450): pg.wait_for_timeout(wait); pg.screenshot(path=S + n + '.png'); print('shot', n)
with sync_playwright() as pw:
    # WebGL für GLOOP auch ohne Grafikkarte (SwiftShader)
    br = pw.chromium.launch(executable_path='/opt/pw-browsers/chromium', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    ctx = br.new_context(viewport={'width': 1280, 'height': 860}, locale='de-DE'); pg = ctx.new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE); pg.wait_for_function('window.wgApp && window.WG', timeout=30000); pg.wait_for_timeout(1200)
    # 1) Bearbeiten → Erweiterungen…
    pg.get_by_role('button', name='Bearbeiten ▾').click(); pg.wait_for_timeout(300)
    pg.get_by_text('Erweiterungen…', exact=True).click(); shot(pg, 'e01_erweiterungen', 600)
    log['erweiterungen'] = pg.evaluate("Array.from(document.querySelectorAll('.wg-overlay')).map(o=>o.innerText)")
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    if pg.locator('.wg-overlay').count(): pg.locator('.wg-overlay button').last.click(); pg.wait_for_timeout(300)
    # 2) GLOOP-Beispiel bei ausgeschalteter Erweiterung → Angebot
    pg.get_by_role('button', name='Projekt ▾').click(); pg.wait_for_timeout(300); pg.get_by_text('Beispiele', exact=True).hover(); pg.wait_for_timeout(300)
    pg.get_by_text('GLOOP: Ufo und Kristalle (3D, BETA)').click(); pg.wait_for_timeout(1800)
    if pg.locator('.wg-editor-close, button', has_text='✕').filter(visible=True).count(): pg.locator('button', has_text='✕').filter(visible=True).first.click(); pg.wait_for_timeout(400)
    shot(pg, 'e02_gloop_angebot')
    pg.locator('.gloop-angebot button', has_text='Für diese Sitzung einschalten').click(); pg.wait_for_timeout(2000)
    log['gloop_status'] = pg.evaluate("(document.querySelector('.wg-compile-status')||{}).textContent")
    shot(pg, 'e03_gloop_diagramm')
    cls = lambda n: pg.locator('svg g', has=pg.locator('text.bj-class-name', has_text=n)).last
    cls('Spiel').click(button='right'); pg.wait_for_timeout(300); pg.locator('.wg-menu-label', has_text='void main(String[] args)').click(); pg.wait_for_timeout(400)
    if pg.locator('.wg-overlay').count(): pg.locator('.wg-overlay button', has_text='OK').click()
    pg.wait_for_timeout(4500)
    c = pg.locator('.gloop-canvas'); c.focus()
    pg.keyboard.down('ArrowLeft'); pg.wait_for_timeout(900); pg.keyboard.up('ArrowLeft')
    pg.keyboard.down('ArrowUp'); pg.wait_for_timeout(500); pg.keyboard.up('ArrowUp')
    shot(pg, 'e04_gloop_spiel', 800)
    log['gloop_fenster'] = pg.evaluate("(() => { const f=document.querySelector('.gloop-frame'); if(!f) return null; const b=f.getBoundingClientRect(); return [b.x,b.y,b.width,b.height].map(Math.round); })()")
    pg.keyboard.press('Escape'); pg.wait_for_timeout(1200)
    # 3) KI-Werkstatt (für diese Sitzung per URL eingeschaltet), Beispiel öffnet die Werkstatt
    # eigener Browser-Kontext (leerer Speicher): sonst lädt die Seite das GLOOP-Projekt von eben und bietet GLOOP an
    ctx2 = br.new_context(viewport={'width': 1280, 'height': 860}, locale='de-DE')
    pg2 = ctx2.new_page(); pg2.on('pageerror', lambda e: errs.append(str(e)))
    pg2.goto(BASE + '?plugin=ki-werkstatt'); pg2.wait_for_function('window.wgApp && window.WG', timeout=30000); pg2.wait_for_timeout(1200)
    pg2.get_by_role('button', name='Projekt ▾').click(); pg2.wait_for_timeout(300); pg2.get_by_text('Beispiele', exact=True).hover(); pg2.wait_for_timeout(400)
    shot(pg2, 'e05_beispiele_plugins')
    pg2.get_by_text('Mensa-Rückmeldungen: Pipeline').click(); pg2.wait_for_timeout(3500)
    if pg2.locator('.wg-overlay button', has_text='Öffnen').count(): pg2.locator('.wg-overlay button', has_text='Öffnen').click(); pg2.wait_for_timeout(3000)
    shot(pg2, 'e06_kiw')
    pg2.locator('button', has_text='▶ Ausführen').filter(visible=True).first.click()
    for _ in range(60):
        pg2.wait_for_timeout(1000)
        if not pg2.locator('button', has_text='■ Abbrechen').filter(visible=True).count(): break
    pg2.wait_for_timeout(1500)
    log['kiw_status'] = pg2.evaluate("(document.querySelector('.kiw-status, .kiw-bar .kiw-st')||{}).textContent || ''")
    shot(pg2, 'e07_kiw_ergebnis')
    log['errs'] = errs; print(json.dumps(log, ensure_ascii=False, indent=1))
