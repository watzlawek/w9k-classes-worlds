/* KI-Werkstatt – Test des Rechenkerns gegen Java-Referenzwerte (node tools/ki-werkstatt/kern_test.js <Pfad zu Datensatz.java>)
 * Referenzen: referenz-java.json (RefDump.java mit der MensaBot-Musterlösung), referenz-exp.json (StrictMath.exp an 20 000 Stellen). */
const path = require('path'), fs = require('fs');
const K = require(path.join(__dirname, '..', '..', 'plugins', 'ki-werkstatt', 'kern.js'));
const datensatz = process.argv[2];
if (!datensatz || !fs.existsSync(datensatz)) { console.log('Aufruf: node tools/ki-werkstatt/kern_test.js <Pfad zu MensaBot/Datensatz.java>'); process.exit(2); }
const hx = d => { const b = Buffer.alloc(8); b.writeDoubleBE(d); return b.toString('hex').replace(/^0+(?=.)/, ''); };
const fromHex = h => Buffer.from(h.padStart(16, '0'), 'hex').readDoubleBE();
const n0 = s => s.replace(/^0+(?=.)/, '');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok      ' : 'FEHLER  ') + m); if (!c) fails++; };
const er = JSON.parse(fs.readFileSync(path.join(__dirname, 'referenz-exp.json'), 'utf8'));
let bad = 0, badM = 0; for (const [x, y] of er) { const xv = fromHex(x); if (hx(K.exp(xv)) !== n0(y)) bad++; if (hx(Math.exp(xv)) !== n0(y)) badM++; }
ok(bad === 0, `exp (fdlibm-Nachbau) = Java StrictMath.exp an ${er.length} Stellen (Math.exp dieses JavaScript: ${badM} Abweichungen)`);
const ref = JSON.parse(fs.readFileSync(path.join(__dirname, 'referenz-java.json'), 'utf8'));
const r = new K.JavaRandom(42), s = []; for (let i = 0; i < 5; i++) s.push(r.nextDouble(), r.nextInt(7), r.nextInt(16));
ok(JSON.stringify(s) === JSON.stringify(ref.random42), 'java.util.Random(42): nextDouble/nextInt wie Java');
const src = fs.readFileSync(datensatz, 'utf8');
const arr = name => { const m = new RegExp(name + '\\s*=\\s*\\{([\\s\\S]*?)\\};').exec(src); return [...m[1].matchAll(/"((?:[^"\\]|\\.)*)"/g)].map(x => x[1]); };
const D = { trT: arr('TRAINING_TEXTE'), trL: arr('TRAINING_LABELS'), teT: arr('TEST_TEXTE'), teL: arr('TEST_LABELS') };
ok(D.trT.length === 90 && D.teT.length === 30, 'Datensatz gelesen: 90 / 30');
function lauf([v, d, lr, seed]) {
  const wb = new K.Woerterbuch(), tok = D.trT.map(K.tokenisiere); tok.forEach(t => wb.fuegeHinzu(t));
  const netz = new K.Netz(wb.gibGroesse(), v, 3, seed);
  const tr = K.trainiere(netz, tok.map(t => wb.gibMerkmale(t)), D.trL.map(l => K.zielVektor(l)), d, lr);
  return { woerter: wb.gibGroesse(), fehler: hx(tr.mittel), test: D.teT.map(t => netz.vorwaerts(wb.gibMerkmale(K.tokenisiere(t))).map(hx)) };
}
const norm = o => JSON.stringify([o.woerter, n0(o.fehler), o.test.map(a => a.map(n0))]);
ref.laeufe.strict.forEach((e, i) => {
  const res = lauf(e.cfg);
  ok(norm(res) === norm(e.res), `Lauf ${e.cfg.join('/')} (Neuronen/Durchläufe/Lernrate/Startwert): bitgleich mit Java + StrictMath.exp`);
  const m = ref.laeufe.math[i].res, pj = m.test.map(a => K.gibKlasse(a.map(fromHex))), pk = res.test.map(a => K.gibKlasse(a.map(fromHex)));
  const maxd = Math.max(...m.test.flat().map((h, j) => Math.abs(fromHex(h) - fromHex(res.test.flat()[j]))));
  ok(JSON.stringify(pj) === JSON.stringify(pk), `   gleiche Vorhersagen wie Java + Math.exp (größte Abweichung ${maxd.toExponential(1)})`);
});
const r0 = lauf([8, 100, 0.5, 42]), B = new K.Bewertung();
r0.test.forEach((a, i) => B.erfasse(K.klassenNummer(D.teL[i]), K.gibKlasse(a.map(fromHex))));
ok(JSON.stringify(B.m) === '[[7,1,2],[0,8,2],[1,1,8]]' && r0.woerter === 204, 'Standardlauf: 204 Wörter, Matrix 7 1 2 · 0 8 2 · 1 1 8');
const t = K.teileAuf(D.trL.concat(D.teL), 0.25, true, 42);
ok(t.test.length === 30 && t.training.length === 90, 'geschichtete Aufteilung 25 % → 90 / 30');
console.log(fails ? `\n${fails} FEHLER` : '\nalle Kern-Tests bestanden'); process.exit(fails ? 1 : 0);
