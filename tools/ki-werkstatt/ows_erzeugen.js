/* Erzeugt mit der Werkstatt (Node) einen Orange-Workflow aus einer MensaBot-Pipeline – für orange_test.py.
 * node ows_erzeugen.js <Datensatz.java> <ziel.ows> [variante]   variante: standard | zufall-stem | baum */
const path = require('path'), fs = require('fs');
const P = p => path.join(__dirname, '..', '..', 'plugins', 'ki-werkstatt', p);
const K = require(P('kern.js')), B = require(P('bausteine.js')), O = require(P('orange.js'));
const [, , datensatz, ziel, variante = 'standard'] = process.argv;
const src = fs.readFileSync(datensatz, 'utf8');
const arr = n => [...new RegExp(n + '\\s*=\\s*\\{([\\s\\S]*?)\\};').exec(src)[1].matchAll(/"((?:[^"\\]|\\.)*)"/g)].map(x => x[1]);
const q = x => /[;"\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x;
const csv = 'Text;Label;Teil\n' + arr('TRAINING_TEXTE').map((t, i) => [q(t), arr('TRAINING_LABELS')[i], 'training'].join(';')).concat(arr('TEST_TEXTE').map((t, i) => [q(t), arr('TEST_LABELS')[i], 'test'].join(';'))).join('\n');
const pl = B.normalisiere(B.standardPipeline('csv'));
pl.nodes.find(n => n.typ === 'daten-csv').p.csv = csv;
if (variante === 'zufall-stem') {
  Object.assign(pl.nodes.find(n => n.typ === 'aufteilen').p, { modus: 'zufall', anteil: 0.3, geschichtet: true, startwert: 5 });
  pl.nodes.push({ id: 's1', typ: 'stoppwoerter', x: 0, y: 0, p: B.std('stoppwoerter') }, { id: 's2', typ: 'stemming', x: 0, y: 0, p: {} });
  pl.edges = pl.edges.filter(e => !(e.von === 't' && e.nach === 'b')).concat([{ von: 't', nach: 's1', port: 0 }, { von: 's1', nach: 's2', port: 0 }, { von: 's2', nach: 'b', port: 0 }]);
  Object.assign(pl.nodes.find(n => n.typ === 'netz').p, { verdeckt: 6, durchlaeufe: 40, lernrate: 0.3, startwert: 7 });
}
if (variante === 'baum') { const m = pl.nodes.find(n => n.typ === 'netz'); m.typ = 'baum'; m.p = B.std('baum'); }
(async () => {
  const r = await B.fuehreAus(B.normalisiere(pl), {});
  const fehler = [...r.erg.values()].filter(x => x.fehler); if (fehler.length) { console.error(fehler); process.exit(1); }
  const bew = [...r.erg.entries()].find(([id]) => pl.nodes.find(n => n.id === id).typ === 'bewerten')[1].wert.bewertung;
  const { ows, hinweise } = O.exportOws(B.normalisiere(pl), r.erg, fs.readFileSync(P('orange/mensabot_orange.py'), 'utf8'), 'MensaBot ' + variante);
  fs.writeFileSync(ziel, ows);
  console.log(JSON.stringify({ werkstatt: bew.m, hinweise }));
})();
