"""KI-Werkstatt: Beispiel „Ziffern: Handschrift erkennen“ und „Selbst ausprobieren“ (zeichnen, hochladen, speichern) im Browser.
Aufruf: python3 tools/ki-werkstatt/ziffern_e2e_test.py --repo . [--chrome /pfad/zu/chrome] [--shots ordner]"""
import argparse, functools, http.server, os, socketserver, sys, threading
from playwright.sync_api import sync_playwright
ap = argparse.ArgumentParser(); ap.add_argument('--repo', default='.'); ap.add_argument('--chrome'); ap.add_argument('--shots')
a = ap.parse_args()
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *x): pass
socketserver.ThreadingTCPServer.request_queue_size = 128  # Chrome lädt ~60 Skripte gleichzeitig; beim Standard 5 gehen Verbindungen verloren → Skript fehlt → Folgefehler („awt.Color“, „WG.ui“)
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Q, directory=os.path.abspath(os.path.expanduser(a.repo)))); srv.daemon_threads = True
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:%d/bluej.html?plugin=ki-werkstatt' % srv.server_address[1]
F = 0
def ok(c, m):
    global F
    print(('ok      ' if c else 'FEHLER  ') + m); F += (not c)
def shot(pg, n):
    if a.shots: os.makedirs(a.shots, exist_ok=True); pg.screenshot(path=os.path.join(a.shots, n + '.png'))
# Ziffern als Striche auf der 224er-Zeichenfläche (Bruchteile der Kante)
STRICHE = {
    '1': [[(0.38, 0.3), (0.55, 0.12), (0.55, 0.88)]],
    '7': [[(0.25, 0.14), (0.75, 0.14), (0.42, 0.88)]],
    '0': [[(0.5, 0.1), (0.3, 0.25), (0.27, 0.5), (0.3, 0.75), (0.5, 0.9), (0.7, 0.75), (0.73, 0.5), (0.7, 0.25), (0.5, 0.1)]],
    '4': [[(0.6, 0.1), (0.24, 0.62), (0.78, 0.62)], [(0.62, 0.36), (0.62, 0.9)]],
}
def zeichne(pg, ziffer):
    pg.click('.kiw-probier button:has-text("Löschen")')
    pg.eval_on_selector('.kiw-zeichnen', 'c => c.scrollIntoView({ block: "center" })'); pg.wait_for_timeout(50)
    b = pg.query_selector('.kiw-zeichnen').bounding_box()
    for s in STRICHE[ziffer]:
        pts = [(b['x'] + x * b['width'], b['y'] + y * b['height']) for x, y in s]
        pg.mouse.move(*pts[0]); pg.mouse.down()
        for p in pts[1:]: pg.mouse.move(*p, steps=8)
        pg.mouse.up()
    pg.wait_for_timeout(100)
    return pg.inner_text('.kiw-probier-klasse')

with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path=a.chrome) if a.chrome else pw.chromium.launch()
    pg = br.new_page(viewport={'width': 1400, 'height': 1000}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE); pg.wait_for_function('window.wgApp && wgApp.project', timeout=20000)
    pg.click('.wg-menubtn:has-text("Projekt")'); pg.wait_for_timeout(150); pg.hover('.wg-menu-item:has-text("Beispiele")'); pg.wait_for_timeout(300)
    eintrag = pg.query_selector('.wg-menu-item:has-text("Ziffern: Handschrift erkennen")')
    ok(eintrag is not None, 'Beispiel „Ziffern: Handschrift erkennen“ unter Projekt ▾ → Beispiele')
    eintrag.click(); pg.wait_for_selector('.kiw-host', timeout=20000); pg.wait_for_timeout(300)
    ok(len(pg.evaluate("Object.keys(wgApp.project.images)")) == 600 and pg.evaluate("wgApp.kiw.pl.nodes.length") == 7, 'Beispiel geladen: 600 Bilder, Werkstatt offen mit 7 Bausteinen')
    pg.click('text=▶ Ausführen'); pg.wait_for_function('wgApp.kiw && !wgApp.kiw.laeuft && wgApp.kiw.erg.size > 0', timeout=120000)
    acc = pg.evaluate("String(wgApp.kiw.erg.get('q').wert.bewertung.genauigkeit())")
    ok(acc == '0.94', 'Netz (16 × 16, grau, dunkel = 1, 24 Neuronen): Genauigkeit 0,94 wie in Node (' + acc + ')')
    ok(pg.query_selector('.kiw-erg .kiw-zeichnen') is not None, 'nach dem Ausführen (Bewerten): Feld „Selbst ausprobieren“ mit Zeichenfläche')
    pg.evaluate("() => { const w = wgApp.kiw; w.sel = 'te'; w.selEdge = null; w.zeichne(); }"); pg.wait_for_timeout(200)
    ok(pg.query_selector('.kiw-erg .kiw-zeichnen') is not None, 'Testen: Feld „Selbst ausprobieren“ mit Zeichenfläche')
    ok('Noch leer' in pg.inner_text('.kiw-probier-aus'), 'leere Zeichenfläche: Hinweis statt Vorhersage')
    richtig = 0
    for z in STRICHE:
        k = zeichne(pg, z); print('        gezeichnet', z, '→ Modell:', k); richtig += (k == z)
        if z == '7': shot(pg, 'ziffern-sieben')
    ok(richtig >= 3, f'gezeichnete Ziffern erkannt: {richtig} von {len(STRICHE)}')
    ok(pg.query_selector_all('.kiw-probier-balken .kiw-balken').__len__() == 10, 'Balken für alle 10 Klassen')
    # Hochladen: ein Trainingsbild des Projekts als Datei
    pfad = os.path.join('/tmp', 'kiw_ziffer_upload.png')
    import base64
    open(pfad, 'wb').write(base64.b64decode(pg.evaluate("wgApp.project.images['3_001.png'].split(',')[1]")))
    with pg.expect_file_chooser() as fc: pg.click('.kiw-probier button:has-text("Bild hochladen")')
    fc.value.set_files(pfad); pg.wait_for_function("document.querySelector('.kiw-probier-klasse') && document.querySelector('.kiw-probier-klasse').textContent === '3'", timeout=5000)
    ok(True, 'hochgeladenes Bild (3_001.png) → 3')
    # Speichern ins Projekt
    zeichne(pg, '7')
    pg.click('.kiw-probier button:has-text("Ins Projekt speichern")'); pg.wait_for_timeout(200)
    pg.keyboard.press('Enter'); pg.wait_for_function("Object.keys(wgApp.project.images).some(n => n.startsWith('7_eigen_'))", timeout=5000)
    gr = pg.evaluate("(async () => { const u = wgApp.project.images['7_eigen_001.png']; const r = await wgApp.kiw.dekodiere(u); return [r.w, r.h]; })()")
    ok(gr == [32, 32], 'Ins Projekt speichern: 7_eigen_001.png in Arbeitsgröße 32 × 32')
    pg.click('text=▶ Ausführen'); pg.wait_for_function('wgApp.kiw && !wgApp.kiw.laeuft && wgApp.kiw.erg.get("d") && wgApp.kiw.erg.get("d").wert', timeout=120000)
    ok(pg.evaluate("wgApp.kiw.erg.get('d').wert.namen.length") == 601, 'nächster Lauf nimmt das gespeicherte Bild mit (601 Bilder)')
    # Hinweis bei hellen Werten
    pg.evaluate("() => { const w = wgApp.kiw; w.pl.nodes.find(n => n.id === 'px').p.normierung = '0bis1'; w.geaendert(); }")
    pg.click('text=▶ Ausführen'); pg.wait_for_function('wgApp.kiw && !wgApp.kiw.laeuft && wgApp.kiw.erg.get("q") && wgApp.kiw.erg.get("q").wert', timeout=120000)
    pg.evaluate("() => { const w = wgApp.kiw; w.sel = null; w.zeichne(); }"); pg.wait_for_timeout(150)
    ok('dunkel = 1' in pg.inner_text('.kiw-eigen'), 'Werte 0 bis 1: Hinweis auf „dunkel = 1“')
    ok(not errs, 'keine JavaScript-Fehler ' + '; '.join(errs))
    br.close()
print('\nalle Prüfungen bestanden' if not F else f'\n{F} FEHLER'); sys.exit(1 if F else 0)
