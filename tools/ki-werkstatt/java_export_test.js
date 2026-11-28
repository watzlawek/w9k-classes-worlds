/* Java-Export der Werkstatt mit echtem javac prüfen.
 * node java_export_test.js <Ordner mit der MensaBot-Musterlösung (*.java)>
 * Prüft: Pipeline.java (Annotieren, zufällige Aufteilung, Stoppwörter, Stemming) liefert dieselben Kennzahlen wie die Werkstatt;
 * TrainiertesModell.java (klein: Literale, groß: Text) liefert dieselben Vorhersagen; Rückweg Java → Pipeline; neue Kern-Bausteine. */
const path = require('path'), fs = require('fs'), os = require('os'), { execFileSync } = require('child_process');
const P = p => path.join(__dirname, '..', '..', 'plugins', 'ki-werkstatt', p);
const K = require(P('kern.js')), B = require(P('bausteine.js'));
const quelle = process.argv[2];
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok      ' : 'FEHLER  ') + m); if (!c) fails++; };
// ---- neue Kern-Funktionen
ok(K.stamm('unfreundliches') === 'unfreundlich' && K.stamm('lecker') === 'leck' && K.stamm('gut') === 'gut' && K.stamm('essen') === 'ess', 'Stemming: unfreundliches → unfreundlich, Wörter ≤ 4 Buchstaben bleiben');
ok(K.filtereStoppwoerter(['das', 'essen', 'war', 'nicht', 'gut']).join() === 'essen,nicht,gut', 'Stoppwörter: „nicht“ bleibt erhalten');
ok(K.bigramme(['nicht', 'lecker', 'heute'], true).join() === 'nicht,lecker,heute,nicht_lecker,lecker_heute', 'Bigramme');
const X = [[1, 0], [1, 1], [0, 1], [0, 0]], y = [0, 0, 1, 2];
const baum = K.baueBaum(X, y, 3, 5, 1);
ok(X.every((x, i) => K.baumBlatt(baum, x).klasse === y[i]) && K.baumTiefe(baum) === 2, 'Entscheidungsbaum lernt ein kleines Beispiel fehlerfrei (Tiefe 2)');
ok(K.knn(X, y, 3, [1, 0.9], 1).klasse === 0 && K.knn(X, y, 3, [0, 0.1], 3).klasse === 2, 'k-NN: nächster Nachbar und Gleichstand → Klasse des nächsten');
ok(K.b64decode(K.b64encode('Grüße ß €')) === 'Grüße ß €' && K.fnv1a('abc') === '1a47e90b', 'Base64 (UTF-8) und Prüfsumme FNV-1a');
if (!quelle) { console.log('\n(ohne Musterlösung: Java-Tests übersprungen)'); process.exit(fails ? 1 : 0); }
// ---- Daten
const src = fs.readFileSync(path.join(quelle, 'Datensatz.java'), 'utf8');
const arr = n => [...new RegExp(n + '\\s*=\\s*\\{([\\s\\S]*?)\\};').exec(src)[1].matchAll(/"((?:[^"\\]|\\.)*)"/g)].map(x => x[1]);
const meta = {}; // genügt für exportPruefen: Klassen und Methoden der Musterlösung
for (const f of fs.readdirSync(quelle).filter(f => f.endsWith('.java'))) {
  const s = fs.readFileSync(path.join(quelle, f), 'utf8'), k = f.slice(0, -5);
  meta[k] = { methods: [...s.matchAll(/public\s+(static\s+)?[\w<>\[\]]+\s+(\w+)\s*\(([^)]*)\)/g)].map(m => ({ name: m[2], isStatic: !!m[1], params: m[3].trim() ? m[3].split(',').map(x => x.trim().split(/\s+/)[0]) : [] })), ctors: [...s.matchAll(new RegExp('public\\s+' + k + '\\s*\\(([^)]*)\\)', 'g'))].map((m, i) => ({ index: i, params: m[1].trim() ? m[1].split(',') : [] })) };
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kiw-java-'));
for (const f of fs.readdirSync(quelle).filter(f => f.endsWith('.java'))) fs.copyFileSync(path.join(quelle, f), path.join(tmp, f));
const javaLauf = (klasse, code, haupt) => { fs.writeFileSync(path.join(tmp, klasse + '.java'), code); execFileSync('javac', ['-encoding', 'UTF-8', '-d', tmp, ...fs.readdirSync(tmp).filter(f => f.endsWith('.java')).map(f => path.join(tmp, f))], { stdio: ['ignore', 'pipe', 'pipe'] }); return execFileSync('java', ['-Dfile.encoding=UTF-8', '-Dstdout.encoding=UTF-8', '-cp', tmp, haupt || klasse], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); };
(async () => {
  // ---- Pipeline mit Annotieren, zufälliger Aufteilung, Stoppwörtern, Stemming
  const pl = B.normalisiere(B.standardPipeline('klasse'));
  pl.nodes.push({ id: 'an', typ: 'annotieren', x: 0, y: 0, p: { zeilen: [{ text: 'Die Soße war echt nicht übel.', label: 'positiv', teil: 'test' }, { text: 'Schon wieder Nudeln.', label: 'negativ', teil: 'training' }] } },
    { id: 's1', typ: 'stoppwoerter', x: 0, y: 0, p: B.std('stoppwoerter') }, { id: 's2', typ: 'stemming', x: 0, y: 0, p: {} });
  pl.edges = pl.edges.filter(e => !(e.von === 'd' && e.nach === 'a') && !(e.von === 't' && e.nach === 'b')).concat([{ von: 'd', nach: 'an', port: 0 }, { von: 'an', nach: 'a', port: 0 }, { von: 't', nach: 's1', port: 0 }, { von: 's1', nach: 's2', port: 0 }, { von: 's2', nach: 'b', port: 0 }]);
  Object.assign(pl.nodes.find(n => n.id === 'a').p, { modus: 'zufall', anteil: 0.25, geschichtet: true, startwert: 11 });
  Object.assign(pl.nodes.find(n => n.id === 'm').p, { verdeckt: 6, durchlaeufe: 60, lernrate: 0.4, startwert: 9 });
  const PL = B.normalisiere(pl);
  const ladeArray = (k, m) => ({ gibTrainingsTexte: arr('TRAINING_TEXTE'), gibTrainingsLabels: arr('TRAINING_LABELS'), gibTestTexte: arr('TEST_TEXTE'), gibTestLabels: arr('TEST_LABELS') })[m];
  const r = await B.fuehreAus(PL, { ladeArray });
  const fehl = [...r.erg.values()].filter(x => x.fehler); ok(!fehl.length, 'Werkstatt: Pipeline mit Annotieren, Stoppwörtern, Stemming läuft ' + JSON.stringify(fehl));
  const te = r.erg.get('te').wert, bw = r.erg.get('q').wert.bewertung;
  const code = B.erzeugeJava(PL, meta, 'Pipeline');
  const out = javaLauf('Pipeline', code);
  const m = /Testdaten richtig: (\d+) von (\d+)/.exec(out), w = /Wörterbuch: (\d+)/.exec(out), d = /Daten: (\d+) Trainings- und (\d+)/.exec(out);
  ok(m && +m[1] === te.test.filter(x => x.erwartet === x.vorhergesagt).length && +m[2] === te.test.length, `Pipeline.java (javac) = Werkstatt: ${m && m[0]}`);
  ok(w && +w[1] === r.erg.get('b').wert.woerterbuch.gibGroesse(), `   gleiches Wörterbuch nach Stoppwörtern + Stemming (${w && w[1]} Wörter)`);
  ok(d && +d[1] + +d[2] === 122, '   inklusive der 2 annotierten Sätze (' + (d && d[0]) + ')');
  const g = /Genauigkeit: ([\d.,]+)/.exec(out); ok(g && g[1].replace(',', '.') === (bw.genauigkeit() * 100).toFixed(1), '   Genauigkeit ' + (g && g[1]) + ' %');
  // ---- Rückweg
  const rueck = B.ausJavaLesen(code);
  ok(rueck && rueck.unveraendert && JSON.stringify(rueck.pl.nodes) === JSON.stringify(PL.nodes) && rueck.pl.edges.length === PL.edges.length, 'Rückweg: Pipeline aus unverändertem Pipeline.java exakt zurückgelesen');
  const geaendert = B.ausJavaLesen(code.replace('public static final int VERDECKT = 6;', 'public static final int VERDECKT = 7;'));
  ok(geaendert && !geaendert.unveraendert, 'Rückweg: Handänderung im Code wird erkannt (Code und Pipeline getrennt)');
  ok(B.ausJavaLesen('public class X {}') === null, 'Rückweg: Klasse ohne Pipeline → keine');
  // ---- Modus B: TrainiertesModell.java (klein) mit der Musterlösung
  const tr = r.erg.get('tr').wert;
  const mb = B.erzeugeModellJava(PL, meta, tr, 'TrainiertesModell', []);
  ok(!mb.kompakt, `TrainiertesModell klein: ${mb.zahlen} Zahlen als Literale`);
  const test = r.erg.get('te').wert.test;
  const prueferCode = n => `public class Pruefer { public static void main(String[] a) { String[] t = {${test.map(x => JSON.stringify(x.text)).join(',')}}; for (int i = 0; i < t.length; i++) { double[] o = ${n}.gibAusgabe(t[i]); System.out.println(o[0] + " " + o[1] + " " + o[2]); } } }`;
  fs.writeFileSync(path.join(tmp, 'Pruefer.java'), prueferCode('TrainiertesModell'));
  const o1 = javaLauf('TrainiertesModell', mb.src, 'Pruefer').trim().split('\n').map(z => z.split(' ').map(Number));
  const maxd = Math.max(...o1.flatMap((row, i) => row.map((x, k) => Math.abs(x - test[i].ausgabe[k]))));
  ok(o1.length === test.length && o1.every((row, i) => K.gibKlasse(row) === test[i].vorhergesagt) && maxd < 1e-12, `TrainiertesModell.java (javac): gleiche Vorhersagen wie die Werkstatt, Abweichung ≤ ${maxd.toExponential(1)}`);
  // ---- groß (kompakt): 64 Neuronen
  pl.nodes.find(n => n.id === 'm').p.verdeckt = 64; pl.nodes.find(n => n.id === 'm').p.durchlaeufe = 5;
  const PL2 = B.normalisiere(pl); const r2 = await B.fuehreAus(PL2, { ladeArray });
  const mb2 = B.erzeugeModellJava(PL2, meta, r2.erg.get('tr').wert, 'GrossesModell', []);
  fs.writeFileSync(path.join(tmp, 'Pruefer.java'), prueferCode('GrossesModell'));
  const t2 = r2.erg.get('te').wert.test;
  const o2 = javaLauf('GrossesModell', mb2.src.replace(/\bTrainiertesModell\b/g, 'GrossesModell'), 'Pruefer').trim().split('\n').map(z => z.split(' ').map(Number));
  ok(mb2.kompakt && o2.every((row, i) => K.gibKlasse(row) === t2[i].vorhergesagt), `TrainiertesModell groß (${mb2.zahlen} Zahlen, als Text): übersetzt trotz 64-KB-Grenze, gleiche Vorhersagen`);
  // ---- Export-Prüfung: Bigramme / Baum nicht exportierbar
  const plB = JSON.parse(JSON.stringify(PL)); plB.nodes.find(n => n.id === 's2').typ = 'bigramme';
  ok(B.exportPruefen(B.normalisiere(plB), meta).probleme.some(p => /Bigramme/.test(p)), 'Bigramme: Export abgelehnt mit Begründung');
  const plT = JSON.parse(JSON.stringify(PL)); const mm = plT.nodes.find(n => n.id === 'm'); mm.typ = 'baum'; mm.p = B.std('baum');
  ok(B.exportPruefen(B.normalisiere(plT), meta).probleme.some(p => /nur das Neuronale Netz/.test(p)), 'Entscheidungsbaum: Export abgelehnt mit Begründung');
  console.log(fails ? `\n${fails} FEHLER` : '\nalle Java-Export-Tests bestanden'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
