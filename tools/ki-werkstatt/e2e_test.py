#!/usr/bin/env python3
"""KI-Werkstatt – Browser-Test (Playwright/Chromium) gegen W9K Classes.
Verwendung: python3 e2e_test.py --repo <WebGreenfoot> --loesung MensaBot-Loesung.zip --vorlage MensaBot.zip [--shots ordner]
Exit 0 = alles bestanden."""
import argparse, base64, functools, http.server, os, re, socketserver, sys, threading, json
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser(); ap.add_argument('--repo', required=True); ap.add_argument('--loesung', required=True); ap.add_argument('--vorlage', required=True); ap.add_argument('--shots')
a = ap.parse_args()
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *x): pass
socketserver.ThreadingTCPServer.request_queue_size = 128  # Chrome lädt ~60 Skripte gleichzeitig; beim Standard 5 gehen Verbindungen verloren → Skript fehlt → Folgefehler („awt.Color“, „WG.ui“)
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Q, directory=os.path.expanduser(a.repo))); srv.daemon_threads = True
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:%d/bluej.html' % srv.server_address[1]
b64 = lambda f: base64.b64encode(open(f, 'rb').read()).decode()
fails = []
def ok(c, m):
    print(('ok      ' if c else 'FEHLER  ') + m)
    if not c: fails.append(m)

LOAD = """async b64 => { const bin = atob(b64), buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  const p = await WG.Project.fromZip(buf.buffer, 'MensaBot'); p.kind = wgApp.appKind; await wgApp.loadProject(p, true, { skipPluginCheck: true });
  return await wgApp.compile(true); }"""
RUN_MAIN = """async cls => { const term = () => document.querySelector('.wg-term-body').innerText; wgApp.clearTerminal();
  const C = wgApp.classes[cls]; wgApp.runner.invoke(() => C.main(WG.rt.$arr('String', [])), { text: 'main', ret: 'void' });
  for (let i = 0; i < 400; i++) { await new Promise(r => setTimeout(r, 50)); if (!wgApp.runner.running) break; } await new Promise(r => setTimeout(r, 200)); return term(); }"""
ERG = """() => { const w = wgApp.kiw; const out = {}; for (const [id, r] of w.erg) { const n = w.pl.nodes.find(x => x.id === id);
  out[n.typ] = r.fehler ? { fehler: r.fehler } : (n.typ === 'bewerten' ? { m: r.wert.bewertung.m, acc: r.wert.bewertung.genauigkeit(), prae: [0,1,2].map(k => r.wert.bewertung.praezision(k)), spez: [0,1,2].map(k => r.wert.bewertung.spezifitaet(k)) }
   : n.typ === 'testen' ? { richtig: r.wert.test.filter(x => x.erwartet === x.vorhergesagt).length, n: r.wert.test.length, tr: r.wert.trainingRichtig, trn: r.wert.trainingGesamt }
   : n.typ === 'bow' ? { woerter: r.wert.woerterbuch.gibGroesse() } : n.typ === 'trainieren' ? { mittel: r.wert.mittel } : { ok: true }); } return out; }"""

def warte_fertig(pg):
    pg.wait_for_function('wgApp.kiw && !wgApp.kiw.laeuft && wgApp.kiw.erg.size > 0', timeout=30000)

def shot(pg, name):
    if a.shots: os.makedirs(a.shots, exist_ok=True); pg.screenshot(path=os.path.join(a.shots, name))

with sync_playwright() as pw:
    br = pw.chromium.launch()
    # ---------------------------------------------------------------- 1 ohne Aktivierung
    ctx = br.new_context(viewport={'width': 1400, 'height': 900}); pg = ctx.new_page(); errs = []; reqs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('request', lambda r: reqs.append(r.url))
    pg.goto(BASE); pg.wait_for_function('window.wgApp && wgApp.project', timeout=20000); pg.wait_for_timeout(500)
    ok(not pg.query_selector('.kiw-menubtn'), 'ohne Aktivierung: kein Knopf „KI-Werkstatt“')
    ok(not any(re.search(r'ki-werkstatt/(kern|bausteine|oberflaeche)\.js|ki-werkstatt\.css', u) for u in reqs), 'ohne Aktivierung: Rechenkern/Oberfläche/CSS werden nicht geladen (nur die Anmeldung)')
    ok(pg.evaluate("WG.plugins.all.some(p => p.id === 'ki-werkstatt') && !WG.plugins.isEnabled('ki-werkstatt')"), 'Erweiterung angemeldet, Standard: aus (Bearbeiten → Erweiterungen)')
    pg.click('.wg-menubtn:has-text("Projekt")'); pg.wait_for_timeout(150); pg.hover('.wg-menu-item:has-text("Beispiele")'); pg.wait_for_timeout(250)
    ok(not pg.query_selector('.wg-menu-item:has-text("Pipeline und Java verknüpft")'), 'ohne Aktivierung: keine KI-Beispiele unter Projekt ▾ → Beispiele'); pg.keyboard.press('Escape')
    ok(not errs, 'keine Skriptfehler ohne Aktivierung ' + str(errs[:2])); ctx.close()

    # ---------------------------------------------------------------- 2 Lösung: Standardlauf
    ctx = br.new_context(viewport={'width': 1400, 'height': 900}); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept())
    pg.goto(BASE + '?plugin=ki-werkstatt'); pg.wait_for_function('window.wgApp && wgApp.project', timeout=20000)
    ok(pg.query_selector('.kiw-menubtn') is not None, 'mit ?plugin=ki-werkstatt: Knopf in der Menüleiste')
    ok(pg.evaluate(LOAD, b64(a.loesung)), 'MensaBot-Lösung geladen und übersetzt')
    pg.click('.kiw-menubtn'); pg.wait_for_selector('.kiw-host')
    ok(pg.evaluate("wgApp.kiw.pl.nodes.map(n => n.typ).join(',')") == 'daten-klasse,aufteilen,tokenisieren,bow,netz,trainieren,testen,bewerten', 'Standard-Pipeline mit „Datensatz aus Klasse“')
    shot(pg, '01-pipeline.png')
    pg.click('text=▶ Ausführen'); warte_fertig(pg)
    e = pg.evaluate(ERG)
    ok(not any('fehler' in v for v in e.values()), 'alle Bausteine ohne Fehler ' + json.dumps({k: v for k, v in e.items() if 'fehler' in v}, ensure_ascii=False))
    ok(e.get('bow', {}).get('woerter') == 204, 'Wörterbuch 204 Wörter')
    ok(e.get('testen', {}).get('tr') == 90 and e['testen']['trn'] == 90, 'Training 90 von 90')
    ok(e.get('testen', {}).get('richtig') == 23 and e['testen']['n'] == 30, 'Test 23 von 30')
    ok(e.get('bewerten', {}).get('m') == [[7, 1, 2], [0, 8, 2], [1, 1, 8]], 'Konfusionsmatrix 7 1 2 · 0 8 2 · 1 1 8')
    txt = pg.inner_text('.kiw-erg')
    ok('Überanpassung' in txt, 'Hinweis auf Überanpassung (100 % vs. 77 %) im Ergebnis')
    shot(pg, '02-ergebnis.png')
    # Ergebnis eines anderen Bausteins
    pg.click('.kiw-node[data-id="tr"] .kiw-nkopf'); pg.wait_for_timeout(200)
    ok(pg.query_selector('.kiw-kurve') is not None, 'Trainieren zeigt die Fehlerkurve'); shot(pg, '03-fehlerkurve.png')
    js = pg.evaluate("wgApp.project.texts['ki-werkstatt.json']")
    ok(js and json.loads(js)['nodes'][0]['typ'] == 'daten-klasse', 'Pipeline in ki-werkstatt.json im Projekt gespeichert')
    # Java-Export
    pg.click('text=⤓ Als Java (Pipeline.java)'); pg.wait_for_function("!!(wgApp.project.files['Pipeline.java'] && wgApp.classes && wgApp.classes.Pipeline)", timeout=20000)
    src = pg.evaluate("wgApp.project.files['Pipeline.java']")
    out = pg.evaluate(RUN_MAIN, 'Pipeline')
    ok('Wörterbuch: 204 Wörter' in out and 'Trainingsdaten richtig: 90 von 90' in out and 'Testdaten richtig: 23 von 30' in out, 'Pipeline.java läuft in W9K Classes: 204 Wörter, 90/90, 23/30')
    acc = re.search(r'Genauigkeit: ([\d.,]+) %', out)
    ok(acc and acc.group(1).replace(',', '.') == '76.7', 'Pipeline.java: Genauigkeit 76,7 % wie in der Werkstatt')
    pr = re.findall(r'Präzision ([\d.,]+) %, Spezifität ([\d.,]+) %', out)
    want = [('%.1f' % (x * 100), '%.1f' % (y * 100)) for x, y in zip(e['bewerten']['prae'], e['bewerten']['spez'])]
    ok([(p.replace(',', '.'), s.replace(',', '.')) for p, s in pr] == want, 'Pipeline.java: Präzision/Spezifität je Klasse wie in der Werkstatt ' + str(pr))
    ok(not re.search(r'sigmoid|istBuchstabe|trainiereSchritt|charAt|toLowerCase', src), 'Pipeline.java enthält keine Lösung der Lücken A–G (nur Aufrufe der Projektklassen)')
    open('/tmp/Pipeline-klasse.java', 'w').write(src)
    # ZIP-Rundreise
    rt_ok = pg.evaluate("""async () => { const b = await wgApp.project.toZipBlob(); const p = await WG.Project.fromZip(await b.arrayBuffer(), 'x'); return !!(p.texts['ki-werkstatt.json'] && JSON.parse(p.texts['ki-werkstatt.json']).nodes.length === 8); }""")
    ok(rt_ok, 'ZIP-Export/-Import behält ki-werkstatt.json')

    # ---------------------------------------------------------------- 3 Unteranpassung
    pg.click('.kiw-menubtn'); pg.wait_for_selector('.kiw-host')
    pg.evaluate("() => { const n = wgApp.kiw.pl.nodes.find(n => n.typ === 'netz'); n.p.verdeckt = 1; n.p.durchlaeufe = 2; wgApp.kiw.geaendert(); }")
    pg.click('text=▶ Ausführen'); warte_fertig(pg)
    pg.click('.kiw-node[data-id="te"] .kiw-nkopf'); pg.wait_for_timeout(200)
    ok('Unteranpassung' in pg.inner_text('.kiw-erg'), 'Hinweis auf Unteranpassung bei 1 Neuron / 2 Durchläufen'); shot(pg, '04-unteranpassung.png')

    # ---------------------------------------------------------------- 4 zufällige Aufteilung + Export identisch
    pg.evaluate("() => { const w = wgApp.kiw; const n = w.pl.nodes.find(n => n.typ === 'netz'); Object.assign(n.p, { verdeckt: 6, durchlaeufe: 40, lernrate: 0.3, startwert: 7 }); const a = w.pl.nodes.find(n => n.typ === 'aufteilen'); Object.assign(a.p, { modus: 'zufall', anteil: 0.3, geschichtet: true, startwert: 5 }); w.geaendert(); }")
    pg.click('text=▶ Ausführen'); warte_fertig(pg); e2 = pg.evaluate(ERG)
    pg.click('text=⤓ Als Java (Pipeline.java)'); pg.wait_for_timeout(300)
    if pg.query_selector('.wg-dialog'):  # Pipeline.java existiert → Name bestätigen = überschreiben
        pg.click('.wg-dialog .wg-btn.primary')
    pg.wait_for_function("!!(wgApp.project.files['Pipeline.java'].includes('STARTWERT_AUFTEILUNG') && wgApp.classes.Pipeline)", timeout=20000); pg.wait_for_timeout(500)
    out2 = pg.evaluate(RUN_MAIN, 'Pipeline')
    m = re.search(r'Daten: (\d+) Trainings- und (\d+) Testsätze', out2); t = re.search(r'Testdaten richtig: (\d+) von (\d+)', out2); tr = re.search(r'Trainingsdaten richtig: (\d+) von (\d+)', out2)
    ok(m and t and tr and int(t.group(1)) == e2['testen']['richtig'] and int(t.group(2)) == e2['testen']['n'] and int(tr.group(1)) == e2['testen']['tr'], f"zufällig geschichtet (30 %, Startwert 5): Werkstatt {e2['testen']['richtig']}/{e2['testen']['n']} = Pipeline.java {t and t.group(0)}")
    ok(m and int(m.group(2)) == 36, 'geschichtete Aufteilung in Java: 84 / 36 Sätze ' + (m.group(0) if m else out2[-300:]))
    ok(not errs, 'keine Skriptfehler ' + str(errs[:3])); ctx.close()

    # ---------------------------------------------------------------- 5 Vorlage (Lücken offen)
    ctx = br.new_context(viewport={'width': 1400, 'height': 900}); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept())
    pg.goto(BASE + '?plugin=ki-werkstatt'); pg.wait_for_function('window.wgApp && wgApp.project', timeout=20000)
    pg.evaluate(LOAD, b64(a.vorlage)); pg.click('.kiw-menubtn'); pg.wait_for_selector('.kiw-host')
    pg.click('text=▶ Ausführen'); warte_fertig(pg); e3 = pg.evaluate(ERG)
    ok(e3.get('bewerten', {}).get('m') == [[7, 1, 2], [0, 8, 2], [1, 1, 8]], 'Vorlage: Werkstatt rechnet mit eigenem Kern (Daten aus der Klasse Datensatz)')
    pg.click('text=⤓ Als Java (Pipeline.java)'); pg.wait_for_function("!!wgApp.project.files['Pipeline.java']", timeout=20000); pg.wait_for_timeout(800)
    src3 = pg.evaluate("wgApp.project.files['Pipeline.java']")
    ok(src3 == open('/tmp/Pipeline-klasse.java').read().replace('', ''), 'Vorlage: dieselbe Pipeline.java wie bei der Lösung – sie ruft die (noch lückenhaften) Klassen der SuS auf')
    out3 = pg.evaluate(RUN_MAIN, 'Pipeline')
    t3 = re.search(r'Testdaten richtig: (\d+) von (\d+)', out3)
    ok(t3 is not None and int(t3.group(1)) != 23, 'Vorlage: Pipeline.java zeigt das (schlechte) Ergebnis der Lücken-Klassen: ' + (t3.group(0) if t3 else out3[-200:]))
    ok(not errs, 'keine Skriptfehler (Vorlage) ' + str(errs[:3])); ctx.close()

    # ---------------------------------------------------------------- 6 leeres Projekt, CSV, iPad (Touch)
    ctx = br.new_context(viewport={'width': 1180, 'height': 820}, has_touch=True, is_mobile=False, user_agent='Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1')
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept())
    pg.goto(BASE + '?plugin=ki-werkstatt'); pg.wait_for_function('window.wgApp && wgApp.project', timeout=20000)
    pg.evaluate("async () => { await wgApp.loadProject(wgApp.emptyProject('Leer'), true, { skipPluginCheck: true }); }")
    pg.tap('.kiw-menubtn'); pg.wait_for_selector('.kiw-host')
    ok(pg.evaluate("wgApp.kiw.pl.nodes.length") == 0 and 'Projekt ▾ → Beispiele' in pg.inner_text('.kiw-status'), 'leeres Projekt: leere Pipeline mit Hinweis auf Projekt ▾ → Beispiele')
    pg.evaluate("() => wgApp.kiw.ersetze(WG.kiw.bausteine.standardPipeline('csv'))")
    # Verbindung per Antippen lösen und neu ziehen: Kante Netz → Trainieren löschen, dann neu verbinden
    pg.evaluate("() => { const w = wgApp.kiw; w.pl.edges = w.pl.edges.filter(e => !(e.von === 'm')); w.geaendert(); }")
    pg.tap('.kiw-node[data-id="m"] .kiw-port.aus'); pg.wait_for_timeout(150)
    ok(pg.query_selector('.kiw-node[data-id="tr"] .kiw-port.ein[data-port="1"].passt') is not None, 'Touch: nach Antippen des Ausgangs ist der passende Eingang hervorgehoben')
    ok(pg.query_selector('.kiw-node[data-id="tr"] .kiw-port.ein[data-port="0"].passt') is None, 'Touch: unpassender Eingang (Merkmale) nicht hervorgehoben')
    pg.tap('.kiw-node[data-id="tr"] .kiw-port.ein[data-port="1"]'); pg.wait_for_timeout(150)
    ok(pg.evaluate("wgApp.kiw.pl.edges.some(e => e.von === 'm' && e.nach === 'tr' && e.port === 1)"), 'Touch: Verbindung Netz → Trainieren per Antippen hergestellt')
    pg.tap('text=▶ Ausführen'); warte_fertig(pg); e4 = pg.evaluate(ERG)
    ok('bewerten' in e4 and 'fehler' not in e4['bewerten'], 'CSV-Pipeline läuft ' + json.dumps(e4.get('bewerten', {}), ensure_ascii=False)[:120])
    # Typprüfung
    r = pg.evaluate("() => WG.kiw.bausteine.pruefeVerbindung(wgApp.kiw.pl, 'd', 'b', 0)")
    ok(r and 'braucht Tokens' in r, 'falsche Verbindung wird mit Begründung abgelehnt: ' + str(r))
    # Hinzufügen per Palette
    n0 = pg.evaluate('wgApp.kiw.pl.nodes.length'); pg.tap('text=+ Bewerten'); pg.wait_for_timeout(150)
    ok(pg.evaluate('wgApp.kiw.pl.nodes.length') == n0 + 1, 'Baustein per Antippen in der Palette hinzugefügt')
    pg.keyboard.press('Delete'); pg.wait_for_timeout(100)
    ok(pg.evaluate('wgApp.kiw.pl.nodes.length') == n0, 'ausgewählten Baustein mit Entf gelöscht')
    shot(pg, '05-ipad.png')
    # Java-Export ohne MensaBot-Klassen → klare Meldung
    pg.tap('text=⤓ Als Java (Pipeline.java)'); pg.wait_for_selector('.wg-dialog'); dlg = pg.inner_text('.wg-dialog')
    ok('Klassifikator fehlt' in dlg, 'Export ohne Projektklassen: verständliche Meldung')
    pg.click('.wg-dialog .wg-btn.primary')
    ok(not errs, 'keine Skriptfehler (iPad) ' + str(errs[:3])); ctx.close()

    # ---------------------------------------------------------------- 7 Lehrkraft-Sperre
    ctx = br.new_context(viewport={'width': 1400, 'height': 900}); pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE + '?plugin=ki-werkstatt'); pg.wait_for_function('window.wgApp && wgApp.project', timeout=20000)
    pg.evaluate("""async () => { const p = wgApp.emptyProject('Gesperrt'); const sp = WG.kiw ? null : null; p.texts['ki-werkstatt.json'] = JSON.stringify({ version: 1, erlaubteBausteine: ['daten-csv', 'aufteilen', 'tokenisieren', 'bow'], codeExport: false, nodes: [], edges: [] }); await wgApp.loadProject(p, true, { skipPluginCheck: true }); }""")
    pg.click('.kiw-menubtn'); pg.wait_for_selector('.kiw-host')
    labels = pg.eval_on_selector_all('.kiw-pbtn', 'els => els.map(e => e.textContent)')
    ok(len(labels) == 4 and pg.is_hidden('text=⤓ Als Java (Pipeline.java)'), 'Lehrkraft-Sperre: nur erlaubte Bausteine, kein Java-Export ' + str(labels))
    ok(not errs, 'keine Skriptfehler (Sperre)'); ctx.close()
    br.close()
srv.shutdown()
print('\nErgebnis: ' + ('alle Tests bestanden' if not fails else '%d FEHLER: %s' % (len(fails), '; '.join(fails))))
sys.exit(1 if fails else 0)
