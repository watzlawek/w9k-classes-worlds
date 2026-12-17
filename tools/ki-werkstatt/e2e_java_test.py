#!/usr/bin/env python3
"""KI-Werkstatt – Browser-Test der Verknüpfung mit Java (Pipeline.java ⇄ Werkstatt), Playwright/Chromium gegen W9K Classes.
Verwendung: python3 e2e_java_test.py --repo <WebGreenfoot> --beispiel KI-Pipeline-Java.zip [--shots ordner]
Exit 0 = alles bestanden."""
import argparse, base64, functools, http.server, os, re, socketserver, sys, threading
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser(); ap.add_argument('--repo', required=True); ap.add_argument('--beispiel', required=True); ap.add_argument('--shots')
a = ap.parse_args()
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *x): pass
socketserver.ThreadingTCPServer.request_queue_size = 128  # Chrome lädt ~60 Skripte gleichzeitig; beim Standard 5 gehen Verbindungen verloren → Skript fehlt → Folgefehler („awt.Color“, „WG.ui“)
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Q, directory=os.path.expanduser(a.repo))); srv.daemon_threads = True
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:%d/bluej.html?plugin=ki-werkstatt' % srv.server_address[1]
fails = []
def ok(c, m):
    print(('ok      ' if c else 'FEHLER  ') + m)
    if not c: fails.append(m)
def shot(pg, name):
    if a.shots: os.makedirs(a.shots, exist_ok=True); pg.screenshot(path=os.path.join(a.shots, name))

LOAD = """async b64 => { const bin = atob(b64), buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  const p = await WG.Project.fromZip(buf.buffer, 'KI-Pipeline-Java'); p.kind = wgApp.appKind; await wgApp.loadProject(p, true, { skipPluginCheck: true });
  return await wgApp.compile(true); }"""
MAIN = """async cls => { wgApp.clearTerminal(); if (wgApp.dirty.size) await wgApp.compile(true); const C = wgApp.classes[cls]; wgApp.runner.invoke(() => C.main(WG.rt.$arr('String', [])), { text: 'main', ret: 'void' });
  for (let i = 0; i < 1200; i++) { await new Promise(r => setTimeout(r, 50)); if (!wgApp.runner.running) break; } await new Promise(r => setTimeout(r, 200));
  return document.querySelector('.wg-term-body').innerText; }"""
ERG = """() => { const w = wgApp.kiw, o = {}; for (const [id, r] of w.erg) { const n = w.pl.nodes.find(x => x.id === id); if (!n) continue;
  o[n.typ] = r.fehler ? { fehler: r.fehler } : n.typ === 'testen' ? { richtig: r.wert.test.filter(x => x.erwartet === x.vorhergesagt).length, n: r.wert.test.length, tr: r.wert.trainingRichtig }
  : n.typ === 'bewerten' ? { m: r.wert.bewertung.m } : n.typ === 'trainieren' ? { mittel: r.wert.mittel } : n.typ === 'bow' ? { woerter: r.wert.woerterbuch.gibGroesse() } : {}; } return o; }"""
def lauf(pg):
    pg.click('text=▶ Ausführen'); pg.wait_for_function('wgApp.kiw && !wgApp.kiw.laeuft && wgApp.kiw.erg.size > 0', timeout=90000); return pg.evaluate(ERG)
def werkstatt(pg):
    if not pg.query_selector('.kiw-host'): pg.click('.kiw-menubtn'); pg.wait_for_selector('.kiw-host')
def zu(pg):
    if pg.query_selector('.kiw-host'): pg.click('.kiw-bar >> text=✕ Schließen'); pg.wait_for_timeout(300)
def java_aus(t):
    """Ausgabe von KIPipeline → (richtig, n, training, matrix, fehler-Text)"""
    m = re.search(r'Testen: (\d+) von (\d+) richtig.*?(?:Training (\d+) von \d+)?\n', t)
    mat = [list(map(int, x.split())) for x in re.findall(r'^  (?:positiv|neutral|negativ): ((?:\d+ ?)+)$', t, re.M)]
    f = re.search(r'Fehler im letzten Durchlauf (\S+)', t)
    return (int(m.group(1)), int(m.group(2)), int(m.group(3)) if m.group(3) else None, mat, f.group(1) if f else None) if m else None
def setze_java(pg, alt, neu):
    """wie Tippen im Editor: Text ersetzen, Datei als geändert markieren"""
    return pg.evaluate("""([a, b]) => { const f = 'Pipeline.java', s = wgApp.project.files[f]; if (!s.includes(a)) return false;
      wgApp.project.files[f] = s.replace(a, b); wgApp.markDirty(f); if (wgApp.editor && wgApp.editor.reloadFile) wgApp.editor.reloadFile(f); return true; }""", [alt, neu])

with sync_playwright() as pw:
    br = pw.chromium.launch()
    ctx = br.new_context(viewport={'width': 1400, 'height': 900}); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept())
    pg.goto(BASE); pg.wait_for_function('window.wgApp && wgApp.project', timeout=20000)
    ok(pg.evaluate(LOAD, base64.b64encode(open(a.beispiel, 'rb').read()).decode()), 'Beispielprojekt geladen und übersetzt (KIPipeline, Pipeline, Datensatz)')
    t = pg.evaluate(MAIN, 'Pipeline'); j0 = java_aus(t)
    ok(j0 and j0[:4] == (23, 30, 90, [[7, 1, 2], [0, 8, 2], [1, 1, 8]]) and j0[4] == '0,000429', 'Java (W9K Classes): Pipeline.main → 23/30, Training 90/90, Matrix wie in der Werkstatt ' + str(j0))
    werkstatt(pg)
    ok('verknüpft mit Pipeline.java' in pg.inner_text('.kiw-java'), 'Werkstatt zeigt „☕ verknüpft mit Pipeline.java“')
    e = lauf(pg); ok(e.get('testen', {}).get('richtig') == 23 and e['bewerten']['m'] == j0[3], 'Werkstatt: 23/30, gleiche Matrix wie Java')
    shot(pg, 'java-1-verknuepft.png')
    zu(pg)
    # ---------------- Java → Werkstatt
    ok(setze_java(pg, 'p.tokenisieren();', 'p.tokenisieren();\n        p.stemming();   // neu: Wortformen\n        p.bigramme(true);') and setze_java(pg, 'p.neuronalesNetz(8, 0.5, 100, 42);', 'p.neuronalesNetz(16, 0.5, 60, 7);'),
       'Pipeline.java von Hand geändert (Stemming, Bigramme, 16 Neuronen, 60 Durchläufe, Startwert 7)')
    werkstatt(pg); pg.wait_for_timeout(300)
    typen = pg.evaluate("wgApp.kiw.pl.nodes.map(n => n.typ).join()"); netz = pg.evaluate("wgApp.kiw.pl.nodes.find(n => n.typ === 'netz').p")
    ok(typen == 'daten-klasse,aufteilen,tokenisieren,stemming,bigramme,bow,netz,trainieren,testen,bewerten' and (netz['verdeckt'], netz['durchlaeufe'], netz['startwert']) == (16, 60, 7),
       'Werkstatt hat die Änderungen übernommen (10 Bausteine, Netz 16/60/7)')
    ok('// neu: Wortformen' in pg.evaluate("wgApp.project.files['Pipeline.java']"), 'Kommentar im Java-Bereich bleibt beim Übernehmen erhalten')
    e = lauf(pg); zu(pg)
    j = java_aus(pg.evaluate(MAIN, 'Pipeline'))
    ok(j and e['testen']['richtig'] == j[0] and e['testen']['tr'] == j[2] and e['bewerten']['m'] == j[3], 'geänderte Pipeline: Werkstatt und Java gleich (%s/30)' % (j and j[0]))
    # ---------------- Werkstatt → Java
    werkstatt(pg)
    pg.evaluate("() => { const w = wgApp.kiw, n = w.pl.nodes.find(n => n.typ === 'bigramme'); w.loescheKnoten(n.id); }")
    st = pg.evaluate("wgApp.kiw.pl.nodes.map(n => n.typ).join()")
    # Löschen trennt die Kette → Java bleibt unverändert, Hinweis
    ok('bleibt unverändert' in pg.inner_text('.kiw-java') and 'p.bigramme(true);' in pg.evaluate("wgApp.project.files['Pipeline.java']"), 'Kette unterbrochen (Baustein gelöscht): Pipeline.java bleibt, Hinweis in der Leiste')
    pg.evaluate("""() => { const w = wgApp.kiw, st = w.pl.nodes.find(n => n.typ === 'stemming'), bow = w.pl.nodes.find(n => n.typ === 'bow');
      w.pl.edges.push({ von: st.id, nach: bow.id, port: 0 }); const nz = w.pl.nodes.find(n => n.typ === 'netz'); nz.p.verdeckt = 8; nz.p.durchlaeufe = 100; nz.p.startwert = 42; w.geaendert(); }""")
    src = pg.evaluate("wgApp.project.files['Pipeline.java']")
    ok('p.bigramme' not in src and 'p.neuronalesNetz(8, 0.5, 100, 42);' in src and 'p.stemming();' in src, 'Werkstatt geändert (Bigramme weg, Netz 8/100/42) → Pipeline.java sofort neu geschrieben')
    e = lauf(pg); zu(pg)
    j = java_aus(pg.evaluate(MAIN, 'Pipeline'))
    ok(j and (e['testen']['richtig'], e['testen']['tr']) == (j[0], j[2]) and e['bewerten']['m'] == j[3] and j[0] == 23, 'nach Werkstatt-Änderung: Java und Werkstatt gleich (Stemming → 23/30)')
    # ---------------- Fehler im Java-Bereich
    setze_java(pg, 'p.stemming();', 'p.stemming(;')
    werkstatt(pg); pg.wait_for_timeout(200)
    t = pg.inner_text('.kiw-java')
    ok('Zeile 20' in t and 'konflikt' in pg.get_attribute('.kiw-java', 'class'), 'Fehler in Pipeline.java: Leiste nennt Datei und Zeile (%s)' % t[:80])
    pg.evaluate("() => { const n = wgApp.kiw.pl.nodes.find(n => n.typ === 'netz'); n.p.verdeckt = 4; wgApp.kiw.geaendert(); }")
    ok('p.stemming(;' in pg.evaluate("wgApp.project.files['Pipeline.java']"), 'solange der Fehler besteht, überschreibt die Werkstatt Pipeline.java nicht')
    shot(pg, 'java-2-konflikt.png')
    setze_java(pg, 'p.stemming(;', 'p.stemming();'); pg.wait_for_timeout(1600)
    ok('verknüpft' in pg.inner_text('.kiw-java') and pg.evaluate("wgApp.kiw.pl.nodes.find(n => n.typ === 'netz').p.verdeckt") == 8, 'Fehler behoben → Werkstatt übernimmt Pipeline.java wieder (live, ohne Neuöffnen)')
    ok(not errs, 'keine Skriptfehler ' + str(errs[:2]))
    ctx.close()

    # ---------------- Beispiel „Mensa-Rückmeldungen: Pipeline“ über Projekt ▾ → Beispiele, dann aus der CSV-Pipeline verknüpfen
    ctx = br.new_context(viewport={'width': 1400, 'height': 900}); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept())
    pg.goto(BASE); pg.wait_for_function('window.wgApp && wgApp.project', timeout=20000)
    pg.click('.wg-menubtn:has-text("Projekt")'); pg.wait_for_timeout(150); pg.hover('.wg-menu-item:has-text("Beispiele")'); pg.wait_for_timeout(300)
    ok(pg.query_selector('.wg-menu-header:has-text("KI-Werkstatt")') is not None and pg.query_selector('.wg-menu-item:has-text("Pipeline und Java verknüpft")') is not None,
       'Projekt ▾ → Beispiele: Gruppe „KI-Werkstatt“ mit beiden Beispielen')
    shot(pg, 'java-0-beispiele.png')
    pg.click('.wg-menu-item:has-text("Mensa-Rückmeldungen: Pipeline")')
    if pg.query_selector('.wg-dialog'): pg.click('.wg-dialog .wg-btn.primary')
    pg.wait_for_selector('.kiw-host', timeout=20000)
    ok(pg.evaluate("wgApp.project.name") == 'Mensa-Rückmeldungen: Pipeline' and pg.evaluate("wgApp.kiw.pl.nodes.length") == 8, 'Beispiel geöffnet, Werkstatt geht von selbst auf (8 Bausteine)')
    ok('Standard-Pipeline' not in ' '.join(pg.evaluate("[...document.querySelectorAll('.wg-menu-item')].map(x => x.textContent)") or []), 'kein Menüpunkt „Standard-Pipeline (MensaBot)“ mehr')
    pg.click('text=Pipeline ▾'); pg.wait_for_timeout(150)
    ok(not pg.query_selector('.wg-menu-item:has-text("Standard-Pipeline")'), 'Pipeline ▾ ohne „Standard-Pipeline (MensaBot) laden“'); pg.evaluate('WG.ui.closeMenu()')
    e0 = lauf(pg)
    pg.click('text=Pipeline ▾'); pg.click('.wg-menu-item:has-text("Mit Java verknüpfen")'); pg.wait_for_selector('.wg-dialog'); pg.click('.wg-dialog .wg-btn.primary')
    pg.wait_for_function("!!(wgApp.classes && wgApp.classes.Pipeline && wgApp.classes.Daten && wgApp.classes.KIPipeline)", timeout=30000)
    ok(True, 'Mit Java verknüpfen: Daten.java, KIPipeline.java, Pipeline.java angelegt und übersetzt')
    ok(pg.evaluate("wgApp.kiw.pl.nodes[0].typ + ':' + wgApp.kiw.pl.nodes[0].p.klasse") == 'daten-klasse:Daten', 'Datenbaustein liest jetzt aus Daten.java')
    e = lauf(pg); zu(pg)
    j = java_aus(pg.evaluate(MAIN, 'Pipeline'))
    ok(j and e['testen']['richtig'] == e0['testen']['richtig'] == j[0] == 23 and e['bewerten']['m'] == j[3], 'Mensa-Beispiel verknüpft: vorher = nachher = Java (%s/%s)' % (j and j[0], j and j[1]))
    shot(pg, 'java-3-klassen.png')
    ok(not errs, 'keine Skriptfehler ' + str(errs[:2]))
    br.close()
print('\n%d Fehler' % len(fails) if fails else '\nErgebnis: alle Tests bestanden')
sys.exit(1 if fails else 0)
