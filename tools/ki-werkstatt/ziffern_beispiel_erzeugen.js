// Projekt „Ziffern: Handschrift erkennen“ für die KI-Werkstatt erzeugen (Node, ohne externe Pakete).
// Aufruf: node tools/ki-werkstatt/ziffern_beispiel_erzeugen.js
//   Schreibt plugins/ki-werkstatt/beispiele/ziffern-bilder.json (Projekt mit PNG-Bildern als data-URL, README,
//   ki-werkstatt.json) und trägt es in beispiele/index.json ein.
//   In W9K Classes: Projekt ▾ → Beispiele → KI-Werkstatt → „Ziffern: Handschrift erkennen“ (eingebautes Beispiel).
//
// Die Ziffern werden „von Hand“ gezeichnet: jede Ziffer ist ein Strichgerüst (Linien und Bögen), das für jedes Bild
// zufällig verschoben, skaliert, gedreht, schräg gestellt und verwackelt und mit wechselnder Stiftdicke und -farbe
// gezeichnet wird. Keine Bilder aus Datensätzen (z. B. MNIST). Zufall nur über java.util.Random (kern.js) –
// jeder Lauf erzeugt dieselben Dateien. PNG ohne Farbprofil-Chunks, damit alle Browser dieselben Pixel liefern.
'use strict';
const fs = require('fs'), path = require('path');
const K = require(path.join(__dirname, '../../plugins/ki-werkstatt/kern.js'));
const B = require(path.join(__dirname, '../../plugins/ki-werkstatt/bausteine.js'));
const { png } = require(path.join(__dirname, 'bild_dateien.js'));
const ZIEL = path.join(__dirname, '../../plugins/ki-werkstatt/beispiele'), ID = 'ziffern-bilder';
const GROESSE = 32, JE_KLASSE = 60, SS = 4; // Kantenlänge, Bilder je Ziffer, Unterabtastung je Richtung (Kantenglättung)

// ------------------------------------------------------------ Strichgerüste (x, y in [0; 1], y nach unten)
const ellipse = (cx, cy, rx, ry, von, bis, n) => { const p = []; for (let i = 0; i <= n; i++) { const a = (von + (bis - von) * i / n) * Math.PI / 180; p.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]); } return p; };
const GERUESTE = {
  0: [{ glatt: true, p: ellipse(0.5, 0.5, 0.27, 0.41, -100, 262, 14) }],
  1: [{ p: [[0.34, 0.26], [0.53, 0.08], [0.53, 0.92]] }],
  2: [{ glatt: true, p: [[0.25, 0.28], [0.33, 0.13], [0.5, 0.08], [0.68, 0.14], [0.73, 0.3], [0.62, 0.5], [0.42, 0.7], [0.25, 0.9]] }, { p: [[0.25, 0.9], [0.78, 0.9]] }],
  3: [{ glatt: true, p: [[0.26, 0.16], [0.46, 0.08], [0.67, 0.14], [0.7, 0.3], [0.5, 0.46], [0.42, 0.47], [0.52, 0.48], [0.72, 0.6], [0.73, 0.78], [0.55, 0.92], [0.36, 0.91], [0.24, 0.83]] }],
  4: [{ p: [[0.6, 0.08], [0.22, 0.64], [0.8, 0.64]] }, { p: [[0.63, 0.34], [0.63, 0.93]] }],
  5: [{ p: [[0.72, 0.09], [0.33, 0.09], [0.29, 0.45]] }, { glatt: true, p: [[0.29, 0.45], [0.45, 0.39], [0.65, 0.45], [0.74, 0.64], [0.68, 0.84], [0.5, 0.92], [0.34, 0.9], [0.24, 0.82]] }],
  6: [{ glatt: true, p: [[0.68, 0.11], [0.52, 0.08], [0.36, 0.2], [0.27, 0.42], [0.27, 0.66], [0.36, 0.86], [0.52, 0.92], [0.68, 0.84], [0.73, 0.67], [0.64, 0.52], [0.49, 0.48], [0.34, 0.55], [0.28, 0.66]] }],
  7: [{ p: [[0.24, 0.1], [0.76, 0.1], [0.42, 0.92]] }],
  8: [{ glatt: true, p: ellipse(0.5, 0.28, 0.19, 0.2, 90, 450, 12) }, { glatt: true, p: ellipse(0.5, 0.7, 0.24, 0.22, -90, 270, 12) }],
  9: [{ glatt: true, p: ellipse(0.48, 0.32, 0.22, 0.23, 0, 360, 12) }, { glatt: true, p: [[0.7, 0.32], [0.69, 0.6], [0.64, 0.92]] }],
};
/** Catmull-Rom-Kurve durch die Punkte (je Abschnitt n Zwischenpunkte) */
function kurve(p, n) {
  const out = [];
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[Math.max(0, i - 1)], p1 = p[i], p2 = p[i + 1], p3 = p[Math.min(p.length - 1, i + 2)];
    for (let j = 0; j < n; j++) {
      const t = j / n, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map(k => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)));
    }
  }
  out.push(p[p.length - 1]);
  return out;
}
const zufall = (r, a, b) => a + (b - a) * r.nextInt(10001) / 10000;
const STIFTE = [[22, 22, 28], [30, 45, 130], [45, 45, 50], [20, 30, 90]]; // Bleistift/Fineliner schwarz, Kuli blau …

function zeichne(ziffer, r) {
  const hoehe = zufall(r, 0.66, 0.86), breite = hoehe * zufall(r, 0.8, 1.15), winkel = zufall(r, -10, 10) * Math.PI / 180, schraeg = zufall(r, -0.25, 0.2);
  const cx = 0.5 + zufall(r, -1, 1) * (1 - breite * 0.8) / 2 * 0.4, cy = 0.5 + zufall(r, -1, 1) * (1 - hoehe) / 2 * 0.5;
  const dicke = zufall(r, 0.075, 0.13) * GROESSE, stift = STIFTE[r.nextInt(STIFTE.length)], druck = zufall(r, 0.75, 1);
  const kariert = r.nextInt(5) === 0, papier = 236 + r.nextInt(20);
  const cs = Math.cos(winkel), sn = Math.sin(winkel);
  // Gerüst verwackeln, in Bildkoordinaten umrechnen, Kurven abtasten → Strecken
  const strecken = [];
  for (const s of GERUESTE[ziffer]) {
    const p = s.p.map(([x, y]) => {
      x += zufall(r, -0.035, 0.035); y += zufall(r, -0.03, 0.03);
      let u = (x - 0.5) * breite, v = (y - 0.5) * hoehe; u += schraeg * -v;
      return [(cx + cs * u - sn * v) * GROESSE, (cy + sn * u + cs * v) * GROESSE];
    });
    const z = s.glatt ? kurve(p, 6) : p;
    for (let i = 0; i + 1 < z.length; i++) strecken.push([z[i], z[i + 1]]);
  }
  const abstand = (x, y) => {
    let m = Infinity;
    for (const [[ax, ay], [bx, by]] of strecken) {
      const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l)) : 0;
      const ex = ax + t * dx - x, ey = ay + t * dy - y, d = ex * ex + ey * ey; if (d < m) m = d;
    }
    return Math.sqrt(m);
  };
  const rgb = new Uint8Array(GROESSE * GROESSE * 3);
  for (let py = 0; py < GROESSE; py++) for (let px = 0; px < GROESSE; px++) {
    let tinte = 0;
    for (let j = 0; j < SS; j++) for (let i = 0; i < SS; i++) if (abstand(px + (i + 0.5) / SS, py + (j + 0.5) / SS) <= dicke / 2) tinte++;
    const a = tinte / (SS * SS) * druck;
    const linie = kariert && (px % 8 === 3 || py % 8 === 3);
    const grund = linie ? [papier - 40, papier - 22, papier - 2] : [papier, papier, papier - 4];
    for (let k = 0; k < 3; k++) rgb[(py * GROESSE + px) * 3 + k] = Math.max(0, Math.min(255, Math.round(grund[k] * (1 - a) + stift[k] * a)));
  }
  return rgb;
}

/** Pipeline: Graustufen 16 × 16, Netz mit 24 verdeckten Neuronen */
function ziffernPipeline() {
  const pl = B.standardBildPipeline();
  const px = pl.nodes.find(n => n.id === 'px'); px.p.groesse = 16; px.p.farbe = 'grau'; px.p.normierung = 'invertiert';
  const m = pl.nodes.find(n => n.id === 'm'); Object.assign(m.p, { verdeckt: 24, lernrate: 0.1, durchlaeufe: 200 });
  return pl;
}

// ------------------------------------------------------------ Projekt
if (require.main === module) {
  const r = new K.JavaRandom(2027), dateien = [];
  let bytes = 0;
  for (const ziffer of Object.keys(GERUESTE)) for (let i = 1; i <= JE_KLASSE; i++) {
    const name = `${ziffer}_${String(i).padStart(3, '0')}.png`, daten = png(GROESSE, GROESSE, zeichne(ziffer, r));
    bytes += daten.length; dateien.push([name, daten]);
  }
  const anzahl = dateien.length;
  const readme = [
    'Ziffern: Handschrift erkennen (KI-Werkstatt)',
    '============================================',
    '',
    `Das Projekt enthält ${anzahl} Bilder (${GROESSE} × ${GROESSE} Pixel, PNG) von handgeschriebenen Ziffern 0 bis 9,`,
    `je Ziffer ${JE_KLASSE} Bilder (0_001.png … 9_${String(JE_KLASSE).padStart(3, '0')}.png). Die Klasse steht im Dateinamen vor dem Unterstrich.`,
    'Die Ziffern sind am Computer „von Hand“ gezeichnet: verschieden groß, verschoben, schräg, verwackelt,',
    'mit unterschiedlichen Stiften, manche auf kariertem Papier.',
    '',
    'Die Pipeline (🧠 KI-Werkstatt):',
    '  Bilder aus dem Projekt → Aufteilen (25 % Test, geschichtet) → Pixel-Merkmale (16 × 16, Graustufen)',
    '  → Trainieren mit Neuronalem Netz (24 verdeckte Neuronen, Lernrate 0,1, 200 Durchläufe) → Testen → Bewerten',
    '',
    'Ausprobieren:',
    '  1. ▶ Ausführen. Wie gut erkennt das Netz die Testbilder? Welche Ziffern verwechselt es (Konfusionsmatrix)?',
    '  2. „Testen“ antippen, dann „Selbst ausprobieren“: eine Ziffer mit Maus, Finger oder Stift zeichnen',
    '     oder ein Bild hochladen. Groß und mittig zeichnen! Was passiert bei einer kleinen Ziffer in der Ecke?',
    '  3. „Trainieren“ antippen: Die Gewichtsbilder zeigen, auf welche Bildbereiche die Neuronen achten.',
    '  4. Grenzen: „Bilder verändern“ (verschieben oder drehen, auf Testbilder) einbauen. Sinkt die Genauigkeit?',
    '  5. Modell tauschen: Entscheidungsbaum oder k-nächste Nachbarn statt Netz.',
    '',
    'Eigene Ziffern sammeln: auf Papier schreiben, fotografieren, zuschneiden und als <ziffer>_<nummer>.png',
    'ins Projekt ziehen. Oder unter „Selbst ausprobieren“ zeichnen und mit „Ins Projekt speichern“ als Bild ablegen.',
    '',
    'Erzeugt mit tools/ki-werkstatt/ziffern_beispiel_erzeugen.js (W9K Classes).',
  ].join('\n') + '\n';
  const images = {}; for (const [n, d] of dateien) images[n] = 'data:image/png;base64,' + d.toString('base64');
  const bsp = { id: 'kiw-' + ID, name: 'Ziffern: Handschrift erkennen', kind: 'bluej', files: {}, texts: { 'ki-werkstatt.json': JSON.stringify(ziffernPipeline(), null, 1) + '\n' }, images, project: '', readme, readmeName: 'README.TXT' };
  const json = JSON.stringify(bsp);
  fs.writeFileSync(path.join(ZIEL, ID + '.json'), json);
  const idx = path.join(ZIEL, 'index.json'), index = JSON.parse(fs.readFileSync(idx, 'utf8'));
  if (!index.some(e => e.id === ID)) index.push({ id: ID, name: bsp.name });
  fs.writeFileSync(idx, JSON.stringify(index, null, 1) + '\n');
  console.log(`ok ${ID}: ${anzahl} Bilder, PNG zusammen ${Math.round(bytes / 1024)} KB, JSON ${Math.round(json.length / 1024)} KB`);
}
module.exports = { ziffernPipeline, GROESSE };
