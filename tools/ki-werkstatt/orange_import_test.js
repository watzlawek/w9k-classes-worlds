/* Import von Orange-Workflows (.ows) in die Werkstatt – node orange_import_test.js <eigener-export.ows>
 * Prüft: Rundreise eines Werkstatt-Exports (exakt) und einen von Orange 3.41 selbst gespeicherten fremden Workflow (orange-fremd.ows). */
const path = require('path'), fs = require('fs');
const P = p => path.join(__dirname, '..', '..', 'plugins', 'ki-werkstatt', p);
const K = require(P('kern.js')), B = require(P('bausteine.js')), O = require(P('orange.js'));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok      ' : 'FEHLER  ') + m); if (!c) fails++; };
// Python-Literale
const lit = K.parsePython("{'a': [1, 2.5, -3e-2, (4,)], 'b': 'x\\'y\\n', \"c\": None, 'd': True, 'e': {'f': ''}}");
ok(JSON.stringify(lit) === JSON.stringify({ a: [1, 2.5, -0.03, [4]], b: "x'y\n", c: null, d: true, e: { f: '' } }), 'Python-Literale lesen (dict, list, tuple, Text mit Escapes, None/True)');
ok(K.parsePython(K.toPython({ s: "ä'\\\n", l: K.tupel(1, 'a'), n: null })).l.join() === '1,a', 'Python-Literale schreiben und wieder lesen');
// Rundreise eigener Export
const eigen = fs.readFileSync(process.argv[2], 'utf8');
const r1 = O.importOws(eigen);
const std = B.normalisiere(B.standardPipeline('csv'));
ok(r1.pl.nodes.map(n => n.typ).join() === std.nodes.map(n => n.typ).join() && r1.pl.edges.length === std.edges.length, 'eigener Export → Import: dieselbe Pipeline (Bausteine und Verbindungen)');
ok(r1.pl.nodes.find(n => n.typ === 'daten-csv').p.csv.split('\n').length === 121, '   … mit den 120 Sätzen');
// Änderung in Orange (VERDECKT im Skript) wird übernommen
const geaendert = eigen.replace(/VERDECKT = 8/g, 'VERDECKT = 12');
const r2 = O.importOws(geaendert);
ok(r2.pl.nodes.find(n => n.typ === 'netz').p.verdeckt === 12 && r2.hinweise.some(h => /geändert/.test(h)), 'in Orange geänderte Netz-Einstellung (VERDECKT = 12) wird übernommen und gemeldet');
// fremder Workflow, von Orange selbst gespeichert
const fremd = fs.readFileSync(path.join(__dirname, 'orange-fremd.ows'), 'utf8');
const r3 = O.importOws(fremd), pl = r3.pl;
const typen = pl.nodes.map(n => n.typ).sort().join();
console.log('        Bausteine: ' + pl.nodes.map(n => n.typ).join(', ')); r3.hinweise.forEach(h => console.log('        Hinweis: ' + h));
ok(['daten-csv', 'aufteilen', 'tokenisieren', 'bow', 'netz', 'knn', 'trainieren', 'testen', 'bewerten', 'platzhalter'].every(t => typen.includes(t)), 'fremder Workflow: alle bekannten Widgets abgebildet, Scatter Plot als Platzhalter');
const g = t => pl.nodes.find(n => n.typ === t);
ok(g('aufteilen').p.modus === 'zufall' && Math.abs(g('aufteilen').p.anteil - 0.2) < 1e-9 && g('aufteilen').p.geschichtet === true, 'Data Sampler 80 %, geschichtet → Aufteilen zufällig, 20 % Test, geschichtet');
ok(g('bow').p.modus === 'anzahl', 'Bag of Words „Count“ → Häufigkeit');
ok(g('netz').p.verdeckt === 16 && g('netz').p.durchlaeufe === 300 && r3.hinweise.some(h => /2 verdeckte Schichten/.test(h)), 'Neural Network 16,8 / 300 → 16 Neuronen, 300 Durchläufe, Hinweis auf 2 Schichten');
ok(g('knn').p.k === 7, 'kNN 7 Nachbarn → k = 7');
const verb = (a, b, port) => pl.edges.some(e => e.von === g(a).id && e.nach === g(b).id && (port === undefined || e.port === port));
ok(verb('daten-csv', 'aufteilen') && verb('aufteilen', 'tokenisieren') && verb('bow', 'trainieren', 0) && verb('trainieren', 'testen') && verb('testen', 'bewerten'), 'Verbindungen nachgebaut: Daten → Aufteilen → Tokenisieren → … → Bag of Words → Trainieren → Testen → Bewerten');
ok(pl.nodes.filter(n => n.typ === 'trainieren').length === 2 && pl.nodes.filter(n => n.typ === 'trainieren').every(t => pl.edges.some(e => e.nach === t.id && e.port === 0) && pl.edges.some(e => e.nach === t.id && e.port === 1)), 'zwei Lerner (Netz, kNN) → zwei vollständig verbundene „Trainieren“ zum Vergleich');
ok(typen.includes('stoppwoerter') && verb('tokenisieren', 'stoppwoerter') && verb('stoppwoerter', 'bow'), 'Standard-Stoppwortfilter von „Preprocess Text“ → Baustein „Stoppwörter“ zwischen Tokenisieren und Bag of Words');
ok(r3.hinweise.some(h => /pickle/.test(h)), 'Einstellungen im Pickle-Format werden gemeldet (Standardwerte)');
console.log(fails ? `\n${fails} FEHLER` : '\nalle Import-Tests bestanden'); process.exit(fails ? 1 : 0);
