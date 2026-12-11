// Beispielprojekte der KI-Werkstatt (Projekt ▾ → Beispiele, nur wenn die Erweiterung aktiv ist) aus Projektordnern erzeugen.
// Aufruf: node tools/ki-werkstatt/beispiele_erzeugen.js <id>=<Projektordner>[:Anzeigename] …
//   z. B. mensa-pipeline=…/MensaBot-Werkstatt-Loesung:"Mensa-Rückmeldungen: Pipeline"  java-verknuepft=…/KI-Pipeline-Java:"Pipeline und Java verknüpft"
// Schreibt plugins/ki-werkstatt/beispiele/<id>.json und beispiele/index.json. Sperren aus ki-werkstatt.json (erlaubteBausteine, codeExport) fallen weg.
const fs = require('fs'), path = require('path');
const ZIEL = path.join(__dirname, '../../plugins/ki-werkstatt/beispiele');
fs.mkdirSync(ZIEL, { recursive: true });
// vorhandene Einträge (z. B. ziffern-bilder aus ziffern_beispiel_erzeugen.js) bleiben erhalten
const alt = fs.existsSync(path.join(ZIEL, 'index.json')) ? JSON.parse(fs.readFileSync(path.join(ZIEL, 'index.json'), 'utf8')) : [];
const index = [];
for (const arg of process.argv.slice(2)) {
  const m = /^([\w-]+)=(.+?)(?::(.+))?$/.exec(arg); if (!m) throw new Error('Format: id=Ordner[:Name]');
  const [, id, ordner, name] = m;
  const files = {}, texts = {};
  let project = '', readme = '';
  for (const f of fs.readdirSync(ordner).sort()) {
    const t = fs.readFileSync(path.join(ordner, f), 'utf8');
    if (f.endsWith('.java')) files[f] = t;
    else if (f === 'package.bluej') project = t;
    else if (/^readme\.(txt|md)$/i.test(f)) readme = t;
    else if (f === 'ki-werkstatt.json') { const pl = JSON.parse(t); delete pl.erlaubteBausteine; delete pl.codeExport; texts[f] = JSON.stringify(pl, null, 1) + '\n'; }
  }
  if (!texts['ki-werkstatt.json']) throw new Error(ordner + ': ki-werkstatt.json fehlt');
  const bsp = { id: 'kiw-' + id, name: name || path.basename(ordner), kind: 'bluej', files, texts, project, readme, readmeName: 'README.TXT' };
  fs.writeFileSync(path.join(ZIEL, id + '.json'), JSON.stringify(bsp));
  index.push({ id, name: bsp.name });
  console.log('ok ' + id + ' (' + Object.keys(files).length + ' Klassen, ' + Math.round(JSON.stringify(bsp).length / 1024) + ' KB)');
}
for (const e of alt) if (!index.some(x => x.id === e.id)) index.push(e);
fs.writeFileSync(path.join(ZIEL, 'index.json'), JSON.stringify(index, null, 1) + '\n');
