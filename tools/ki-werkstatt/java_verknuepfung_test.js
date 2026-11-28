// Werkstatt (kern) gegen KIPipeline.java (JVM) für viele Pipelines: Testergebnis, Matrix, Fehler (bitgleich), falsche Sätze.
// Aufruf: node tools/ki-werkstatt/java_verknuepfung_test.js <…>/MensaBot/Datensatz.java   (braucht javac/java)
const fs = require('fs'), cp = require('child_process'), path = require('path'), os = require('os');
const PL = path.join(__dirname, '../../plugins/ki-werkstatt');
const B = require(path.join(PL, 'bausteine.js')), V = require(path.join(PL, 'verknuepfung.js'));
const src = fs.readFileSync(process.argv[2], 'utf8');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'kiw-java-')); process.chdir(TMP);
fs.writeFileSync('Datensatz.java', src);
// Fehler mit allen Stellen ausgeben, damit „bitgleich“ prüfbar ist
fs.writeFileSync('KIPipeline.java', fs.readFileSync(path.join(PL, 'java/KIPipeline.java'), 'utf8').replace('komma(mittel, 6)', '("" + mittel)'));
const arr = n => { const m = new RegExp(n + '\\s*=\\s*\\{([\\s\\S]*?)\\};').exec(src); return [...m[1].matchAll(/"((?:[^"\\]|\\.)*)"/g)].map(x => x[1]); };
const D = { gibTrainingsTexte: arr('TRAINING_TEXTE'), gibTrainingsLabels: arr('TRAINING_LABELS'), gibTestTexte: arr('TEST_TEXTE'), gibTestLabels: arr('TEST_LABELS') };
const basis = V.pipelineJava(B.normalisiere(B.standardPipeline('klasse')), 'Pipeline');
const varianten = {
  standard: s => s, stemming: s => s.replace('p.tokenisieren();', 'p.tokenisieren();\n        p.stemming();'),
  bigramme: s => s.replace('p.tokenisieren();', 'p.tokenisieren();\n        p.bigramme(true);'),
  nurBigramme: s => s.replace('p.tokenisieren();', 'p.tokenisieren();\n        p.bigramme(false);'),
  stopp: s => s.replace('p.tokenisieren();', 'p.tokenisieren();\n        p.stoppwoerter("der die das war, zu;heute nicht");'),
  alleSchritte: s => s.replace('p.tokenisieren();', 'p.tokenisieren();\n        p.stoppwoerter("der die das");\n        p.stemming();\n        p.bigramme(true);'),
  anzahl: s => s.replace('"binaer"', '"anzahl"').replace('p.tokenisieren();', 'p.tokenisieren();\n        p.bigramme(true);'),
  zufall42: s => s.replace('p.aufteilenNachTeil();', 'p.aufteilenZufaellig(0.25, true, 42);'),
  zufallUngeschichtet: s => s.replace('p.aufteilenNachTeil();', 'p.aufteilenZufaellig(0.3, false, 7);'),
  h1: s => s.replace('(8, 0.5, 100, 42)', '(1, 0.5, 100, 42)'), h32lr3: s => s.replace('(8, 0.5, 100, 42)', '(32, 3, 60, 2026)'),
  ep5: s => s.replace('(8, 0.5, 100, 42)', '(8, 0.5, 5, 42)'), lr005: s => s.replace('(8, 0.5, 100, 42)', '(8, 0.05, 100, 42)'),
  knn3: s => s.replace('p.neuronalesNetz(8, 0.5, 100, 42);', 'p.knn(3, "euklid");'), knn5cos: s => s.replace('p.neuronalesNetz(8, 0.5, 100, 42);', 'p.knn(5, "kosinus");'),
  knn1: s => s.replace('p.neuronalesNetz(8, 0.5, 100, 42);', 'p.knn(1, "euklid");'),
  annot: s => s.replace('p.aufteilenNachTeil();', 'p.annotieren("Das Essen war gut, nicht kalt.", "positiv", "test");\n        p.annotieren("Die Pizza war nicht lecker.", "negativ", "training");\n        p.aufteilenNachTeil();'),
  fremdeLabels: s => s.replace('p.aufteilenNachTeil();', 'p.annotieren("Ganz okay.", "gemischt", "training");\n        p.annotieren("Naja.", "gemischt", "test");\n        p.aufteilenNachTeil();'),
  ohneTraining: s => s.replace('p.testen();', 'p.testen(false);'),
};
(async () => {
  let fehler = 0;
  for (const [name, f] of Object.entries(varianten)) {
    const java = f(basis);
    const r = V.lies(V.finde(java), null); if (r.fehler) { console.log(name, 'PARSE', r.fehler); fehler++; continue; }
    const { erg } = await B.fuehreAus(r.pl, { ladeArray: (k, m) => D[m].slice() });
    const w = t => erg.get(r.pl.nodes.find(n => n.typ === t).id);
    for (const [, x] of erg) if (x.fehler) throw new Error(name + ' ' + x.fehler);
    const te = w('testen').wert, b = w('bewerten').wert.bewertung, tr = w('trainieren').wert;
    fs.writeFileSync('Pipeline.java', java);
    const out = cp.execSync('javac -encoding UTF-8 -d bin KIPipeline.java Datensatz.java Pipeline.java 2>&1 >/dev/null; java -Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8 -cp bin Pipeline 2>/dev/null', { encoding: 'utf8' });
    const richtig = te.test.filter(x => x.erwartet === x.vorhergesagt).length;
    const m = /Testen: (\d+) von (\d+) richtig.*?(?:Training (\d+) von (\d+))?\n/.exec(out);
    const jm = [...out.matchAll(/^  \S+: ((?:\d+ ?)+)$/gm)].map(x => x[1].trim().split(' ').map(Number));
    const jf = /Fehler im letzten Durchlauf (\S+)/.exec(out);
    const jfalsch = [...out.matchAll(/falsch: „(.*)“ erwartet/g)].map(x => x[1]);
    const wfalsch = te.test.filter(x => x.erwartet !== x.vorhergesagt).map(x => x.text);
    const ok = +m[1] === richtig && +m[2] === te.test.length && (m[3] === undefined ? te.trainingGesamt === undefined || name !== 'ohneTraining' : +m[3] === te.trainingRichtig)
      && JSON.stringify(jm) === JSON.stringify(b.m) && (tr.art !== 'netz' || parseFloat(jf[1]) === tr.mittel) && JSON.stringify(jfalsch) === JSON.stringify(wfalsch);
    if (!ok) fehler++;
    console.log((ok ? 'gleich   ' : 'ANDERS   ') + name.padEnd(20) + `${richtig}/${te.test.length}` + (tr.art === 'netz' ? '  Fehler ' + tr.mittel : ''));
  }
  console.log(fehler ? fehler + ' Abweichungen' : 'alle Varianten bitgleich'); process.exit(fehler ? 1 : 0);
})();
