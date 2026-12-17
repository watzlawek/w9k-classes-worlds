#!/usr/bin/env python3
"""KI-Werkstatt Phasen 2–4 – Browser-Test (Playwright/Chromium) gegen W9K Classes.
python3 e2e_phase2_test.py --repo <WebGreenfoot> --loesung MensaBot-Loesung.zip --vorlage MensaBot.zip [--shots ordner]"""
import argparse, base64, functools, http.server, os, re, socketserver, sys, threading, json, io, zipfile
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
def shot(pg, name):
    if a.shots: os.makedirs(a.shots, exist_ok=True); pg.screenshot(path=os.path.join(a.shots, name))
LOAD = """async b64 => { const bin = atob(b64), buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  const p = await WG.Project.fromZip(buf.buffer, 'MensaBot'); p.kind = wgApp.appKind; await wgApp.loadProject(p, true, { skipPluginCheck: true }); return await wgApp.compile(true); }"""
ERG = """() => { const w = wgApp.kiw; const out = {}; for (const [id, r] of w.erg) out[id] = r.fehler ? { fehler: r.fehler } : r.wert.bewertung ? { m: r.wert.bewertung.m } : Array.isArray(r.wert.test) ? { richtig: r.wert.test.filter(x => x.erwartet === x.vorhergesagt).length, ausgabe: r.wert.test.map(x => x.ausgabe) } : r.wert.woerterbuch ? { woerter: r.wert.woerterbuch.gibGroesse() } : { ok: true }; return out; }"""
def lauf(pg):
    pg.click('text=▶ Ausführen'); pg.wait_for_function('wgApp.kiw && !wgApp.kiw.laeuft && wgApp.kiw.erg.size > 0', timeout=60000); return pg.evaluate(ERG)
def oeffne(pg):
    if not pg.query_selector('.kiw-host'): pg.click('.kiw-menubtn'); pg.wait_for_selector('.kiw-host')
def menu(pg, text):
    pg.click('text=Pipeline ▾'); pg.click('.wg-menu-item:has-text("%s")' % text)

with sync_playwright() as pw:
    br = pw.chromium.launch()
    # ---------------------------------------------------------------- Phase 2: eigene Methoden (Lösung)
    ctx = br.new_context(viewport={'width': 1400, 'height': 900}); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept())
    pg.add_init_script("window.__worker = 0; const W0 = window.Worker; window.Worker = class extends W0 { constructor(...a) { super(...a); window.__worker++; } };")
    pg.goto(BASE + '?plugin=ki-werkstatt'); pg.wait_for_function('window.wgApp && wgApp.project', timeout=20000)
    pg.evaluate(LOAD, b64(a.loesung)); oeffne(pg)
    e0 = lauf(pg)
    ok(pg.evaluate('window.__worker') >= 1, 'Training lief im Web Worker')
    pg.evaluate("wgApp.kiw.ohneWorker = true"); e0b = lauf(pg); pg.evaluate("wgApp.kiw.ohneWorker = false")
    ok(e0['te']['ausgabe'] == e0b['te']['ausgabe'], 'mit und ohne Web Worker bitgleiche Ausgaben')
    pg.evaluate("() => { for (const n of wgApp.kiw.pl.nodes) if (WG.kiw.bausteine.PROJEKT[n.typ]) n.p.quelle = 'projekt'; wgApp.kiw.geaendert(); }")
    e1 = lauf(pg)
    ok(not any('fehler' in v for v in e1.values()), 'alle fünf Bausteine mit „eigener Methode“ (Lösung) laufen ' + json.dumps({k: v for k, v in e1.items() if 'fehler' in v}, ensure_ascii=False)[:300])
    ok(e1.get('q', {}).get('m') == [[7, 1, 2], [0, 8, 2], [1, 1, 8]] and e1['b']['woerter'] == 204, 'eigene Methoden der Lösung: 204 Wörter, Matrix 7 1 2 · 0 8 2 · 1 1 8 (wie eingebaut)')
    md = max(abs(x - y) for r1, r0 in zip(e1['te']['ausgabe'], e0['te']['ausgabe']) for x, y in zip(r1, r0))
    ok(md < 1e-12, f'Ausgaben eigenes Netz vs. Werkstatt: Abweichung {md:.1e} (Math.exp des Browsers statt fdlibm)')
    ok(pg.query_selector('.kiw-eigentag') is not None and pg.query_selector('.kiw-node.selbsttest') is None, 'Bausteine zeigen „★ eigene Methode“, Selbsttest ohne Fehler → nicht rot')
    shot(pg, '10-eigene-methoden.png')
    # ---------------------------------------------------------------- Modus B, Rückweg
    pg.evaluate("() => { for (const n of wgApp.kiw.pl.nodes) if (n.p.quelle) n.p.quelle = 'eingebaut'; wgApp.kiw.geaendert(); }")
    lauf(pg)
    menu(pg, 'Trainiertes Netz einfrieren'); pg.wait_for_selector('.wg-dialog'); pg.click('.wg-dialog .wg-btn.primary')
    pg.wait_for_function("!!(wgApp.classes && wgApp.classes.TrainiertesModell)", timeout=30000)
    vgl = pg.evaluate("""() => { const C = wgApp.classes.TrainiertesModell, m = wgApp.meta.TrainiertesModell.methods.find(x => x.name === 'gibAusgabe');
       const t = ['Die Lasagne war heute richtig lecker.', 'Das Essen war kalt und fade.', 'Heute gab es Nudeln mit Tomatensoße.'];
       return t.map(s => Array.from(C[m.jsName](s))); }""")
    oeffne(pg); lauf(pg)
    ref = pg.evaluate("() => { const tr = wgApp.kiw.erg.get('tr').wert, wb = tr.merkmale.woerterbuch, K = WG.kiw.kern; return ['Die Lasagne war heute richtig lecker.', 'Das Essen war kalt und fade.', 'Heute gab es Nudeln mit Tomatensoße.'].map(s => tr.ausgabe(wb.gibMerkmale(K.tokenisiere(s)))); }")
    ok(all(abs(x - y) < 1e-12 for r1, r0 in zip(vgl, ref) for x, y in zip(r1, r0)), 'TrainiertesModell.java in W9K Classes: gleiche Ausgaben wie die Werkstatt')
    pg.click('text=⤓ Als Java (Pipeline.java)'); pg.wait_for_function("!!(wgApp.classes && wgApp.classes.Pipeline)", timeout=30000)
    oeffne(pg); pg.evaluate("() => { const w = wgApp.kiw; w.pl.nodes.find(n => n.typ === 'netz').p.verdeckt = 3; w.geaendert(); }")
    menu(pg, 'Aus Pipeline.java übernehmen'); pg.wait_for_selector('.wg-dialog'); pg.click('.wg-dialog .wg-btn.primary'); pg.wait_for_timeout(300)
    ok(pg.evaluate("wgApp.kiw.pl.nodes.find(n => n.typ === 'netz').p.verdeckt") == 8, 'Rückweg: Pipeline aus Pipeline.java übernommen (Änderung rückgängig)')
    pg.evaluate("() => { wgApp.project.files['Pipeline.java'] = wgApp.project.files['Pipeline.java'].replace('VERDECKT = 8;', 'VERDECKT = 9;'); }")
    menu(pg, 'Aus Pipeline.java übernehmen'); pg.wait_for_selector('.wg-dialog'); t = pg.inner_text('.wg-dialog')
    ok('getrennt' in t, 'Rückweg: von Hand geänderter Code wird erkannt („Code und Pipeline haben sich getrennt“)'); pg.click('.wg-dialog .wg-btn:not(.primary)')
    # ---------------------------------------------------------------- Abbrechen
    pg.evaluate("() => { const n = wgApp.kiw.pl.nodes.find(n => n.typ === 'netz'); n.p.verdeckt = 64; n.p.durchlaeufe = 2000; wgApp.kiw.geaendert(); }")
    pg.click('text=▶ Ausführen'); pg.wait_for_selector('text=■ Abbrechen', state='visible'); pg.wait_for_timeout(400); pg.click('text=■ Abbrechen')
    pg.wait_for_function('!wgApp.kiw.laeuft', timeout=20000)
    ok('Abgebrochen' in pg.inner_text('.kiw-status'), 'langes Training lässt sich abbrechen (Worker beendet)')
    # ---------------------------------------------------------------- Phase 3: Bausteine
    pg.evaluate("() => { const w = wgApp.kiw; const n = w.pl.nodes.find(n => n.typ === 'netz'); n.typ = 'baum'; n.p = WG.kiw.bausteine.std('baum'); w.geaendert(); }")
    e2 = lauf(pg); pg.click('.kiw-node[data-id="tr"] .kiw-nkopf'); pg.wait_for_timeout(200)
    ok('fehler' not in e2.get('q', {}) and pg.query_selector('.kiw-baum') is not None, 'Entscheidungsbaum: läuft, Baum wird als Fragen angezeigt ' + str(e2.get('q', {}).get('m'))); shot(pg, '11-baum.png')
    pg.evaluate("() => { const w = wgApp.kiw; const n = w.pl.nodes.find(n => n.typ === 'baum'); n.typ = 'knn'; n.p = WG.kiw.bausteine.std('knn'); w.geaendert(); }")
    e3 = lauf(pg); pg.click('.kiw-node[data-id="tr"] .kiw-nkopf'); pg.wait_for_timeout(200)
    ok('fehler' not in e3.get('q', {}) and 'nächsten Nachbarn' in pg.inner_text('.kiw-erg'), 'k-NN: läuft, Nachbarn eines Testsatzes werden angezeigt ' + str(e3.get('q', {}).get('m')))
    # Stoppwörter/Stemming/Bigramme über die Palette einfügen und verbinden
    pg.evaluate("""() => { const w = wgApp.kiw; const n = w.pl.nodes.find(n => n.typ === 'knn'); n.typ = 'netz'; n.p = WG.kiw.bausteine.std('netz');
       w.pl.edges = w.pl.edges.filter(e => !(e.von === 't' && e.nach === 'b')); w.geaendert(); }""")
    for t in ['Stoppwörter', 'Stemming', 'Bigramme']:
        pg.click('.kiw-pbtn:has-text("%s")' % t); pg.wait_for_timeout(100)
    ids = pg.evaluate("wgApp.kiw.pl.nodes.slice(-3).map(n => n.id)")
    kette = ['t'] + ids + ['b']
    for von, nach in zip(kette, kette[1:]):
        pg.click(f'.kiw-node[data-id="{von}"] .kiw-port.aus'); pg.click(f'.kiw-node[data-id="{nach}"] .kiw-port.ein[data-port="0"]'); pg.wait_for_timeout(80)
    e4 = lauf(pg)
    ok(not any('fehler' in v for v in e4.values()) and e4['b']['woerter'] > 204, f'Stoppwörter → Stemming → Bigramme per Antippen verbunden, läuft ({e4["b"]["woerter"]} Merkmale mit Wortpaaren)')
    pg.click(f'.kiw-node[data-id="{ids[2]}"] .kiw-nkopf'); pg.wait_for_timeout(150)
    ok('_' in pg.inner_text('.kiw-erg'), 'Ergebnis „Bigramme“ zeigt Wortpaare (nicht_lecker …)'); shot(pg, '12-aufbereitung.png')
    # Annotieren
    pg.click('.kiw-pbtn:has-text("Annotieren")'); an = pg.evaluate("wgApp.kiw.pl.nodes.at(-1).id")
    pg.evaluate("""id => { const w = wgApp.kiw; w.pl.edges = w.pl.edges.filter(e => !(e.von === 'd' && e.nach === 'a')).concat([{ von: 'd', nach: id, port: 0 }, { von: id, nach: 'a', port: 0 }]); w.geaendert(); }""", an)
    pg.click(f'.kiw-node[data-id="{an}"] .kiw-nkopf'); pg.click('text=+ Satz hinzufügen'); pg.fill('.kiw-anno textarea', 'Die Soße war echt nicht übel.'); pg.locator('.kiw-anno textarea').dispatch_event('change')
    e5a = lauf(pg)
    ok('fehler' in e5a.get(an, {}) and 'ohne Label' in e5a[an]['fehler'], 'Annotieren: Satz ohne Label wird gemeldet')
    pg.click(f'.kiw-node[data-id="{an}"] .kiw-nkopf'); pg.select_option('.kiw-anno select >> nth=0', 'positiv')
    e5 = lauf(pg); n_test = pg.evaluate("wgApp.kiw.erg.get('te').wert.test.length")
    ok('fehler' not in e5.get(an, {}) and n_test == 31, 'Annotieren: eigener Satz (Teil test) wird mitgetestet → 31 Testsätze'); shot(pg, '13-annotieren.png')
    # ---------------------------------------------------------------- Orange-Export über das Menü
    pg.evaluate("() => { window.__dl = null; WG.ui.download = (blob, name) => { window.__dl = { name }; blob.arrayBuffer().then(b => { window.__dl.b64 = btoa(String.fromCharCode(...new Uint8Array(b))); }); }; }")
    menu(pg, 'Für Orange exportieren'); pg.wait_for_function('window.__dl && window.__dl.b64', timeout=30000)
    dl = pg.evaluate('window.__dl'); z = zipfile.ZipFile(io.BytesIO(base64.b64decode(dl['b64'])))
    namen = z.namelist(); ows = [n for n in namen if n.endswith('.ows')]
    ok(dl['name'].endswith('-orange.zip') and len(ows) == 1 and {'mensa_training.csv', 'mensa_test.csv', 'mensabot_orange.py', 'LIESMICH.txt'} <= set(namen), 'Orange-Export: ZIP mit .ows, Trainings-/Testdaten, Skript und LIESMICH ' + str(namen))
    owstext = z.read(ows[0]).decode()
    ok('OWPythonScript' in owstext and 'KIW-PIPELINE' in owstext and 'Die Soße war echt nicht übel.' in owstext.replace('&apos;', "'"), 'Workflow enthält das Python Script mit Daten (auch den annotierten Satz) und der Pipeline')
    open('/tmp/kiw-ui-export.ows', 'w').write(owstext)
    # Import über den Dateidialog
    pg.evaluate("() => { const w = wgApp.kiw; w.ersetze(WG.kiw.bausteine.standardPipeline('csv')); }")
    with pg.expect_file_chooser() as fc: menu(pg, 'Orange-Workflow laden')
    fc.value.set_files(files=[{'name': 'x.ows', 'mimeType': 'application/xml', 'buffer': owstext.encode()}])
    pg.wait_for_selector('.wg-dialog'); pg.click('.wg-dialog .wg-btn.primary'); pg.wait_for_timeout(300)
    ok(pg.evaluate("wgApp.kiw.pl.nodes.some(n => n.typ === 'bigramme') && wgApp.kiw.pl.nodes.some(n => n.typ === 'annotieren')"), 'Orange-Workflow laden: eigener Export kommt vollständig zurück (Bigramme, Annotieren …)')
    ok(not errs, 'keine Skriptfehler ' + str(errs[:3])); ctx.close()

    # ---------------------------------------------------------------- Vorlage: eigene Methode mit Lücken → rot
    ctx = br.new_context(viewport={'width': 1400, 'height': 900}); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept())
    pg.goto(BASE + '?plugin=ki-werkstatt'); pg.wait_for_function('window.wgApp && wgApp.project', timeout=20000)
    pg.evaluate(LOAD, b64(a.vorlage)); oeffne(pg)
    pg.click('.kiw-node[data-id="t"] .kiw-nkopf'); pg.select_option('.kiw-eigen select', 'projekt')
    e6 = lauf(pg)
    rot = pg.query_selector('.kiw-node[data-id="t"].selbsttest')
    tip = pg.get_attribute('.kiw-node[data-id="t"] .kiw-eigentag', 'title') or ''
    ok(rot is not None and 'A' in tip and 'tokenisiere' in tip, 'Vorlage: Tokenisieren mit eigener Methode wird rot, Tooltip nennt die fehlgeschlagenen Prüfungen (A)')
    ok(e6.get('b', {}).get('woerter') == 0, 'Vorlage: die Lücke wirkt sich sichtbar aus (tokenisiere liefert nichts → 0 Wörter) – keine heimliche eingebaute Methode')
    pg.click('.kiw-node[data-id="t"] .kiw-nkopf'); ok('Selbsttest' in pg.inner_text('.kiw-eigen'), 'Eigenschaften listen die fehlgeschlagenen Selbsttest-Prüfungen'); shot(pg, '14-vorlage-rot.png')
    pg.click('.kiw-node[data-id="m"] .kiw-nkopf'); pg.select_option('.kiw-eigen select', 'projekt'); pg.evaluate("() => { wgApp.kiw.pl.nodes.find(n => n.id === 't').p.quelle = 'eingebaut'; wgApp.kiw.geaendert(); }")
    e7 = lauf(pg)
    ok('fehler' not in e7.get('tr', {}) and pg.query_selector('.kiw-node[data-id="m"].selbsttest') is not None, 'Vorlage: Netz mit eigener Methode läuft mit der Lücke (neuron liefert 0) und ist rot markiert')
    ok(not errs, 'keine Skriptfehler (Vorlage) ' + str(errs[:3])); ctx.close()

    # ---------------------------------------------------------------- Angebot beim Laden (Erweiterung aus)
    ctx = br.new_context(viewport={'width': 1400, 'height': 900}); pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE); pg.wait_for_function('window.wgApp && wgApp.project', timeout=20000)
    ok(pg.query_selector('.kiw-menubtn') is None and pg.query_selector('.kiw-angebot') is None, 'Erweiterung aus, Projekt ohne Pipeline: kein Knopf, kein Angebot')
    pg.evaluate("async () => { const p = wgApp.emptyProject('MitPipeline'); p.texts['ki-werkstatt.json'] = JSON.stringify({ version: 1, nodes: [], edges: [] }); await wgApp.loadProject(p, true, { skipPluginCheck: true }); }")
    pg.wait_for_selector('.kiw-angebot'); shot(pg, '15-angebot.png')
    pg.click('.kiw-angebot >> text=Für diese Sitzung einschalten'); pg.wait_for_selector('.kiw-host')
    ok(pg.query_selector('.kiw-menubtn') is not None and pg.evaluate("WG.plugins.isEnabled('ki-werkstatt')") is False, 'Angebot: „Für diese Sitzung einschalten“ öffnet die Werkstatt, ohne die Einstellung dauerhaft zu ändern')
    ok(not errs, 'keine Skriptfehler (Angebot) ' + str(errs[:3])); ctx.close()
    br.close()
srv.shutdown()
print('\nErgebnis: ' + ('alle Tests bestanden' if not fails else '%d FEHLER: %s' % (len(fails), '; '.join(fails))))
sys.exit(1 if fails else 0)
