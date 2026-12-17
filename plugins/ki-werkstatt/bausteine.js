/* KI-Werkstatt – Bausteine, Ausführung der Pipeline und Java-Export (ohne DOM).
 * Pipeline-Format (ki-werkstatt.json): { version: 1, nodes: [{id, typ, x, y, p:{…}}], edges: [{von, nach, port}],
 *   optional erlaubteBausteine: [typ…], codeExport: false }
 *   edge.von = Knoten-id (ein Baustein hat höchstens einen Ausgang), edge.nach = Knoten-id, edge.port = Index des Eingangs.
 */
(function (root, factory) {
  const k = factory(root.WG && root.WG.kiw && root.WG.kiw.kern || (typeof require === 'function' ? require('./kern.js') : null));
  if (typeof module === 'object' && module.exports) module.exports = k;
  else { root.WG.kiw.bausteine = k; }
})(typeof self !== 'undefined' ? self : this, function (K) {
  'use strict';

  /** Datentypen an den Verbindungen (Spezifikation § 7.2) */
  const TYPEN = {
    Textdaten: 'Sätze mit Label (und ggf. Teil)',
    GeteilteDaten: 'Trainings- und Testteil',
    Tokens: 'Wortlisten je Satz',
    Merkmale: 'Wörterbuch und Merkmalsvektoren',
    Modell: 'untrainiertes Modell (Einstellungen)',
    TrainiertesModell: 'trainiertes Modell',
    Vorhersagen: 'erwartete und vorhergesagte Klassen',
    Bewertung: 'Konfusionsmatrix und Kennzahlen',
    Bilddaten: 'Bilder mit Label (und ggf. Teil)',
    GeteilteBilder: 'Trainings- und Testbilder',
  };

  /** Gruppen = die sieben Schritte des MensaBot-Blatts */
  const GRUPPEN = [
    { id: 'daten', titel: '1 Daten', farbe: '#2f6f9f' },
    { id: 'teilen', titel: '2 Teilen', farbe: '#2f8f83' },
    { id: 'aufbereiten', titel: '3 Aufbereiten', farbe: '#4f8a3a' },
    { id: 'modell', titel: '4 Modell', farbe: '#8a6d1f' },
    { id: 'training', titel: '5 Training', farbe: '#b45a1c' },
    { id: 'test', titel: '6 Test', farbe: '#a33b52' },
    { id: 'qualitaet', titel: '7 Qualität', farbe: '#6a4c9c' },
    { id: 'fremd', titel: 'Orange', farbe: '#7b8794', versteckt: true },
  ];

  const QUELLE = (titel) => ({ key: 'quelle', label: 'Rechnet mit', typ: 'select', std: 'eingebaut', werte: [['eingebaut', 'Werkstatt (eingebaut)'], ['projekt', 'eigener Methode: ' + titel]] });

  const BAUSTEINE = {
    'daten-klasse': {
      gruppe: 'daten', titel: 'Datensatz aus Klasse', ein: [], aus: 'Textdaten', kette: 'text',
      info: 'Liest Texte und Labels über statische Methoden einer Projektklasse (wie Datensatz im MensaBot). Das Projekt muss kompiliert sein.',
      param: [
        { key: 'klasse', label: 'Klasse', typ: 'text', std: 'Datensatz' },
        { key: 'trT', label: 'Trainingstexte', typ: 'text', std: 'gibTrainingsTexte' },
        { key: 'trL', label: 'Trainingslabels', typ: 'text', std: 'gibTrainingsLabels' },
        { key: 'teT', label: 'Testtexte', typ: 'text', std: 'gibTestTexte' },
        { key: 'teL', label: 'Testlabels', typ: 'text', std: 'gibTestLabels' },
      ],
    },
    'daten-csv': {
      gruppe: 'daten', titel: 'CSV einfügen', ein: [], aus: 'Textdaten', kette: 'text',
      info: 'Spalten Text, Label und optional Teil (training/test). Trennzeichen Komma oder Semikolon, erste Zeile = Spaltennamen.',
      param: [{ key: 'csv', label: 'CSV-Daten', typ: 'textarea', std: 'Text;Label;Teil\nDie Lasagne war lecker.;positiv;training\nDas Essen war kalt.;negativ;training\nHeute gab es Nudeln.;neutral;training\nDie Pizza war super.;positiv;test\nDie Suppe war fade.;negativ;test\nEs gab Reis.;neutral;test' }],
    },
    annotieren: {
      gruppe: 'daten', titel: 'Annotieren', ein: ['Textdaten'], einOptional: [true], aus: 'Textdaten', kette: 'text',
      info: 'Eigene Sätze von Hand einer Klasse zuordnen (Annotation) und an die Daten anhängen. Regeln: positiv = überwiegend lobend · negativ = überwiegend kritisch · neutral = sachlich oder Lob und Kritik halten sich die Waage.',
      param: [{ key: 'zeilen', label: 'Eigene Sätze', typ: 'annotation', std: [] }],
    },
    aufteilen: {
      gruppe: 'teilen', titel: 'Aufteilen', ein: ['Textdaten'], aus: 'GeteilteDaten', kette: 'text',
      info: 'Trennt Trainings- und Testdaten – entweder nach der Spalte „Teil“ oder zufällig (reproduzierbar über den Startwert).',
      param: [
        { key: 'modus', label: 'Aufteilung', typ: 'select', std: 'spalte', werte: [['spalte', 'nach Spalte „Teil“'], ['zufall', 'zufällig']] },
        { key: 'anteil', label: 'Anteil Testdaten', typ: 'zahl', std: 0.25, min: 0.05, max: 0.9, schritt: 0.05, nur: { modus: 'zufall' } },
        { key: 'geschichtet', label: 'geschichtet (Klassenanteile gleich)', typ: 'bool', std: true, nur: { modus: 'zufall' } },
        { key: 'startwert', label: 'Startwert', typ: 'ganz', std: 42, nur: { modus: 'zufall' } },
      ],
    },
    'daten-bilder': {
      gruppe: 'daten', titel: 'Bilder aus dem Projekt', ein: [], aus: 'Bilddaten', kette: 'bild',
      info: 'Liest die Bilder des Projekts. Die Klasse (das Label) steht im Dateinamen (stop_07.png → stop) oder im Ordnernamen (stop/07.png). Liegt ein Bild in einem Ordner „training“ oder „test“, legt das den Teil fest.',
      param: [
        { key: 'quelle', label: 'Label aus', typ: 'select', std: 'name', werte: [['name', 'Dateiname (stop_07.png → stop)'], ['ordner', 'Ordnername (stop/07.png → stop)'], ['csv', 'Zuordnungstabelle (CSV)']] },
        { key: 'ordner', label: 'nur Bilder in diesem Ordner (leer = alle)', typ: 'text', std: '' },
        { key: 'trenner', label: 'Trennzeichen im Dateinamen', typ: 'text', std: '_', nur: { quelle: 'name' } },
        { key: 'csv', label: 'Zuordnung: Bild;Label;Teil (Teil optional)', typ: 'textarea', std: 'Bild;Label;Teil\n', nur: { quelle: 'csv' } },
        { key: 'teilAusOrdner', label: 'Ordner „training“/„test“ legen den Teil fest', typ: 'bool', std: true },
        { key: 'arbeitsgroesse', label: 'Arbeitsgröße (Pixel, 16–128)', typ: 'ganz', std: 64, min: 16, max: 128 },
        { key: 'max', label: 'höchstens so viele Bilder', typ: 'ganz', std: 2000, min: 1, max: 5000 },
      ],
    },
    'aufteilen-bild': {
      gruppe: 'teilen', titel: 'Aufteilen', ein: ['Bilddaten'], aus: 'GeteilteBilder', kette: 'bild',
      info: 'Trennt Trainings- und Testbilder – zufällig (reproduzierbar über den Startwert) oder nach den Ordnern „training“/„test“.',
      param: [
        { key: 'modus', label: 'Aufteilung', typ: 'select', std: 'zufall', werte: [['spalte', 'nach Ordner „training“/„test“'], ['zufall', 'zufällig']] },
        { key: 'anteil', label: 'Anteil Testbilder', typ: 'zahl', std: 0.25, min: 0.05, max: 0.9, schritt: 0.05, nur: { modus: 'zufall' } },
        { key: 'geschichtet', label: 'geschichtet (Klassenanteile gleich)', typ: 'bool', std: true, nur: { modus: 'zufall' } },
        { key: 'startwert', label: 'Startwert', typ: 'ganz', std: 42, nur: { modus: 'zufall' } },
      ],
    },
    'bilder-veraendern': {
      gruppe: 'aufbereiten', titel: 'Bilder verändern', ein: ['GeteilteBilder'], aus: 'GeteilteBilder', kette: 'bild',
      info: 'Dreht, verrauscht, verdeckt, verschiebt oder spiegelt Bilder oder ändert die Helligkeit – zufällig, aber wiederholbar (Startwert). Auf Testbilder angewandt zeigt das die Grenzen des Modells; als zusätzliche Kopien der Trainingsbilder (Datenvermehrung) macht es das Modell robuster.',
      param: [
        { key: 'art', label: 'Veränderung', typ: 'select', std: 'drehen', werte: [['drehen', 'drehen (Stärke = höchstens ± Grad)'], ['rauschen', 'Rauschen (Stärke = Anteil an 255)'], ['verdecken', 'verdecken (Stärke = Flächenanteil)'], ['helligkeit', 'Helligkeit (Stärke = höchstens ± Anteil)'], ['spiegeln', 'spiegeln (links ↔ rechts)'], ['verschieben', 'verschieben (Stärke = Anteil der Kante)']] },
        { key: 'staerke', label: 'Stärke', typ: 'zahl', std: 15, min: 0, max: 180, schritt: 0.05 },
        { key: 'auf', label: 'anwenden auf', typ: 'select', std: 'test', werte: [['test', 'Testbilder'], ['training', 'Trainingsbilder'], ['beide', 'beide']] },
        { key: 'modus', label: 'Modus', typ: 'select', std: 'ersetzen', werte: [['ersetzen', 'Bilder ersetzen'], ['hinzufuegen', 'veränderte Kopien hinzufügen (Datenvermehrung)']] },
        { key: 'kopien', label: 'Kopien je Bild (1–5)', typ: 'ganz', std: 1, min: 1, max: 5, nur: { modus: 'hinzufuegen' } },
        { key: 'startwert', label: 'Startwert', typ: 'ganz', std: 42 },
      ],
    },
    'pixel-merkmale': {
      gruppe: 'aufbereiten', titel: 'Pixel-Merkmale', ein: ['GeteilteBilder'], aus: 'Merkmale', kette: 'bild',
      info: 'Verkleinert jedes Bild auf N × N Pixel (Kastenfilter: Mittelwert der Pixel) und macht daraus einen Vektor – zeilenweise, je Pixel rot, grün, blau (oder ein Grauwert).',
      param: [
        { key: 'groesse', label: 'Kantenlänge N (4–32)', typ: 'ganz', std: 16, min: 4, max: 32 },
        { key: 'farbe', label: 'Farbe', typ: 'select', std: 'rgb', werte: [['rgb', 'Farbe (3 Werte je Pixel)'], ['grau', 'Graustufen (1 Wert je Pixel)']] },
        { key: 'normierung', label: 'Werte', typ: 'select', std: '0bis1', werte: [['0bis1', '0 bis 1 (Wert / 255)'], ['invertiert', '1 bis 0 (dunkel = 1, z. B. Schrift auf Papier)'], ['binaer', 'schwarz/weiß (0 oder 1, Schwelle 128)']] },
      ],
    },
    tokenisieren: {
      gruppe: 'aufbereiten', titel: 'Tokenisieren', ein: ['GeteilteDaten'], aus: 'Tokens', kette: 'text',
      info: 'R1: Kleinbuchstaben; ein Wort ist eine Folge aus a–z, ä, ö, ü, ß. Alle anderen Zeichen trennen und fallen weg.',
      param: [QUELLE('Woerterbuch.tokenisiere')],
    },
    stoppwoerter: {
      gruppe: 'aufbereiten', titel: 'Stoppwörter', ein: ['Tokens'], aus: 'Tokens', kette: 'text',
      info: 'Entfernt häufige Füllwörter. Achtung: „nicht“ oder „kein“ tragen die Wertung – sie gehören nicht auf die Liste.',
      param: [{ key: 'liste', label: 'Stoppwörter (durch Leerzeichen getrennt)', typ: 'textarea', std: K.STOPPWOERTER }],
    },
    stemming: {
      gruppe: 'aufbereiten', titel: 'Stemming', ein: ['Tokens'], aus: 'Tokens', kette: 'text',
      info: 'Vereinheitlicht Wortformen: schneidet eine Endung ab (' + K.ENDUNGEN.join(', ') + '), wenn mindestens 3 Buchstaben bleiben. „unfreundliches“ → „unfreundlich“.',
      param: [],
    },
    bigramme: {
      gruppe: 'aufbereiten', titel: 'Bigramme', ein: ['Tokens'], aus: 'Tokens', kette: 'text',
      info: 'Wortpaare als zusätzliche Merkmale: „nicht lecker“ → nicht_lecker. So bleibt ein Teil der Reihenfolge erhalten.',
      param: [{ key: 'einzeln', label: 'Einzelwörter behalten', typ: 'bool', std: true }],
    },
    bow: {
      gruppe: 'aufbereiten', titel: 'Bag of Words', ein: ['Tokens'], aus: 'Merkmale', kette: 'text',
      info: 'R2/R3: Das Wörterbuch entsteht nur aus den Trainingsdaten (sonst Datenleck). Jedes Wort wird eine Stelle im Merkmalsvektor.',
      param: [{ key: 'modus', label: 'Werte', typ: 'select', std: 'binaer', werte: [['binaer', 'binär (0/1, wie R3)'], ['anzahl', 'Häufigkeit']] }, QUELLE('Klasse Woerterbuch')],
    },
    netz: {
      gruppe: 'modell', titel: 'Neuronales Netz', ein: [], aus: 'Modell',
      info: 'Eine verdeckte Schicht, Sigmoid in allen Neuronen, Startgewichte aus java.util.Random(Startwert) zwischen −0,5 und 0,5. Training: Gradientenabstieg Satz für Satz.',
      param: [
        { key: 'verdeckt', label: 'verdeckte Neuronen', typ: 'ganz', std: 8, min: 1, max: 64 },
        { key: 'lernrate', label: 'Lernrate', typ: 'zahl', std: 0.5, min: 0.001, max: 5, schritt: 0.05 },
        { key: 'durchlaeufe', label: 'Durchläufe', typ: 'ganz', std: 100, min: 1, max: 2000 },
        { key: 'startwert', label: 'Startwert', typ: 'ganz', std: 42 },
        QUELLE('Klasse Netz (+ Klassifikator.zielVektor)'),
      ],
    },
    baum: {
      gruppe: 'modell', titel: 'Entscheidungsbaum', ein: [], aus: 'Modell',
      info: 'Stellt nacheinander Ja/Nein-Fragen – bei Texten „Kommt Wort X vor?“, bei Bildern „Ist der Wert von Pixel (x, y) größer als s?“. Gewählt wird jeweils die Frage mit dem größten Informationsgewinn (Entropie).',
      param: [{ key: 'maxTiefe', label: 'maximale Tiefe', typ: 'ganz', std: 6, min: 1, max: 30 }, { key: 'minBlatt', label: 'mindestens Beispiele je Blatt', typ: 'ganz', std: 1, min: 1, max: 50 }],
    },
    knn: {
      gruppe: 'modell', titel: 'k-nächste Nachbarn', ein: [], aus: 'Modell',
      info: 'Ein Testbeispiel (Satz oder Bild) bekommt die Klasse, die unter seinen k ähnlichsten Trainingsbeispielen am häufigsten vorkommt. Für die Trainingsgenauigkeit zählt jedes Trainingsbeispiel nicht als sein eigener Nachbar.',
      param: [{ key: 'k', label: 'k (Anzahl Nachbarn)', typ: 'ganz', std: 3, min: 1, max: 50 }, { key: 'abstand', label: 'Abstand', typ: 'select', std: 'euklid', werte: [['euklid', 'euklidisch'], ['kosinus', 'Kosinus (Winkel)']] }],
    },
    trainieren: {
      gruppe: 'training', titel: 'Trainieren', ein: ['Merkmale', 'Modell'], aus: 'TrainiertesModell',
      info: 'Passt das Modell an die Trainingsdaten an. Beim Netz: Backpropagation, quadratischer Fehler, Fehler je Durchlauf.',
      param: [],
    },
    testen: {
      gruppe: 'test', titel: 'Testen', ein: ['TrainiertesModell'], aus: 'Vorhersagen',
      info: 'Klassifiziert die Testdaten – Texte oder Bilder (Netz: Argmax, bei Gleichstand die kleinere Klassennummer).',
      param: [{ key: 'training', label: 'Trainingsgenauigkeit zum Vergleich', typ: 'bool', std: true }, QUELLE('Klassifikator.gibKlasse (nur Netz)')],
    },
    bewerten: {
      gruppe: 'qualitaet', titel: 'Bewerten', ein: ['Vorhersagen'], aus: 'Bewertung',
      info: 'Konfusionsmatrix (Zeile = erwartet, Spalte = vorhergesagt), Genauigkeit, Präzision, Spezifität, Sensitivität.',
      param: [QUELLE('Klasse Bewertung')],
    },
    platzhalter: {
      gruppe: 'fremd', titel: 'Orange-Widget', ein: [], aus: null,
      info: 'Aus einer Orange-Datei übernommen, aber von der Werkstatt nicht unterstützt. Hat keine Wirkung.',
      param: [{ key: 'name', label: 'Widget', typ: 'text', std: '' }],
    },
  };

  /** Welche Projekt-Methoden ein Baustein mit „eigener Methode“ braucht und welche Selbsttest-Aufgaben dazu gehören (MensaBot) */
  const PROJEKT = {
    tokenisieren: { brauche: [['Woerterbuch', 'tokenisiere', 1, true]], tests: ['A'] },
    bow: { brauche: [['Woerterbuch', '<init>', 0], ['Woerterbuch', 'fuegeHinzu', 1, false], ['Woerterbuch', 'gibMerkmale', 1, false], ['Woerterbuch', 'gibGroesse', 0, false]], tests: ['A', 'B', 'C'] },
    netz: { brauche: [['Netz', '<init>', 4], ['Netz', 'trainiereSchritt', 3, false], ['Netz', 'vorwaerts', 1, false], ['Klassifikator', 'zielVektor', 1, true]], tests: ['D1', 'E'] },
    testen: { brauche: [['Klassifikator', 'gibKlasse', 1, true]], tests: ['D2'] },
    bewerten: { brauche: [['Bewertung', '<init>', 0], ['Bewertung', 'erfasse', 2, false], ['Bewertung', 'gibAnzahl', 2, false], ['Bewertung', 'genauigkeit', 0, false], ['Bewertung', 'praezision', 1, false], ['Bewertung', 'spezifitaet', 1, false]], tests: ['F1', 'F2', 'G1', 'G2'] },
  };
  const nutztProjekt = n => !!(PROJEKT[n.typ] && n.p && n.p.quelle === 'projekt');

  const std = typ => { const o = {}; for (const p of BAUSTEINE[typ].param) o[p.key] = Array.isArray(p.std) ? p.std.slice() : p.std; return o; };

  /** Die Standard-Pipeline des MensaBot */
  function standardPipeline(quelle) {
    const n = (id, typ, x, y, p) => ({ id, typ, x, y, p: Object.assign(std(typ), p || {}) });
    return {
      version: 1,
      nodes: [
        quelle === 'csv' ? n('d', 'daten-csv', 20, 30) : n('d', 'daten-klasse', 20, 30),
        n('a', 'aufteilen', 230, 30), n('t', 'tokenisieren', 440, 30), n('b', 'bow', 650, 30),
        n('m', 'netz', 20, 210), n('tr', 'trainieren', 230, 210), n('te', 'testen', 440, 210), n('q', 'bewerten', 650, 210),
      ],
      edges: [
        { von: 'd', nach: 'a', port: 0 }, { von: 'a', nach: 't', port: 0 }, { von: 't', nach: 'b', port: 0 },
        { von: 'b', nach: 'tr', port: 0 }, { von: 'm', nach: 'tr', port: 1 }, { von: 'tr', nach: 'te', port: 0 }, { von: 'te', nach: 'q', port: 0 },
      ],
    };
  }

  /** Bildkette: Bilder → Aufteilen → Pixel-Merkmale → Trainieren (Netz) → Testen → Bewerten */
  function standardBildPipeline() {
    const n = (id, typ, x, y, p) => ({ id, typ, x, y, p: Object.assign(std(typ), p || {}) });
    return {
      version: 1,
      nodes: [
        n('d', 'daten-bilder', 20, 30), n('a', 'aufteilen-bild', 230, 30), n('px', 'pixel-merkmale', 440, 30),
        n('m', 'netz', 20, 210, { verdeckt: 16, lernrate: 0.1, durchlaeufe: 200 }), n('tr', 'trainieren', 230, 210), n('te', 'testen', 440, 210), n('q', 'bewerten', 650, 210),
      ],
      edges: [
        { von: 'd', nach: 'a', port: 0 }, { von: 'a', nach: 'px', port: 0 }, { von: 'px', nach: 'tr', port: 0 },
        { von: 'm', nach: 'tr', port: 1 }, { von: 'tr', nach: 'te', port: 0 }, { von: 'te', nach: 'q', port: 0 },
      ],
    };
  }
  /** Standard-Stärke je Veränderung (wird beim Wechsel der Art gesetzt) */
  const STAERKE_STD = { drehen: 15, rauschen: 0.1, verdecken: 0.2, helligkeit: 0.3, spiegeln: 0, verschieben: 0.1 };
  const istBildBaustein = typ => !!(BAUSTEINE[typ] && BAUSTEINE[typ].kette === 'bild');
  const BILD_NICHT_JAVA = 'Bildketten lassen sich (noch) nicht als Java exportieren – die MensaBot-Klassen kennen keine Bilder.';

  /** Pipeline aus Datei lesen und reparieren (unbekannte Bausteine/Verbindungen fallen weg, fehlende Parameter = Standard) */
  function normalisiere(pl) {
    const out = { version: 1, nodes: [], edges: [] };
    if (pl && typeof pl === 'object') for (const k of ['erlaubteBausteine', 'codeExport']) if (pl[k] !== undefined) out[k] = pl[k];
    for (const nd of (pl && pl.nodes) || []) {
      if (!nd || !BAUSTEINE[nd.typ] || !nd.id) continue;
      const p = Object.assign(std(nd.typ), nd.p || {});
      if (nd.typ === 'annotieren') p.zeilen = (Array.isArray(p.zeilen) ? p.zeilen : []).filter(z => z && typeof z === 'object').map(z => ({ text: String(z.text || ''), label: String(z.label || ''), teil: z.teil === 'training' ? 'training' : 'test' }));
      out.nodes.push({ id: String(nd.id), typ: nd.typ, x: Math.round(+nd.x || 0), y: Math.round(+nd.y || 0), p });
    }
    const ids = new Set(out.nodes.map(n => n.id));
    for (const e of (pl && pl.edges) || []) {
      if (!e || !ids.has(e.von) || !ids.has(e.nach)) continue;
      const ziel = out.nodes.find(n => n.id === e.nach), quelle = out.nodes.find(n => n.id === e.von);
      const port = +e.port || 0;
      if (!BAUSTEINE[quelle.typ].aus || BAUSTEINE[ziel.typ].ein[port] !== BAUSTEINE[quelle.typ].aus) continue;
      if (out.edges.some(x => x.nach === e.nach && x.port === port)) continue;
      out.edges.push({ von: e.von, nach: e.nach, port });
    }
    return out;
  }

  /** Darf diese Verbindung entstehen? → null oder Begründung */
  function pruefeVerbindung(pl, von, nach, port) {
    const q = pl.nodes.find(n => n.id === von), z = pl.nodes.find(n => n.id === nach);
    if (!q || !z) return 'Baustein fehlt';
    if (von === nach) return 'Ein Baustein kann nicht mit sich selbst verbunden werden';
    const soll = BAUSTEINE[z.typ].ein[port], ist = BAUSTEINE[q.typ].aus;
    if (!ist) return `„${BAUSTEINE[q.typ].titel}“ hat keinen Ausgang`;
    if (soll === undefined) return `„${BAUSTEINE[z.typ].titel}“ hat keinen Eingang`;
    if (soll !== ist) return `„${BAUSTEINE[z.typ].titel}“ braucht ${soll} (${TYPEN[soll]}), „${BAUSTEINE[q.typ].titel}“ liefert ${ist} (${TYPEN[ist]})`;
    const nachfolger = id => pl.edges.filter(e => e.von === id).map(e => e.nach);
    const stack = [nach], seen = new Set();
    while (stack.length) { const x = stack.pop(); if (x === von) return 'Diese Verbindung würde einen Kreis bilden'; if (seen.has(x)) continue; seen.add(x); stack.push(...nachfolger(x)); }
    return null;
  }

  /** Hinweise zur Pipeline – didaktische Warnungen, keine Fehler */
  function hinweise(pl, erg) {
    const out = [];
    const quelleVon = (id, port) => { const e = pl.edges.find(x => x.nach === id && x.port === port); return e ? pl.nodes.find(n => n.id === e.von) : null; };
    for (const n of pl.nodes) {
      const d = BAUSTEINE[n.typ];
      const fehlend = d.ein.map((t, i) => (d.einOptional && d.einOptional[i]) || pl.edges.some(e => e.nach === n.id && e.port === i) ? null : t).filter(Boolean);
      if (fehlend.length) out.push({ id: n.id, text: `„${d.titel}“: Eingang ${fehlend.join(', ')} ist nicht verbunden.` });
      if (n.typ === 'stoppwoerter' && /(^|\s)(nicht|kein|keine|nie)(\s|$)/i.test(n.p.liste)) out.push({ id: n.id, text: '„Stoppwörter“: Die Liste enthält ein Wort wie „nicht“ – dann geht die Verneinung verloren.' });
      if (n.typ === 'bilder-veraendern' && n.p.modus === 'hinzufuegen' && n.p.auf !== 'training') out.push({ id: n.id, text: '„Bilder verändern“: Testdaten zu vermehren verfälscht die Bewertung – Kopien nur zu den Trainingsbildern hinzufügen.' });
      if (n.typ === 'trainieren') {
        const m = quelleVon(n.id, 0), mo = quelleVon(n.id, 1);
        if (m && m.typ === 'pixel-merkmale' && mo && mo.typ === 'netz' && +mo.p.lernrate > 0.2) {
          const N = +m.p.groesse, k = m.p.farbe === 'grau' ? 1 : 3;
          out.push({ id: mo.id, text: `„Neuronales Netz“: Bei vielen Eingaben (hier ${N}·${N}·${k} = ${N * N * k}) sättigen die Neuronen schnell – Lernrate 0,05 bis 0,1 versuchen.` });
        }
      }
      const r = erg && erg.get && erg.get(n.id);
      if (n.typ === 'pixel-merkmale' && n.p.normierung === '0bis1' && r && r.wert && r.wert.training.x.length) {
        let s = 0, z = 0; for (const x of r.wert.training.x) for (const v of x) { s += v; z++; }
        if (s / z > 0.75) out.push({ id: n.id, text: '„Pixel-Merkmale“: Fast alle Zahlen sind nahe 1 (heller Hintergrund) – das Netz lernt dann schlecht. Werte „1 bis 0 (dunkel = 1)“ versuchen: Dann zählen die Striche, nicht das Papier.' });
      }
      if (n.typ === 'daten-bilder' && r && r.wert) {
        const f = r.wert.formate || {};
        if ((f.jpg || 0) + (f.webp || 0) + (f.andere || 0) > 0) out.push({ id: n.id, text: '„Bilder aus dem Projekt“: JPEG-Bilder werden nicht in jedem Browser gleich dekodiert – für vergleichbare Ergebnisse PNG verwenden.' });
        const anz = new Map(); for (const l of r.wert.labels) anz.set(l, (anz.get(l) || 0) + 1);
        const z = [...anz.values()];
        if (z.length > 1 && Math.max(...z) > 3 * Math.min(...z)) out.push({ id: n.id, text: '„Bilder aus dem Projekt“: Die Klassen sind ungleich groß – die Genauigkeit allein ist dann wenig aussagekräftig (Präzision/Sensitivität ansehen).' });
      }
    }
    return out;
  }

  // ------------------------------------------------------------ Ausführung
  function klassenAus(labels) {
    const uniq = [...new Set(labels)];
    if (uniq.every(l => K.KLASSEN.includes(l))) return K.KLASSEN.slice();
    return uniq;
  }
  const pause = () => new Promise(r => setTimeout(r, 0));
  const fehlerText = e => (e && (e.$javaText || (typeof e.getMessage === 'function' && (e.constructor && e.constructor.$javaName ? e.constructor.$javaName + ': ' : '') + (e.getMessage() || '')) || e.message)) || String(e);

  /** Prüft, ob die Projektklassen für einen „eigene Methode“-Baustein da sind → null oder Fehlertext */
  function projektPruefen(n, meta) {
    const d = PROJEKT[n.typ]; if (!d) return null;
    for (const [k, m, np, st] of d.brauche) {
      const c = meta && meta[k];
      if (!c) return `Klasse ${k} fehlt oder ist nicht kompiliert`;
      if (m === '<init>') { if (!(c.ctors || []).some(x => x.params.length === np) && !(np === 0 && !(c.ctors || []).length)) return `Konstruktor ${k}(${np} Parameter) fehlt`; continue; }
      if (!(c.methods || []).some(x => x.name === m && x.params.length === np && (st === undefined || !!x.isStatic === st))) return `${k}.${m}(…) fehlt`;
    }
    return null;
  }

  /**
   * Führt die Pipeline aus.
   * ctx.ladeArray(klasse, methode) → String-Array aus dem Projekt; ctx.projekt → Aufrufe von Projektmethoden (siehe oberflaeche.js);
   * ctx.trainiereNetz(auftrag) → Promise (Web Worker), ctx.onStart/onFertig/onFortschritt, ctx.abbruch() → true = abbrechen.
   * Rückgabe: { erg: Map id → {wert, fehler}, reihenfolge }
   */
  async function fuehreAus(pl, ctx) {
    ctx = ctx || {};
    const erg = new Map();
    const grad = new Map(pl.nodes.map(n => [n.id, 0]));
    for (const e of pl.edges) grad.set(e.nach, grad.get(e.nach) + 1);
    const queue = pl.nodes.filter(n => grad.get(n.id) === 0).map(n => n.id), reihenfolge = [];
    while (queue.length) { const id = queue.shift(); reihenfolge.push(id); for (const e of pl.edges.filter(x => x.von === id)) { grad.set(e.nach, grad.get(e.nach) - 1); if (grad.get(e.nach) === 0) queue.push(e.nach); } }
    for (const id of reihenfolge) {
      const n = pl.nodes.find(x => x.id === id), def = BAUSTEINE[n.typ];
      if (!def.aus) { erg.set(id, { fehler: 'Wird von der Werkstatt nicht unterstützt (aus Orange übernommen)', folge: true }); continue; }
      if (ctx.abbruch && ctx.abbruch()) { erg.set(id, { fehler: 'abgebrochen', folge: true }); continue; }
      const eing = def.ein.map((t, i) => { const e = pl.edges.find(x => x.nach === id && x.port === i); return e ? erg.get(e.von) : (def.einOptional && def.einOptional[i] ? { wert: undefined, optional: true } : undefined); });
      if (eing.some(x => !x)) { erg.set(id, { fehler: 'Eingang nicht verbunden' }); continue; }
      if (eing.find(x => x.fehler)) { erg.set(id, { fehler: 'Vorheriger Baustein hat einen Fehler', folge: true }); continue; }
      if (nutztProjekt(n)) { const f = !ctx.projekt ? 'Eigene Methoden gehen nur in W9K Classes mit kompiliertem Projekt' : projektPruefen(n, ctx.projekt.meta()); if (f) { erg.set(id, { fehler: f }); continue; } }
      if (ctx.onStart) ctx.onStart(id);
      try { erg.set(id, { wert: await LAUF[n.typ](n.p, eing.map(x => x.wert), ctx, id) }); }
      catch (e) { erg.set(id, { fehler: (nutztProjekt(n) ? 'In der eigenen Methode: ' : '') + fehlerText(e) }); }
      if (ctx.onFertig) ctx.onFertig(id, erg.get(id));
      await pause();
    }
    return { erg, reihenfolge };
  }

  const LAUF = {
    async 'daten-klasse'(p, _, ctx) {
      if (!ctx.ladeArray) throw new Error('Kein Projekt verfügbar');
      const get = m => { const a = ctx.ladeArray(p.klasse, m); if (!Array.isArray(a)) throw new Error(`${p.klasse}.${m}() liefert kein String-Array`); return a.map(x => x === null || x === undefined ? '' : String(x)); };
      const trT = get(p.trT), trL = get(p.trL), teT = get(p.teT), teL = get(p.teL);
      if (trT.length !== trL.length) throw new Error(`${p.trT} (${trT.length}) und ${p.trL} (${trL.length}) sind verschieden lang`);
      if (teT.length !== teL.length) throw new Error(`${p.teT} (${teT.length}) und ${p.teL} (${teL.length}) sind verschieden lang`);
      return { texte: trT.concat(teT), labels: trL.concat(teL), teil: trT.map(() => 'training').concat(teT.map(() => 'test')), quelle: 'klasse' };
    },
    async 'daten-csv'(p) {
      const rows = K.parseCSV(p.csv);
      if (rows.length < 2) throw new Error('Die CSV braucht eine Kopfzeile und mindestens eine Datenzeile');
      const kopf = rows[0].map(x => x.trim().toLowerCase());
      const ci = n => kopf.indexOf(n);
      const iT = ci('text') >= 0 ? ci('text') : 0, iL = ci('label') >= 0 ? ci('label') : 1, iP = ci('teil');
      const daten = rows.slice(1).filter(r => (r[iT] || '').trim() !== '');
      return { texte: daten.map(r => r[iT].trim()), labels: daten.map(r => (r[iL] || '').trim()), teil: iP >= 0 ? daten.map(r => (r[iP] || '').trim().toLowerCase()) : null, quelle: 'csv' };
    },
    async annotieren(p, [d]) {
      const z = (p.zeilen || []).filter(r => r.text.trim() !== '');
      const ohne = z.filter(r => !r.label); if (ohne.length) throw new Error(`${ohne.length} eigene${ohne.length > 1 ? '' : 'r'} Satz ohne Label – bitte zuordnen`);
      const basis = d || { texte: [], labels: [], teil: [] };
      const teilBasis = basis.teil || basis.texte.map(() => '');
      return { texte: basis.texte.concat(z.map(r => r.text.trim())), labels: basis.labels.concat(z.map(r => r.label)), teil: teilBasis.concat(z.map(r => r.teil)), quelle: basis.quelle || 'annotation', eigene: z.length };
    },
    async aufteilen(p, [d]) {
      const { tr, te } = teilIndizes(p, d, 'Die Daten haben keine Spalte „Teil“ – Aufteilung „zufällig“ wählen');
      const teil = idx => ({ texte: idx.map(i => d.texte[i]), labels: idx.map(i => d.labels[i]) });
      return { training: teil(tr), test: teil(te), klassen: klassenAus(tr.map(i => d.labels[i])) };
    },
    async 'daten-bilder'(p, _, ctx, id) {
      if (!ctx.ladeBilder || !ctx.dekodiere) throw new Error('Bilder lassen sich nur in W9K Classes lesen (kein Projekt verfügbar)');
      const ordner = String(p.ordner || '').trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
      let liste = (await ctx.ladeBilder({ ordner })).filter(b => !ordner || b.pfad === ordner || b.pfad.startsWith(ordner + '/'));
      liste.sort((a, b) => (a.pfad < b.pfad ? -1 : a.pfad > b.pfad ? 1 : 0));
      if (!liste.length) throw new Error(ordner ? `Keine Bilder im Ordner „${ordner}“ gefunden` : 'Keine Bilder im Projekt gefunden (PNG, JPEG, GIF, BMP, WebP – direkt im Projektordner oder in Unterordnern)');
      const max = Math.max(1, Math.trunc(+p.max) || 2000);
      const N = Math.trunc(+p.arbeitsgroesse);
      if (!(N >= 16 && N <= 128)) throw new Error('Arbeitsgröße: ganze Zahl von 16 bis 128');
      const zuord = p.quelle === 'csv' ? csvZuordnung(p.csv) : null;
      const namen = [], labels = [], teil = [], bilder = [], ohne = [], formate = {};
      let mitTeil = false;
      for (const b of liste) {
        const teile = b.pfad.split('/'), datei = teile.pop();
        let label = '', t = '';
        if (p.teilAusOrdner) { const o = teile.map(x => x.toLowerCase()); if (o.includes('test')) t = 'test'; else if (o.includes('training')) t = 'training'; }
        const ordnerOhneTeil = p.teilAusOrdner ? teile.filter(x => !/^(training|test)$/i.test(x)) : teile;
        if (p.quelle === 'ordner') label = ordnerOhneTeil.length ? ordnerOhneTeil[ordnerOhneTeil.length - 1] : '';
        else if (p.quelle === 'csv') { const z = zuord.get(b.pfad) || zuord.get(datei); if (z) { label = z.label; if (z.teil) t = z.teil; } }
        else label = labelAusName(datei, p.trenner);
        if (!label) { ohne.push(b.pfad); continue; }
        if (namen.length >= max) continue;
        namen.push(b.pfad); labels.push(label); teil.push(t); if (t) mitTeil = true;
        const ext = (/\.([a-z]+)$/i.exec(datei) || [, ''])[1].toLowerCase(), f = ext === 'png' ? 'png' : /^jpe?g$/.test(ext) ? 'jpg' : ext === 'webp' ? 'webp' : 'andere';
        formate[f] = (formate[f] || 0) + 1;
        bilder.push(b);
      }
      if (ohne.length) throw new Error(`${ohne.length} Bild${ohne.length > 1 ? 'er' : ''} ohne erkennbares Label, z. B. ${ohne.slice(0, 3).join(', ')}` + (p.quelle === 'name' ? ` – der Dateiname braucht die Form <klasse>${p.trenner || '_'}<nummer>.png` : p.quelle === 'ordner' ? ' – die Bilder müssen in einem Ordner liegen, der wie die Klasse heißt' : ' – in der Zuordnungstabelle fehlt das Bild'));
      if (new Set(labels).size < 2) throw new Error(`Nur eine Klasse gefunden (${labels[0]}) – es braucht mindestens 2 Klassen`);
      const fertig = [];
      for (let i = 0; i < bilder.length; i++) {
        let roh;
        try { roh = await ctx.dekodiere(bilder[i].dataURL); } catch (e) { throw new Error(`Bild ${namen[i]} lässt sich nicht dekodieren` + (e && e.message ? ': ' + e.message : '')); }
        const q = K.quadratisch(K.rgbaZuRgb(roh.rgba, roh.w, roh.h));
        fertig.push(K.verkleinere(q, Math.min(q.w, N)));
        if (ctx.abbruch && ctx.abbruch()) throw new Error('abgebrochen');
        if (ctx.onFortschritt && (i % 10 === 9)) { ctx.onFortschritt(id, (i + 1) / bilder.length); await pause(); }
      }
      // alle Bilder gleich groß (kleine Bilder werden nicht vergrößert – dann gilt die kleinste Kante)
      const n = Math.min(...fertig.map(b => b.w));
      const gleich = fertig.map(b => (b.w === n ? b : K.verkleinere(b, n)));
      return { art: 'bild', namen, texte: namen.slice(), labels, teil: mitTeil ? teil : null, bilder: gleich, groesse: n, quelle: 'bilder', formate };
    },
    async 'aufteilen-bild'(p, [d]) {
      const { tr, te } = teilIndizes(p, d, 'Die Bilder liegen nicht in Ordnern „training“/„test“ – Aufteilung „zufällig“ wählen');
      const teil = idx => ({ namen: idx.map(i => d.namen[i]), texte: idx.map(i => d.namen[i]), labels: idx.map(i => d.labels[i]), bilder: idx.map(i => d.bilder[i]) });
      return { art: 'bild', training: teil(tr), test: teil(te), klassen: klassenAus(tr.map(i => d.labels[i])), groesse: d.groesse };
    },
    async 'bilder-veraendern'(p, [g]) {
      const art = p.art, st = +p.staerke, kopien = Math.trunc(+p.kopien) || 1;
      if (!(st >= 0)) throw new Error('Stärke: Zahl ab 0');
      if (art !== 'drehen' && art !== 'spiegeln' && st > 1) throw new Error('Stärke: bei dieser Veränderung ein Anteil von 0 bis 1');
      if (p.modus === 'hinzufuegen' && !(kopien >= 1 && kopien <= 5)) throw new Error('Kopien je Bild: 1 bis 5');
      const r = new K.JavaRandom(Math.trunc(+p.startwert) || 0), paare = [];
      const bezeichnung = { drehen: 'gedreht', rauschen: 'verrauscht', verdecken: 'verdeckt', helligkeit: 'Helligkeit', spiegeln: 'gespiegelt', verschieben: 'verschoben' }[art] || art;
      const bearbeite = s => {
        const out = { namen: s.namen.slice(), texte: s.texte.slice(), labels: s.labels.slice(), bilder: s.bilder.slice() };
        if (p.modus === 'hinzufuegen') {
          s.bilder.forEach((b, i) => { for (let c = 1; c <= kopien; c++) { const v = K.veraendere(b, art, r, st); const nm = `${s.namen[i]} (${bezeichnung} ${c})`; out.namen.push(nm); out.texte.push(nm); out.labels.push(s.labels[i]); out.bilder.push(v); if (paare.length < 8) paare.push({ name: nm, vorher: b, nachher: v }); } });
        } else {
          s.bilder.forEach((b, i) => { const v = K.veraendere(b, art, r, st); out.bilder[i] = v; if (paare.length < 8) paare.push({ name: s.namen[i], vorher: b, nachher: v }); });
        }
        return out;
      };
      const tr = p.auf === 'test' ? g.training : bearbeite(g.training);
      const te = p.auf === 'training' ? g.test : bearbeite(g.test);
      return { art: 'bild', training: tr, test: te, klassen: g.klassen, groesse: g.groesse, paare, veraenderung: { art, staerke: st, auf: p.auf, modus: p.modus } };
    },
    async 'pixel-merkmale'(p, [g]) {
      const N = Math.trunc(+p.groesse);
      if (!(N >= 4 && N <= 32)) throw new Error('Kantenlänge N: ganze Zahl von 4 bis 32');
      const namen = K.pixelNamen(N, p.farbe), wb = new K.Woerterbuch(); wb.fuegeHinzu(namen);
      const m = s => Object.assign({}, s, { x: s.bilder.map(b => K.pixelVektor(b, N, p.farbe, p.normierung)) });
      return { art: 'bild', training: m(g.training), test: m(g.test), klassen: g.klassen, bild: { n: N, kanaele: p.farbe === 'grau' ? 1 : 3, farbe: p.farbe, normierung: p.normierung }, merkmalNamen: namen, woerterbuch: wb, schritte: [] };
    },
    async tokenisieren(p, [g], ctx) {
      const tok = p.quelle === 'projekt' ? (t => { const a = ctx.projekt.statisch('Woerterbuch', 'tokenisiere', [t]); if (!Array.isArray(a)) throw new Error('tokenisiere liefert kein Array'); return a.map(String); }) : K.tokenisiere;
      const t = s => ({ texte: s.texte, labels: s.labels, tokens: s.texte.map(tok) });
      return { training: t(g.training), test: t(g.test), klassen: g.klassen, schritte: [] };
    },
    async stoppwoerter(p, [g]) { return schritt(g, ['stopp', p.liste], t => K.filtereStoppwoerter(t, p.liste)); },
    async stemming(p, [g]) { return schritt(g, ['stamm'], t => t.map(K.stamm)); },
    async bigramme(p, [g]) { return schritt(g, ['bigramme', !!p.einzeln], t => K.bigramme(t, !!p.einzeln)); },
    async bow(p, [g], ctx) {
      if (p.quelle === 'projekt') {
        if (p.modus !== 'binaer') throw new Error('Die Klasse Woerterbuch arbeitet binär (R3) – „Häufigkeit“ geht nur mit der Werkstatt');
        if (g.schritte.some(s => s[0] === 'bigramme')) throw new Error('Bigramme gehen nicht mit der Klasse Woerterbuch: R1 trennt „nicht_lecker“ am Unterstrich');
        const P = ctx.projekt, wb = P.neu('Woerterbuch', []);
        const text = (s, i) => g.schritte.length ? s.tokens[i].join(' ') : s.texte[i];
        g.training.texte.forEach((_, i) => P.rufe(wb, 'Woerterbuch', 'fuegeHinzu', [text(g.training, i)]));
        const n = P.rufe(wb, 'Woerterbuch', 'gibGroesse', []);
        const woerter = []; const hatWort = P.meta().Woerterbuch.methods.some(m => m.name === 'gibWort');
        for (let i = 0; i < n; i++) woerter.push(hatWort ? String(P.rufe(wb, 'Woerterbuch', 'gibWort', [i])) : '#' + i);
        const anzeige = new K.Woerterbuch(); anzeige.fuegeHinzu(woerter);
        const m = s => Object.assign({}, s, { x: s.texte.map((_, i) => { const v = P.rufe(wb, 'Woerterbuch', 'gibMerkmale', [text(s, i)]); if (!Array.isArray(v)) throw new Error('gibMerkmale liefert kein Array'); if (v.length !== n) throw new Error(`gibMerkmale liefert ${v.length} statt ${n} Stellen`); return v.map(Number); }) });
        return { training: m(g.training), test: m(g.test), klassen: g.klassen, woerterbuch: anzeige, modus: p.modus, schritte: g.schritte, projekt: true };
      }
      const wb = new K.Woerterbuch();
      for (const t of g.training.tokens) wb.fuegeHinzu(t);
      const m = s => Object.assign({}, s, { x: s.tokens.map(t => wb.gibMerkmale(t, p.modus)) });
      return { training: m(g.training), test: m(g.test), klassen: g.klassen, woerterbuch: wb, modus: p.modus, schritte: g.schritte };
    },
    async netz(p) {
      const v = +p.verdeckt, d = +p.durchlaeufe, lr = +p.lernrate;
      if (!(v >= 1 && v <= 64 && Number.isInteger(v))) throw new Error('verdeckte Neuronen: ganze Zahl von 1 bis 64');
      if (!(d >= 1 && d <= 2000 && Number.isInteger(d))) throw new Error('Durchläufe: ganze Zahl von 1 bis 2000');
      if (!(lr > 0)) throw new Error('Lernrate muss größer als 0 sein');
      return { art: 'netz', verdeckt: v, durchlaeufe: d, lernrate: lr, startwert: Math.trunc(+p.startwert) || 0, quelle: p.quelle };
    },
    async baum(p) {
      const t = +p.maxTiefe, m = +p.minBlatt;
      if (!(Number.isInteger(t) && t >= 1 && t <= 30)) throw new Error('maximale Tiefe: ganze Zahl von 1 bis 30');
      if (!(Number.isInteger(m) && m >= 1)) throw new Error('mindestens Beispiele je Blatt: ganze Zahl ab 1');
      return { art: 'baum', maxTiefe: t, minBlatt: m };
    },
    async knn(p) {
      const k = +p.k; if (!(Number.isInteger(k) && k >= 1)) throw new Error('k: ganze Zahl ab 1');
      return { art: 'knn', k, abstand: p.abstand };
    },
    async trainieren(p, [m, cfg], ctx, id) {
      const nk = m.klassen.length, y = m.training.labels.map(l => K.klassenNummer(l, m.klassen));
      const basis = { art: cfg.art, merkmale: m, cfg };
      if (cfg.art === 'baum') {
        const schwellen = m.art === 'bild' && m.bild && m.bild.normierung !== 'binaer';
        const baum = schwellen ? K.baueBaumSchwellen(m.training.x, y, nk, cfg.maxTiefe, cfg.minBlatt) : K.baueBaum(m.training.x, y, nk, cfg.maxTiefe, cfg.minBlatt);
        return Object.assign(basis, { baum, ausgabe: x => { const b = K.baumBlatt(baum, x); return b.verteilung.map(c => c / b.n); }, klasse: x => K.baumBlatt(baum, x).klasse, beschreibung: `${K.baumKnoten(baum)} Knoten, Tiefe ${K.baumTiefe(baum)}` });
      }
      if (cfg.art === 'knn') {
        return Object.assign(basis, { ausgabe: x => K.knn(m.training.x, y, nk, x, cfg.k, cfg.abstand).ausgabe, klasse: x => K.knn(m.training.x, y, nk, x, cfg.k, cfg.abstand).klasse,
          klasseOhne: (x, i) => K.knn(m.training.x, y, nk, x, cfg.k, cfg.abstand, i).klasse, nachbarn: x => K.knn(m.training.x, y, nk, x, cfg.k, cfg.abstand).nachbarn, beschreibung: `speichert ${m.training.x.length} ${m.art === 'bild' ? 'Trainingsbilder' : 'Trainingssätze'}, k = ${cfg.k}` });
      }
      const nEin = m.woerterbuch.gibGroesse();
      const parameter = cfg.verdeckt * nEin + cfg.verdeckt + nk * cfg.verdeckt + nk;
      if (cfg.quelle === 'projekt') {
        const P = ctx.projekt;
        if (nk !== 3 || m.klassen.join() !== K.KLASSEN.join()) throw new Error('Die Projektklassen kennen nur die Klassen positiv, neutral, negativ');
        const obj = P.neu('Netz', [nEin, cfg.verdeckt, nk, cfg.startwert]);
        const ziele = m.training.labels.map(l => P.statisch('Klassifikator', 'zielVektor', [l]).map(Number));
        const kurve = []; let mittel = 0, t0 = Date.now();
        for (let d = 0; d < cfg.durchlaeufe; d++) {
          let summe = 0;
          for (let i = 0; i < m.training.x.length; i++) summe = summe + Number(P.rufe(obj, 'Netz', 'trainiereSchritt', [P.arr('double', m.training.x[i]), P.arr('double', ziele[i]), cfg.lernrate]));
          mittel = summe / m.training.x.length; kurve.push(mittel);
          if (ctx.abbruch && ctx.abbruch()) throw new Error('abgebrochen');
          if (Date.now() - t0 > 40) { if (ctx.onFortschritt) ctx.onFortschritt(id, (d + 1) / cfg.durchlaeufe); await pause(); t0 = Date.now(); }
        }
        return Object.assign(basis, { kurve, mittel, parameter, projekt: true, ausgabe: x => P.rufe(obj, 'Netz', 'vorwaerts', [P.arr('double', x)]).map(Number) });
      }
      const ziele = m.training.labels.map(l => K.zielVektor(l, m.klassen));
      let netz, kurve = [], mittel = 0;
      if (ctx.trainiereNetz) {
        const r = await ctx.trainiereNetz({ x: m.training.x, ziele, nEin, verdeckt: cfg.verdeckt, nAus: nk, startwert: cfg.startwert, durchlaeufe: cfg.durchlaeufe, lernrate: cfg.lernrate }, f => ctx.onFortschritt && ctx.onFortschritt(id, f));
        netz = K.Netz.ausGewichten(r.gewichte); kurve = r.kurve; mittel = r.mittel;
      } else {
        netz = new K.Netz(nEin, cfg.verdeckt, nk, cfg.startwert); let t0 = Date.now();
        for (let d = 0; d < cfg.durchlaeufe; d++) {
          let summe = 0;
          for (let i = 0; i < m.training.x.length; i++) summe = summe + netz.trainiereSchritt(m.training.x[i], ziele[i], cfg.lernrate);
          mittel = summe / m.training.x.length; kurve.push(mittel);
          if (ctx.abbruch && ctx.abbruch()) throw new Error('abgebrochen');
          if (Date.now() - t0 > 40) { if (ctx.onFortschritt) ctx.onFortschritt(id, (d + 1) / cfg.durchlaeufe); await pause(); t0 = Date.now(); }
        }
      }
      return Object.assign(basis, { netz, kurve, mittel, parameter, ausgabe: x => netz.vorwaerts(x) });
    },
    async testen(p, [t], ctx) {
      const m = t.merkmale, k = m.klassen;
      const projekt = p.quelle === 'projekt';
      if (projekt && t.art !== 'netz') throw new Error('Klassifikator.gibKlasse passt nur zum Netz');
      const klasse = (x, a) => projekt ? Number(ctx.projekt.statisch('Klassifikator', 'gibKlasse', [ctx.projekt.arr('double', a)])) : t.klasse ? t.klasse(x) : K.gibKlasse(a);
      const vorher = s => s.x.map(x => { const a = t.ausgabe(x); return { ausgabe: a, klasse: klasse(x, a) }; });
      const te = vorher(m.test);
      const res = m.art === 'bild'
        ? { klassen: k, art: t.art, bildKette: true, bild: m.bild, arbeitsgroesse: m.test.bilder.length ? m.test.bilder[0].w : (m.training.bilder[0] || {}).w, probiere: b => { const x = K.pixelVektor(b, m.bild.n, m.bild.farbe, m.bild.normierung), a = t.ausgabe(x); return { ausgabe: a, klasse: klasse(x, a) }; }, test: m.test.namen.map((nm, i) => ({ text: nm, name: nm, bildIndex: i, erwartet: K.klassenNummer(m.test.labels[i], k), vorhergesagt: te[i].klasse, ausgabe: te[i].ausgabe })), testBilder: m.test.bilder, woerterbuch: m.woerterbuch }
        : { klassen: k, art: t.art, test: m.test.texte.map((txt, i) => ({ text: txt, tokens: m.test.tokens ? m.test.tokens[i] : K.tokenisiere(txt), erwartet: K.klassenNummer(m.test.labels[i], k), vorhergesagt: te[i].klasse, ausgabe: te[i].ausgabe })), woerterbuch: m.woerterbuch };
      if (p.training) {
        // k-nächste Nachbarn: jedes Trainingsbeispiel ohne sich selbst klassifizieren (leave-one-out), sonst wäre es immer sein eigener nächster Nachbar
        const ohneSelbst = !projekt && t.klasseOhne && m.training.x.length > 1;
        const tr = ohneSelbst ? m.training.x.map((x, i) => ({ klasse: t.klasseOhne(x, i) })) : vorher(m.training);
        res.trainingRichtig = tr.filter((x, i) => x.klasse === K.klassenNummer(m.training.labels[i], k)).length; res.trainingGesamt = tr.length;
        if (ohneSelbst) res.trainingOhneSelbst = true;
      }
      return res;
    },
    async bewerten(p, [v], ctx) {
      const B = new K.Bewertung(v.klassen.length);
      for (const r of v.test) B.erfasse(r.erwartet, r.vorhergesagt);
      if (p.quelle === 'projekt') {
        if (v.klassen.length !== 3) throw new Error('Die Klasse Bewertung arbeitet mit genau 3 Klassen');
        const P = ctx.projekt, b = P.neu('Bewertung', []);
        for (const r of v.test) if (r.erwartet >= 0) P.rufe(b, 'Bewertung', 'erfasse', [r.erwartet, r.vorhergesagt]);
        const E = new K.Bewertung(3);
        for (let e = 0; e < 3; e++) for (let w = 0; w < 3; w++) E.m[e][w] = Number(P.rufe(b, 'Bewertung', 'gibAnzahl', [e, w]));
        E.genauigkeit = () => Number(P.rufe(b, 'Bewertung', 'genauigkeit', []));
        E.praezision = i => Number(P.rufe(b, 'Bewertung', 'praezision', [i]));
        E.spezifitaet = i => Number(P.rufe(b, 'Bewertung', 'spezifitaet', [i]));
        return { klassen: v.klassen, bewertung: E, vorhersagen: v, projekt: true };
      }
      return { klassen: v.klassen, bewertung: B, vorhersagen: v };
    },
  };
  /** Indizes für Training und Test – gemeinsam für „Aufteilen“ (Text) und „Aufteilen“ (Bilder) */
  function teilIndizes(p, d, ohneTeil) {
    let tr, te;
    if (p.modus === 'spalte') {
      if (!d.teil) throw new Error(ohneTeil);
      tr = []; te = []; d.teil.forEach((t, i) => (t === 'test' ? te : t === 'training' ? tr : []).push(i));
    } else {
      const r = K.teileAuf(d.labels, +p.anteil, !!p.geschichtet, +p.startwert); tr = r.training; te = r.test;
    }
    if (!tr.length) throw new Error('Keine Trainingsdaten');
    if (!te.length) throw new Error('Keine Testdaten');
    return { tr, te };
  }
  /** Label aus dem Dateinamen: Teil vor dem ersten Trenner (ohne Endung); ohne Trenner: Ziffern (und Trennzeichen) am Ende abschneiden */
  function labelAusName(datei, trenner) {
    const ohneEndung = datei.replace(/\.[^.]+$/, ''), t = String(trenner === undefined ? '_' : trenner);
    if (t && ohneEndung.includes(t)) return ohneEndung.slice(0, ohneEndung.indexOf(t)).trim();
    return ohneEndung.replace(/[\d\s_\-.]+$/, '').trim();
  }
  /** Zuordnungstabelle Bild;Label;Teil → Map Bild → {label, teil} */
  function csvZuordnung(text) {
    const rows = K.parseCSV(text); const out = new Map();
    if (!rows.length) return out;
    const kopf = rows[0].map(x => x.trim().toLowerCase());
    const iB = kopf.indexOf('bild') >= 0 ? kopf.indexOf('bild') : 0, iL = kopf.indexOf('label') >= 0 ? kopf.indexOf('label') : 1, iT = kopf.indexOf('teil');
    for (const r of rows.slice(1)) { const b = (r[iB] || '').trim().replace(/\\/g, '/'); if (b) out.set(b, { label: (r[iL] || '').trim(), teil: iT >= 0 ? (r[iT] || '').trim().toLowerCase() : '' }); }
    return out;
  }
  function schritt(g, info, f) {
    const t = s => Object.assign({}, s, { tokens: s.tokens.map(f) });
    return { training: t(g.training), test: t(g.test), klassen: g.klassen, schritte: g.schritte.concat([info]) };
  }

  // ------------------------------------------------------------ Kette für den Java-Export bestimmen
  /** Folgt den Verbindungen von der Datenquelle bis Testen/Bewerten. → { probleme, kette } */
  function exportPruefen(pl, meta, art) {
    const probleme = [], kette = { vorverarbeitung: [] };
    if (pl.nodes.some(n => istBildBaustein(n.typ))) return { probleme: [BILD_NICHT_JAVA], kette };
    const nach = id => pl.edges.filter(e => e.von === id);
    const knoten = id => pl.nodes.find(n => n.id === id);
    const quellen = pl.nodes.filter(n => n.typ === 'daten-klasse' || n.typ === 'daten-csv');
    if (quellen.length !== 1) probleme.push(`Genau eine Datenquelle nötig (vorhanden: ${quellen.length})`);
    else {
      let cur = quellen[0]; kette.daten = cur;
      const weiter = (erwartet) => { const es = nach(cur.id); const e = es.find(x => erwartet.includes(knoten(x.nach).typ)); return e ? knoten(e.nach) : null; };
      let n = weiter(['annotieren', 'aufteilen']);
      if (n && n.typ === 'annotieren') { kette.annotieren = n; cur = n; n = weiter(['aufteilen']); }
      if (!n) probleme.push('Nach der Datenquelle muss „Aufteilen“ folgen');
      else {
        kette.aufteilen = cur = n; n = weiter(['tokenisieren']);
        if (!n) probleme.push('Nach „Aufteilen“ muss „Tokenisieren“ folgen');
        else {
          kette.tokenisieren = cur = n;
          for (;;) { n = weiter(['stoppwoerter', 'stemming', 'bigramme', 'bow']); if (!n || n.typ === 'bow') break; kette.vorverarbeitung.push(n); cur = n; }
          if (!n) probleme.push('Nach dem Tokenisieren muss (ggf. nach Stoppwörtern/Stemming) „Bag of Words“ folgen');
          else {
            kette.bow = n;
            const tr = nach(n.id).map(e => knoten(e.nach)).find(x => x.typ === 'trainieren');
            if (!tr) probleme.push('„Bag of Words“ muss mit „Trainieren“ verbunden sein');
            else {
              kette.trainieren = tr;
              const me = pl.edges.find(e => e.nach === tr.id && e.port === 1); kette.modell = me && knoten(me.von);
              if (!kette.modell) probleme.push('„Trainieren“ braucht ein Modell');
              else if (kette.modell.typ !== 'netz') probleme.push(`Exportiert werden kann nur das Neuronale Netz – die Projektklasse Klassifikator kennt kein Modell „${BAUSTEINE[kette.modell.typ].titel}“`);
              kette.testen = nach(tr.id).map(e => knoten(e.nach)).find(x => x.typ === 'testen') || null;
              if (art !== 'modell' && !kette.testen) probleme.push('„Trainieren“ muss mit „Testen“ verbunden sein');
              kette.bewerten = kette.testen ? (nach(kette.testen.id).map(e => knoten(e.nach)).find(x => x.typ === 'bewerten') || null) : null;
            }
          }
        }
      }
    }
    if (kette.bow && kette.bow.p.modus !== 'binaer') probleme.push('Bag of Words „Häufigkeit“ lässt sich nicht exportieren: die Klasse Woerterbuch des Projekts arbeitet binär (R3)');
    if (kette.vorverarbeitung.some(n => n.typ === 'bigramme')) probleme.push('Bigramme lassen sich nicht exportieren: Woerterbuch.tokenisiere (R1) trennt „nicht_lecker“ am Unterstrich');
    const m = meta || {};
    const hat = (k, name, n) => m[k] && (m[k].methods || []).some(x => x.name === name && (n === undefined || x.params.length === n));
    if (art === 'modell') {
      for (const [k, nm, n] of [['Woerterbuch', 'fuegeHinzu', 1], ['Woerterbuch', 'gibMerkmale', 1], ['Netz', 'neuron', 3], ['Klassifikator', 'gibKlasse', 1]]) if (!hat(k, nm, n)) probleme.push(`${k}.${nm} fehlt`);
      if (kette.vorverarbeitung.length && !hat('Woerterbuch', 'tokenisiere', 1)) probleme.push('Woerterbuch.tokenisiere fehlt');
    } else {
      if (!m.Klassifikator) probleme.push('Projektklasse Klassifikator fehlt');
      else for (const [nm, n] of [['trainiere', 4], ['klassifiziere', 1], ['klassenNummer', 1], ['gibWoerterbuch', 0]]) if (!hat('Klassifikator', nm, n)) probleme.push(`Klassifikator.${nm} fehlt`);
      if (kette.vorverarbeitung.length && !hat('Woerterbuch', 'tokenisiere', 1)) probleme.push('Woerterbuch.tokenisiere fehlt');
      if (kette.bewerten) { if (!m.Bewertung) probleme.push('Projektklasse Bewertung fehlt'); else for (const nm of ['erfasse', 'genauigkeit', 'praezision', 'spezifitaet']) if (!hat('Bewertung', nm)) probleme.push(`Bewertung.${nm} fehlt`); }
      if (kette.daten && kette.daten.typ === 'daten-klasse') { const p = kette.daten.p; if (!m[p.klasse]) probleme.push(`Projektklasse ${p.klasse} fehlt`); else for (const k of ['trT', 'trL', 'teT', 'teL']) if (!hat(p.klasse, p[k], 0)) probleme.push(`${p.klasse}.${p[k]}() fehlt`); }
    }
    return { probleme: [...new Set(probleme)], kette };
  }

  const jstr = s => '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\r/g, '').replace(/\t/g, '\\t') + '"';
  const jnum = x => { const s = String(+x); return /[.eE]/.test(s) ? s : s + '.0'; };
  const jarr = (name, werte, doku) => [`    /** ${doku} */`, `    private static final String[] ${name} = {`, werte.map(t => '        ' + jstr(t)).join(',\n'), '    };'].join('\n');
  const javadoc = (zeilen, params, ret) => ['    /**', ...zeilen.map(z => '     * ' + z), ...(params || []).map(p => '     * @param ' + p), ...(ret ? ['     * @return ' + ret] : []), '     */'];

  /** Methoden für die Vorverarbeitung (Stoppwörter, Stemming) – nutzen Woerterbuch.tokenisiere des Projekts */
  function vorverarbeitungJava(vv) {
    if (!vv.length) return { felder: [], methoden: [] };
    const felder = [], methoden = [];
    const stopp = vv.find(n => n.typ === 'stoppwoerter');
    if (stopp) felder.push('    /** Stoppwörter aus dem Baustein „Stoppwörter“ */', '    private static final String STOPPWOERTER = ' + jstr(' ' + String(stopp.p.liste).toLowerCase().split(/[\s,;]+/).filter(Boolean).join(' ') + ' ') + ';');
    const zeilen = ['    {', '        String[] woerter = Woerterbuch.tokenisiere(pText);', '        String ergebnis = "";', '        for (int i = 0; i < woerter.length; i++)', '        {', '            String w = woerter[i];', '            boolean behalten = true;'];
    for (const n of vv) {
      if (n.typ === 'stoppwoerter') zeilen.push('            if (behalten && STOPPWOERTER.indexOf(" " + w + " ") >= 0)', '            {', '                behalten = false;', '            }');
      if (n.typ === 'stemming') zeilen.push('            if (behalten)', '            {', '                w = stamm(w);', '            }');
    }
    zeilen.push('            if (behalten)', '            {', '                ergebnis = ergebnis + w + " ";', '            }', '        }', '        return ergebnis.trim();', '    }');
    methoden.push('', ...javadoc(['Bereitet einen Text auf wie die Bausteine der Werkstatt: Wörter (R1), dann ' + vv.map(n => BAUSTEINE[n.typ].titel).join(', ') + '.', 'Das Ergebnis sind die Wörter, durch Leerzeichen getrennt.'], ['pText der Originaltext'], 'der aufbereitete Text'),
      '    public static String vorverarbeite(String pText)', ...zeilen);
    methoden.push('', ...javadoc(['Wendet vorverarbeite auf alle Texte an.'], ['pTexte die Texte'], 'die aufbereiteten Texte'),
      '    public static String[] vorverarbeiteAlle(String[] pTexte)', '    {', '        String[] ergebnis = new String[pTexte.length];', '        for (int i = 0; i < pTexte.length; i++)', '        {', '            ergebnis[i] = vorverarbeite(pTexte[i]);', '        }', '        return ergebnis;', '    }');
    if (vv.some(n => n.typ === 'stemming')) {
      felder.push('    /** Endungen für das Stemming, in dieser Reihenfolge geprüft */', '    private static final String[] ENDUNGEN = {' + K.ENDUNGEN.map(jstr).join(', ') + '};');
      methoden.push('', ...javadoc(['Einfacher Stemmer: schneidet die erste passende Endung ab, wenn mindestens 3 Buchstaben übrig bleiben.', 'Wörter mit höchstens 4 Buchstaben bleiben unverändert.'], ['pWort ein Wort in Kleinbuchstaben'], 'der Wortstamm'),
        '    public static String stamm(String pWort)', '    {', '        if (pWort.length() <= 4)', '        {', '            return pWort;', '        }', '        for (int i = 0; i < ENDUNGEN.length; i++)', '        {',
        '            String e = ENDUNGEN[i];', '            if (pWort.endsWith(e) && pWort.length() - e.length() >= 3)', '            {', '                return pWort.substring(0, pWort.length() - e.length());', '            }', '        }', '        return pWort;', '    }');
    }
    return { felder, methoden };
  }

  // Einbettung der Pipeline in den erzeugten Code (Phase 4: Rückweg)
  const MARKE = '// ===== KI-Werkstatt: Pipeline dieser Klasse (nicht ändern – sonst trennen sich Code und Pipeline) =====';
  function einbetten(code, pl) {
    const sauber = code.replace(/\r\n/g, '\n');
    const json = JSON.stringify({ version: 1, nodes: pl.nodes, edges: pl.edges });
    const b = K.b64encode(json), zeilen = [];
    for (let i = 0; i < b.length; i += 100) zeilen.push('// KIW ' + b.slice(i, i + 100));
    return sauber + MARKE + '\n// KIW1 ' + K.fnv1a(sauber) + '\n' + zeilen.join('\n') + '\n';
  }
  /** → null (keine Pipeline im Code) oder { pl, unveraendert } */
  function ausJavaLesen(src) {
    const s = String(src || '').replace(/\r\n/g, '\n'); const i = s.indexOf(MARKE); if (i < 0) return null;
    const code = s.slice(0, i), rest = s.slice(i + MARKE.length).split('\n').map(z => z.trim()).filter(Boolean);
    const kopf = /^\/\/ KIW1 ([0-9a-f]{8})$/.exec(rest[0] || ''); if (!kopf) return null;
    let pl; try { pl = normalisiere(JSON.parse(K.b64decode(rest.slice(1).filter(z => z.startsWith('// KIW ')).map(z => z.slice(7)).join('')))); } catch (e) { return null; }
    return { pl, unveraendert: K.fnv1a(code) === kopf[1] };
  }

  /** Erzeugt Pipeline.java (Klassenname wählbar). Nutzt die Projektklassen – füllt keine Lücken des Blatts. */
  function erzeugeJava(pl, meta, klassenname, daten) {
    const { probleme, kette } = exportPruefen(pl, meta);
    if (probleme.length) throw new Error(probleme.join('\n'));
    const N = klassenname || 'Pipeline';
    const a = kette.aufteilen.p, nz = kette.modell.p, mitTraining = !!(kette.testen && kette.testen.p.training);
    const zufall = a.modus === 'zufall', quelleKlasse = kette.daten.typ === 'daten-klasse';
    const vv = vorverarbeitungJava(kette.vorverarbeitung);
    const L = []; const push = (...x) => L.push(...x);
    push('import java.util.ArrayList;');
    if (zufall) push('import java.util.Random;');
    push('', '/**',
      ` * ${N}: die Pipeline der KI-Werkstatt als Java-Programm.`,
      ' * Ruft dieselben Schritte in derselben Reihenfolge und mit denselben Einstellungen auf –',
      ' * mit den Klassen dieses Projekts (Klassifikator, Woerterbuch, Netz, Bewertung).',
      ' * Erzeugt von der KI-Werkstatt (W9K Classes). Die Pipeline steht am Ende der Datei; „Aus Java übernehmen“',
      ' * in der Werkstatt holt sie zurück, solange der Code oberhalb unverändert ist.',
      ' */',
      `public class ${N}`, '{',
      `    public static final int VERDECKT = ${Math.trunc(+nz.verdeckt)};`,
      `    public static final int DURCHLAEUFE = ${Math.trunc(+nz.durchlaeufe)};`,
      `    public static final double LERNRATE = ${jnum(nz.lernrate)};`,
      `    public static final long STARTWERT = ${Math.trunc(+nz.startwert)};`);
    if (zufall) push(`    public static final double ANTEIL_TEST = ${jnum(a.anteil)};`, `    public static final boolean GESCHICHTET = ${a.geschichtet ? 'true' : 'false'};`, `    public static final long STARTWERT_AUFTEILUNG = ${Math.trunc(+a.startwert)};`);
    if (vv.felder.length) push(...vv.felder);
    if (!quelleKlasse) {
      const d = daten || { texte: [], labels: [], teil: null };
      push('', jarr('TEXTE', d.texte, 'Daten aus dem Baustein „CSV einfügen“'), jarr('LABELS', d.labels, 'Labels der Sätze'), jarr('TEILE', d.teil || d.texte.map(() => ''), 'Teil je Satz (training/test)'));
    }
    if (kette.annotieren) {
      const z = (kette.annotieren.p.zeilen || []).filter(r => r.text.trim() !== '');
      push('', jarr('EIGENE_TEXTE', z.map(r => r.text.trim()), 'Eigene Sätze aus dem Baustein „Annotieren“'), jarr('EIGENE_LABELS', z.map(r => r.label), 'Labels der eigenen Sätze (von Hand annotiert)'), jarr('EIGENE_TEILE', z.map(r => r.teil), 'Teil der eigenen Sätze'));
    }
    push('', ...javadoc(['Führt die Pipeline aus: Daten laden und aufteilen, trainieren, testen, bewerten.'], ['args wird nicht benutzt']),
      '    public static void main(String[] args)', '    {');
    if (quelleKlasse) {
      const p = kette.daten.p;
      push(`        String[] texte = verbinde(${p.klasse}.${p.trT}(), ${p.klasse}.${p.teT}());`, `        String[] labels = verbinde(${p.klasse}.${p.trL}(), ${p.klasse}.${p.teL}());`,
        `        String[] teile = verbinde(fuelle(${p.klasse}.${p.trT}().length, "training"), fuelle(${p.klasse}.${p.teT}().length, "test"));`);
    } else push('        String[] texte = TEXTE;', '        String[] labels = LABELS;', '        String[] teile = TEILE;');
    if (kette.annotieren) push('        texte = verbinde(texte, EIGENE_TEXTE);', '        labels = verbinde(labels, EIGENE_LABELS);', '        teile = verbinde(teile, EIGENE_TEILE);');
    if (zufall) push('        teile = zufaelligeTeile(labels, ANTEIL_TEST, GESCHICHTET, STARTWERT_AUFTEILUNG);');
    push('        String[] trainingTexte = auswahl(texte, teile, "training");', '        String[] trainingLabels = auswahl(labels, teile, "training");', '        String[] testTexte = auswahl(texte, teile, "test");', '        String[] testLabels = auswahl(labels, teile, "test");');
    push('        System.out.println("Daten: " + trainingTexte.length + " Trainings- und " + testTexte.length + " Testsätze");');
    if (kette.vorverarbeitung.length) push('        // Aufbereitung wie in der Werkstatt; der Klassifikator zerlegt die aufbereiteten Texte danach wieder in Wörter (R1)', '        trainingTexte = vorverarbeiteAlle(trainingTexte);', '        testTexte = vorverarbeiteAlle(testTexte);');
    push('',
      '        Klassifikator bot = new Klassifikator(VERDECKT, STARTWERT);',
      '        double fehler = bot.trainiere(trainingTexte, trainingLabels, DURCHLAEUFE, LERNRATE);',
      '        System.out.println("Wörterbuch: " + bot.gibWoerterbuch().gibGroesse() + " Wörter");',
      '        System.out.println("Fehler im letzten Durchlauf: " + String.format("%.6f", fehler));');
    if (mitTraining) push('        System.out.println("Trainingsdaten richtig: " + zaehleRichtige(bot, trainingTexte, trainingLabels) + " von " + trainingTexte.length);');
    push('        System.out.println("Testdaten richtig: " + zaehleRichtige(bot, testTexte, testLabels) + " von " + testTexte.length);');
    if (kette.bewerten) {
      push('', '        Bewertung bewertung = new Bewertung();', '        for (int i = 0; i < testTexte.length; i++)', '        {',
        '            bewertung.erfasse(Klassifikator.klassenNummer(testLabels[i]), Klassifikator.klassenNummer(bot.klassifiziere(testTexte[i])));', '        }',
        '        System.out.println("Genauigkeit: " + String.format("%.1f %%", bewertung.genauigkeit() * 100));',
        '        for (int k = 0; k < Klassifikator.KLASSEN.length; k++)', '        {',
        '            System.out.println(Klassifikator.KLASSEN[k] + ": Präzision " + String.format("%.1f %%", bewertung.praezision(k) * 100)',
        '                + ", Spezifität " + String.format("%.1f %%", bewertung.spezifitaet(k) * 100));', '        }');
    }
    push('    }', '',
      ...javadoc(['Zählt, wie viele Sätze der Klassifikator richtig einordnet.'], ['pBot der trainierte Klassifikator', 'pTexte die Sätze', 'pLabels die erwarteten Klassen'], 'Anzahl der richtig eingeordneten Sätze'),
      '    private static int zaehleRichtige(Klassifikator pBot, String[] pTexte, String[] pLabels)', '    {', '        int richtig = 0;', '        for (int i = 0; i < pTexte.length; i++)', '        {',
      '            if (pBot.klassifiziere(pTexte[i]).equals(pLabels[i]))', '            {', '                richtig++;', '            }', '        }', '        return richtig;', '    }');
    if (vv.methoden.length) push(...vv.methoden);
    if (zufall) push('',
      ...javadoc(['Wählt zufällig (aber wiederholbar) die Testsätze aus – wie der Baustein „Aufteilen“:', 'je Klasse werden die Positionen gemischt, die ersten (Anteil · Anzahl) werden Testsätze.'], ['pLabels die Labels aller Sätze', 'pAnteil Anteil der Testsätze', 'pGeschichtet true: je Klasse getrennt mischen', 'pStartwert Startwert für den Zufallsgenerator'], '"training" oder "test" je Satz'),
      '    private static String[] zufaelligeTeile(String[] pLabels, double pAnteil, boolean pGeschichtet, long pStartwert)', '    {',
      '        Random zufall = new Random(pStartwert);', '        String[] teile = fuelle(pLabels.length, "training");', '        ArrayList<String> gruppen = new ArrayList<String>();',
      '        for (int i = 0; i < pLabels.length; i++)', '        {', '            if (!gruppen.contains(pLabels[i]))', '            {', '                gruppen.add(pLabels[i]);', '            }', '        }',
      '        int anzahlGruppen = gruppen.size();', '        if (!pGeschichtet)', '        {', '            anzahlGruppen = 1;', '        }',
      '        for (int g = 0; g < anzahlGruppen; g++)', '        {', '            ArrayList<Integer> positionen = new ArrayList<Integer>();',
      '            for (int i = 0; i < pLabels.length; i++)', '            {', '                if (!pGeschichtet || pLabels[i].equals(gruppen.get(g)))', '                {', '                    positionen.add(i);', '                }', '            }',
      '            for (int i = positionen.size() - 1; i > 0; i--)', '            {', '                int j = zufall.nextInt(i + 1);', '                int t = positionen.get(i);', '                positionen.set(i, positionen.get(j));', '                positionen.set(j, t);', '            }',
      '            int anzahlTest = (int) Math.floor(positionen.size() * pAnteil + 0.5);', '            for (int i = 0; i < anzahlTest; i++)', '            {', '                teile[positionen.get(i)] = "test";', '            }', '        }',
      '        return teile;', '    }');
    push('',
      ...javadoc(['Liefert die Werte, deren Teil pTeil ist (Reihenfolge bleibt erhalten).'], ['pWerte alle Werte', 'pTeile Teil je Wert (training oder test)', 'pTeil gesuchter Teil'], 'die ausgewählten Werte'),
      '    private static String[] auswahl(String[] pWerte, String[] pTeile, String pTeil)', '    {', '        ArrayList<String> liste = new ArrayList<String>();',
      '        for (int i = 0; i < pWerte.length; i++)', '        {', '            if (pTeile[i].equals(pTeil))', '            {', '                liste.add(pWerte[i]);', '            }', '        }',
      '        String[] ergebnis = new String[liste.size()];', '        for (int i = 0; i < liste.size(); i++)', '        {', '            ergebnis[i] = liste.get(i);', '        }', '        return ergebnis;', '    }', '',
      ...javadoc(['Hängt zwei Arrays aneinander.'], ['pA erstes Array', 'pB zweites Array'], 'pA gefolgt von pB'),
      '    private static String[] verbinde(String[] pA, String[] pB)', '    {', '        String[] ergebnis = new String[pA.length + pB.length];',
      '        for (int i = 0; i < pA.length; i++)', '        {', '            ergebnis[i] = pA[i];', '        }', '        for (int i = 0; i < pB.length; i++)', '        {', '            ergebnis[pA.length + i] = pB[i];', '        }', '        return ergebnis;', '    }', '',
      ...javadoc(['Erzeugt ein Array, in dem überall derselbe Text steht.'], ['pAnzahl Länge des Arrays', 'pWert der Text'], 'das gefüllte Array'),
      '    private static String[] fuelle(int pAnzahl, String pWert)', '    {', '        String[] ergebnis = new String[pAnzahl];', '        for (int i = 0; i < pAnzahl; i++)', '        {', '            ergebnis[i] = pWert;', '        }', '        return ergebnis;', '    }');
    push('}', '');
    return einbetten(L.join('\n'), pl);
  }

  /**
   * Modus B: trainiertes Netz „einfrieren“ (TrainiertesModell.java). Wörterbuch und Gewichte stehen im Code;
   * gerechnet wird mit den Projektmethoden Woerterbuch.fuegeHinzu/gibMerkmale, Netz.neuron und Klassifikator.gibKlasse.
   * trainiert = Ergebnis des Bausteins „Trainieren“ (Netz). beispiele = Sätze für main.
   */
  function erzeugeModellJava(pl, meta, trainiert, klassenname, beispiele) {
    const { probleme, kette } = exportPruefen(pl, meta, 'modell');
    if (!trainiert || trainiert.art !== 'netz' || !trainiert.netz) probleme.push('Erst ausführen: „Trainieren“ muss ein mit der Werkstatt trainiertes Neuronales Netz liefern');
    if (trainiert && trainiert.merkmale && trainiert.merkmale.klassen.join() !== K.KLASSEN.join()) probleme.push('Nur für die Klassen positiv, neutral, negativ (Klassifikator.KLASSEN)');
    if (probleme.length) throw new Error([...new Set(probleme)].join('\n'));
    const N = klassenname || 'TrainiertesModell';
    const netz = trainiert.netz, woerter = trainiert.merkmale.woerterbuch.woerter;
    const zahlen = netz.w1.length * (woerter.length + 1) + netz.w2.length * (netz.w1.length + 1);
    const vv = vorverarbeitungJava(kette.vorverarbeitung);
    const kompakt = zahlen > 3000;
    const L = []; const push = (...x) => L.push(...x);
    push('/**', ` * ${N}: ein in der KI-Werkstatt trainiertes Netz (${woerter.length} → ${netz.w1.length} → ${netz.w2.length}, ${zahlen} Zahlen).`,
      ' * Wörterbuch und Gewichte stehen hier im Code – es wird nicht mehr trainiert.',
      ' * Gerechnet wird mit den Klassen des Projekts: Woerterbuch (Merkmale), Netz.neuron, Klassifikator.gibKlasse.',
      ` * Einstellungen: ${netz.w1.length} verdeckte Neuronen, Lernrate ${trainiert.cfg.lernrate}, ${trainiert.cfg.durchlaeufe} Durchläufe, Startwert ${trainiert.cfg.startwert}.`,
      ' */', `public class ${N}`, '{');
    push(jarr('WOERTER', woerter, 'Das Wörterbuch der Trainingsdaten, in der Reihenfolge von R2'));
    const fmt = x => { const s = String(x); return /[.eEn]/.test(s) ? s : s + '.0'; };
    if (!kompakt) {
      const mat = (name, m, doku) => push(`    /** ${doku} */`, `    private static final double[][] ${name} = {`, m.map(r => '        {' + r.map(fmt).join(', ') + '}').join(',\n'), '    };');
      const vec = (name, v, doku) => push(`    /** ${doku} */`, `    private static final double[] ${name} = {${v.map(fmt).join(', ')}};`);
      mat('W1', netz.w1, 'Gewichte Eingabe → verdeckte Schicht (Zeile = verdecktes Neuron)'); vec('B1', netz.b1, 'Bias der verdeckten Neuronen');
      mat('W2', netz.w2, 'Gewichte verdeckte Schicht → Ausgabe (Zeile = Ausgabeneuron)'); vec('B2', netz.b2, 'Bias der Ausgabeneuronen');
    } else {
      const teile = (name, werte, doku) => { const ch = []; for (let i = 0; i < werte.length; i += 1500) ch.push(werte.slice(i, i + 1500).map(String).join(' ')); push(`    /** ${doku} (als Text, weil Java-Methoden höchstens 64 KB groß sein dürfen) */`, `    private static final String[] ${name} = {`, ch.map(c => '        "' + c + '"').join(',\n'), '    };'); };
      teile('W1_TEXT', netz.w1.flat(), 'Gewichte Eingabe → verdeckte Schicht, zeilenweise'); teile('B1_TEXT', netz.b1, 'Bias der verdeckten Neuronen');
      teile('W2_TEXT', netz.w2.flat(), 'Gewichte verdeckte Schicht → Ausgabe, zeilenweise'); teile('B2_TEXT', netz.b2, 'Bias der Ausgabeneuronen');
      push('    private static double[][] W1;', '    private static double[] B1;', '    private static double[][] W2;', '    private static double[] B2;');
    }
    if (vv.felder.length) push(...vv.felder);
    push('    private static Woerterbuch woerterbuch;', '',
      ...javadoc(['Baut beim ersten Aufruf das Wörterbuch aus WOERTER auf (mit Woerterbuch.fuegeHinzu).']),
      '    private static void vorbereiten()', '    {', '        if (woerterbuch != null)', '        {', '            return;', '        }',
      '        woerterbuch = new Woerterbuch();', '        for (int i = 0; i < WOERTER.length; i++)', '        {', '            woerterbuch.fuegeHinzu(WOERTER[i]);', '        }');
    if (kompakt) push(`        W1 = matrix(zahlen(W1_TEXT), ${netz.w1.length}, ${woerter.length});`, '        B1 = zahlen(B1_TEXT);', `        W2 = matrix(zahlen(W2_TEXT), ${netz.w2.length}, ${netz.w1.length});`, '        B2 = zahlen(B2_TEXT);');
    push('    }', '',
      ...javadoc(['Berechnet die Ausgabe des Netzes für einen Text (Vorwärtspropagation mit Netz.neuron).'], ['pText ein Satz'], 'die Aktivierungen der Ausgabeneuronen (positiv, neutral, negativ)'),
      '    public static double[] gibAusgabe(String pText)', '    {', '        vorbereiten();',
      kette.vorverarbeitung.length ? '        double[] eingabe = woerterbuch.gibMerkmale(vorverarbeite(pText));' : '        double[] eingabe = woerterbuch.gibMerkmale(pText);',
      '        double[] verdeckt = new double[W1.length];', '        for (int j = 0; j < W1.length; j++)', '        {', '            verdeckt[j] = Netz.neuron(eingabe, W1[j], B1[j]);', '        }',
      '        double[] ausgabe = new double[W2.length];', '        for (int k = 0; k < W2.length; k++)', '        {', '            ausgabe[k] = Netz.neuron(verdeckt, W2[k], B2[k]);', '        }', '        return ausgabe;', '    }', '',
      ...javadoc(['Ordnet einen Text einer Klasse zu.'], ['pText ein Satz'], 'positiv, neutral oder negativ'),
      '    public static String klassifiziere(String pText)', '    {', '        return Klassifikator.KLASSEN[Klassifikator.gibKlasse(gibAusgabe(pText))];', '    }', '',
      ...javadoc(['Ordnet einige Beispielsätze zu.'], ['args wird nicht benutzt']),
      '    public static void main(String[] args)', '    {', '        String[] saetze = {' + (beispiele || []).slice(0, 6).map(jstr).join(', ') + '};',
      '        for (int i = 0; i < saetze.length; i++)', '        {', '            System.out.println(klassifiziere(saetze[i]) + "   " + saetze[i]);', '        }', '    }');
    if (vv.methoden.length) push(...vv.methoden);
    if (kompakt) push('',
      ...javadoc(['Liest Zahlen, die durch Leerzeichen getrennt in mehreren Texten stehen.'], ['pTexte die Texte'], 'alle Zahlen hintereinander'),
      '    private static double[] zahlen(String[] pTexte)', '    {', '        ArrayList<Double> liste = new ArrayList<Double>();', '        for (int t = 0; t < pTexte.length; t++)', '        {',
      '            String[] teile = pTexte[t].split(" ");', '            for (int i = 0; i < teile.length; i++)', '            {', '                liste.add(Double.parseDouble(teile[i]));', '            }', '        }',
      '        double[] ergebnis = new double[liste.size()];', '        for (int i = 0; i < ergebnis.length; i++)', '        {', '            ergebnis[i] = liste.get(i);', '        }', '        return ergebnis;', '    }', '',
      ...javadoc(['Formt eine Zahlenfolge zeilenweise zu einer Matrix um.'], ['pWerte die Zahlen', 'pZeilen Anzahl der Zeilen', 'pSpalten Anzahl der Spalten'], 'die Matrix'),
      '    private static double[][] matrix(double[] pWerte, int pZeilen, int pSpalten)', '    {', '        double[][] m = new double[pZeilen][pSpalten];', '        for (int z = 0; z < pZeilen; z++)', '        {',
      '            for (int s = 0; s < pSpalten; s++)', '            {', '                m[z][s] = pWerte[z * pSpalten + s];', '            }', '        }', '        return m;', '    }');
    push('}', '');
    const src = (kompakt ? 'import java.util.ArrayList;\n\n' : '') + L.join('\n');
    return { src, zahlen, kompakt };
  }

  return { TYPEN, GRUPPEN, BAUSTEINE, PROJEKT, nutztProjekt, projektPruefen, std, standardPipeline, standardBildPipeline, STAERKE_STD, istBildBaustein, BILD_NICHT_JAVA, labelAusName, normalisiere, pruefeVerbindung, hinweise, fuehreAus, exportPruefen, erzeugeJava, erzeugeModellJava, ausJavaLesen, MARKE };
});
