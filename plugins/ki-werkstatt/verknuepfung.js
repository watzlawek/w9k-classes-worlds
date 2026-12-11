/* KI-Werkstatt – Verknüpfung mit Java (ohne DOM, auch in Node).
 * Eine Pipeline, die eine einfache Kette ist, steht in Pipeline.java als Folge von Aufrufen p.baustein(…); zwischen
 *   // <KI-Werkstatt>   und   // </KI-Werkstatt>
 * Die Werkstatt schreibt diesen Bereich bei jeder Änderung neu; Änderungen am Bereich liest sie zurück (Zeile für Zeile).
 * Die Aufrufe gehören zur Klasse KIPipeline (java/KIPipeline.java), die dasselbe rechnet wie die Werkstatt.
 */
(function (root, factory) {
  const b = root.WG && root.WG.kiw && root.WG.kiw.bausteine || (typeof require === 'function' ? require('./bausteine.js') : null);
  const k = factory(b);
  if (typeof module === 'object' && module.exports) module.exports = k;
  else root.WG.kiw.verknuepfung = k;
})(typeof self !== 'undefined' ? self : this, function (B) {
  'use strict';
  const AUF = '// <KI-Werkstatt>', ZU = '// </KI-Werkstatt>';
  const SCHRITTE = ['stoppwoerter', 'stemming', 'bigramme'];
  const MODELLE = ['netz', 'knn'];

  // ------------------------------------------------------------ Pipeline → Kette (oder Gründe, warum nicht)
  function kette(pl) {
    const probleme = [];
    const aus = id => pl.edges.filter(e => e.von === id);
    const ein = (id, port) => pl.edges.find(e => e.nach === id && e.port === port);
    const knoten = id => pl.nodes.find(n => n.id === id);
    if (pl.nodes.some(n => B.istBildBaustein(n.typ))) return { probleme: [B.BILD_NICHT_JAVA] };
    const daten = pl.nodes.filter(n => n.typ === 'daten-klasse' || n.typ === 'daten-csv' || (n.typ === 'annotieren' && !ein(n.id, 0)));
    if (daten.length !== 1) return { probleme: [daten.length ? 'Es darf nur einen Datenbaustein geben' : 'Es fehlt ein Datenbaustein (Datensatz aus Klasse)'] };
    const folge = [];
    let n = daten[0];
    while (n) {
      folge.push(n);
      if (n.typ === 'bow') break;
      const a = aus(n.id);
      if (a.length !== 1) { probleme.push(`„${B.BAUSTEINE[n.typ].titel}“ muss genau einen Nachfolger haben`); break; }
      n = knoten(a[0].nach);
    }
    const bow = folge[folge.length - 1];
    if (!bow || bow.typ !== 'bow') { probleme.push('Die Kette muss bis „Bag of Words“ reichen'); return { probleme }; }
    const nachBow = aus(bow.id);
    const tr = nachBow.length === 1 ? knoten(nachBow[0].nach) : null;
    if (!tr || tr.typ !== 'trainieren' || nachBow[0].port !== 0) { probleme.push('„Bag of Words“ muss genau mit „Trainieren“ verbunden sein'); return { probleme }; }
    const me = ein(tr.id, 1), modell = me && knoten(me.von);
    if (!modell) probleme.push('„Trainieren“ braucht ein Modell');
    else if (!MODELLE.includes(modell.typ)) probleme.push(`„${B.BAUSTEINE[modell.typ].titel}“ gibt es in KIPipeline.java (noch) nicht – nur Neuronales Netz und k-nächste Nachbarn`);
    else if (aus(modell.id).length !== 1) probleme.push('Das Modell darf nur mit „Trainieren“ verbunden sein');
    let te = null, q = null;
    const nachTr = aus(tr.id);
    if (nachTr.length > 1) probleme.push('„Trainieren“ darf nur einen Nachfolger haben');
    if (nachTr.length === 1) { te = knoten(nachTr[0].nach); if (te.typ !== 'testen') { probleme.push('Auf „Trainieren“ muss „Testen“ folgen'); te = null; } }
    if (te) { const nachTe = aus(te.id); if (nachTe.length > 1) probleme.push('„Testen“ darf nur einen Nachfolger haben'); if (nachTe.length === 1) { q = knoten(nachTe[0].nach); if (q.typ !== 'bewerten') { probleme.push('Auf „Testen“ darf nur „Bewerten“ folgen'); q = null; } } }
    if (q && aus(q.id).length) probleme.push('Nach „Bewerten“ darf nichts mehr kommen');
    // Reihenfolge der Datenkette prüfen: Daten, Annotieren?, Aufteilen, Tokenisieren, Schritte*, Bag of Words
    const typen = folge.map(x => x.typ);
    let i = 0;
    if (typen[i] === 'daten-klasse' || typen[i] === 'daten-csv') i++;
    while (typen[i] === 'annotieren') i++;
    if (typen[i] !== 'aufteilen') probleme.push('Nach den Daten muss „Aufteilen“ kommen'); else i++;
    if (typen[i] !== 'tokenisieren') probleme.push('Nach „Aufteilen“ muss „Tokenisieren“ kommen'); else i++;
    while (SCHRITTE.includes(typen[i])) i++;
    if (typen[i] !== 'bow') probleme.push('Zwischen „Tokenisieren“ und „Bag of Words“ sind nur Stoppwörter, Stemming und Bigramme möglich');
    const alle = folge.concat([modell, tr, te, q].filter(Boolean));
    for (const x of pl.nodes) if (!alle.includes(x)) probleme.push(`„${B.BAUSTEINE[x.typ].titel}“ gehört nicht zur Kette`);
    for (const x of alle) if (B.nutztProjekt(x)) probleme.push(`„${B.BAUSTEINE[x.typ].titel}“ rechnet mit einer eigenen Methode – in Pipeline.java geht nur „Werkstatt (eingebaut)“`);
    if (te && te.p && te.p.quelle === 'projekt') { /* oben schon gemeldet */ }
    return { probleme, folge, modell, tr, te, q, alle };
  }

  // ------------------------------------------------------------ Pipeline → Java-Zeilen
  const str = s => '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n') + '"';
  const zahl = x => { const s = String(+x); return /e/i.test(s) ? (+x).toFixed(20).replace(/0+$/, '') : s; };
  const ganz = x => { const v = Math.trunc(+x) || 0; return Math.abs(v) > 2147483647 ? v + 'L' : String(v); };
  function zeile(n) {
    const p = n.p || {};
    switch (n.typ) {
      case 'daten-klasse': return [`p.daten(${p.klasse}.${p.trT}(), ${p.klasse}.${p.trL}(), ${p.klasse}.${p.teT}(), ${p.klasse}.${p.teL}());`];
      case 'annotieren': return (p.zeilen || []).filter(z => z.text.trim()).map(z => `p.annotieren(${str(z.text.trim())}, ${str(z.label)}, ${str(z.teil)});`);
      case 'aufteilen': return [p.modus === 'zufall' ? `p.aufteilenZufaellig(${zahl(p.anteil)}, ${!!p.geschichtet}, ${ganz(p.startwert)});` : 'p.aufteilenNachTeil();'];
      case 'tokenisieren': return ['p.tokenisieren();'];
      case 'stoppwoerter': return [`p.stoppwoerter(${str(p.liste)});`];
      case 'stemming': return ['p.stemming();'];
      case 'bigramme': return [`p.bigramme(${!!p.einzeln});`];
      case 'bow': return [`p.bagOfWords(${str(p.modus === 'anzahl' ? 'anzahl' : 'binaer')});`];
      case 'netz': return [`p.neuronalesNetz(${ganz(p.verdeckt)}, ${zahl(p.lernrate)}, ${ganz(p.durchlaeufe)}, ${ganz(p.startwert)});`];
      case 'knn': return [`p.knn(${ganz(p.k)}, ${str(p.abstand === 'kosinus' ? 'kosinus' : 'euklid')});`];
      case 'trainieren': return ['p.trainieren();'];
      case 'testen': return [p.training === false ? 'p.testen(false);' : 'p.testen();'];
      case 'bewerten': return ['p.bewerten();'];
    }
    return [];
  }
  /** Zeilen des Bereichs (ohne Einrückung) oder Fehler */
  function bereichZeilen(pl) {
    const k = kette(pl);
    if (k.probleme.length) return { probleme: k.probleme };
    if (k.folge[0].typ === 'daten-csv') return { probleme: ['Die Daten stehen als CSV in der Werkstatt – beim Verknüpfen werden sie in eine Java-Klasse übernommen'], csv: true };
    const out = [];
    for (const n of k.folge) out.push(...zeile(n));
    out.push(...zeile(k.modell), ...zeile(k.tr));
    if (k.te) out.push(...zeile(k.te));
    if (k.q) out.push(...zeile(k.q));
    return { zeilen: out };
  }

  /** Neue Klasse Pipeline (bzw. pName) mit main und Bereich */
  function pipelineJava(pl, pName) {
    const r = bereichZeilen(pl); if (!r.zeilen) throw new Error(r.probleme.join('\n'));
    const e = '        ';
    return ['/**', ` * ${pName} – mit der KI-Werkstatt verknüpft.`, ' *',
      ' * Die Zeilen zwischen <KI-Werkstatt> und </KI-Werkstatt> SIND die Pipeline der Werkstatt:',
      ' * - Ändern Sie dort eine Zeile (Wert ändern, Zeile löschen oder einfügen), übernimmt die Werkstatt',
      ' *   die Änderung, sobald sie geöffnet oder ausgeführt wird.',
      ' * - Ändern Sie die Pipeline in der Werkstatt, schreibt sie diese Zeilen neu.',
      ' * Erlaubt sind im Bereich nur Aufrufe p.baustein(…); mit festen Werten. Eigener Code gehört davor oder dahinter.',
      ' * Die Bausteine stehen in der Klasse KIPipeline. Starten: Rechtsklick auf ' + pName + ' → main.', ' */',
      `public class ${pName}`, '{', '    public static void main(String[] args)', '    {', e + 'KIPipeline p = new KIPipeline();', e + AUF,
      ...r.zeilen.map(z => e + z), e + ZU, '    }', '}', ''].join('\n');
  }

  // ------------------------------------------------------------ Bereich in einer Datei finden / ersetzen
  function finde(src) {
    const s = String(src || '').replace(/\r\n/g, '\n');
    const a = s.indexOf(AUF); if (a < 0) return null;
    const b = s.indexOf(ZU, a); if (b < 0) return { fehler: 'Die Zeile „' + ZU + '“ fehlt' };
    const zeilenAnfang = s.lastIndexOf('\n', a) + 1;
    const einrueckung = s.slice(zeilenAnfang, a).replace(/\S.*$/, '');
    const start = s.indexOf('\n', a) + 1, ende = s.lastIndexOf('\n', b) + 1;
    const ersteZeile = s.slice(0, start).split('\n').length;   // Zeilennummer der ersten Bereichszeile
    return { text: s.slice(start, ende), start, ende, einrueckung, ersteZeile, src: s };
  }
  function ersetze(src, pl) {
    const f = finde(src); if (!f || f.fehler) return null;
    const r = bereichZeilen(pl); if (!r.zeilen) return null;
    return f.src.slice(0, f.start) + r.zeilen.map(z => f.einrueckung + z + '\n').join('') + f.src.slice(f.ende);
  }

  // ------------------------------------------------------------ Java-Zeilen → Pipeline
  /** Argumente eines Aufrufs lesen: "Text", Zahlen, true/false, Klasse.methode() */
  function argumente(s) {
    const out = []; let i = 0;
    const leer = () => { while (i < s.length && /\s/.test(s[i])) i++; };
    leer(); if (i >= s.length) return out;
    while (i < s.length) {
      leer();
      if (s[i] === '"') {
        let t = ''; i++;
        while (i < s.length && s[i] !== '"') { if (s[i] === '\\') { i++; const c = s[i]; t += c === 'n' ? '\n' : c === 't' ? '\t' : c; } else t += s[i]; i++; }
        if (s[i] !== '"') throw new Error('Text ohne schließendes "');
        i++; out.push({ art: 'text', wert: t });
      } else {
        const m = /^(-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)[lLdD]?|^(true|false)\b|^([A-Za-z_]\w*)\s*\.\s*([A-Za-z_]\w*)\s*\(\s*\)/.exec(s.slice(i));
        if (!m) throw new Error('unverständlicher Wert: ' + s.slice(i).split(',')[0].trim());
        if (m[1] !== undefined) out.push({ art: 'zahl', wert: parseFloat(m[1]), ganz: !/[.eE]/.test(m[1]) });
        else if (m[2] !== undefined) out.push({ art: 'bool', wert: m[2] === 'true' });
        else out.push({ art: 'aufruf', klasse: m[3], methode: m[4] });
        i += m[0].length;
      }
      leer();
      if (i < s.length) { if (s[i] !== ',') throw new Error('Komma zwischen den Werten erwartet'); i++; }
    }
    return out;
  }
  /** Kommentar am Zeilenende entfernen (nicht in Texten) */
  function ohneKommentar(z) {
    let inText = false;
    for (let i = 0; i < z.length; i++) {
      if (z[i] === '"' && z[i - 1] !== '\\') inText = !inText;
      if (!inText && z[i] === '/' && z[i + 1] === '/') return z.slice(0, i);
    }
    return z;
  }
  const SIG = {   // Methode → [Baustein, erwartete Argumente, Parameter]
    daten: ['daten-klasse', ['aufruf', 'aufruf', 'aufruf', 'aufruf'], a => {
      if (new Set(a.map(x => x.klasse)).size !== 1) throw new Error('alle vier Arrays müssen aus derselben Klasse kommen');
      return { klasse: a[0].klasse, trT: a[0].methode, trL: a[1].methode, teT: a[2].methode, teL: a[3].methode }; }],
    annotieren: ['annotieren', ['text', 'text', 'text'], a => {
      if (!['training', 'test'].includes(a[2].wert)) throw new Error('der dritte Wert muss "training" oder "test" sein');
      return { zeile: { text: a[0].wert, label: a[1].wert, teil: a[2].wert } }; }],
    aufteilenNachTeil: ['aufteilen', [], () => ({ modus: 'spalte' })],
    aufteilenZufaellig: ['aufteilen', ['zahl', 'bool', 'zahl'], a => {
      if (!(a[0].wert > 0 && a[0].wert < 1)) throw new Error('der Anteil muss zwischen 0 und 1 liegen');
      return { modus: 'zufall', anteil: a[0].wert, geschichtet: a[1].wert, startwert: Math.trunc(a[2].wert) }; }],
    tokenisieren: ['tokenisieren', [], () => ({})],
    stoppwoerter: ['stoppwoerter', ['text'], a => ({ liste: a[0].wert })],
    stemming: ['stemming', [], () => ({})],
    bigramme: ['bigramme', ['bool'], a => ({ einzeln: a[0].wert })],
    bagOfWords: ['bow', ['text'], a => { if (!['binaer', 'anzahl'].includes(a[0].wert)) throw new Error('erlaubt sind "binaer" und "anzahl"'); return { modus: a[0].wert }; }],
    neuronalesNetz: ['netz', ['zahl', 'zahl', 'zahl', 'zahl'], a => {
      if (!a[0].ganz || !a[2].ganz || !a[3].ganz) throw new Error('Neuronen, Durchläufe und Startwert müssen ganze Zahlen sein');
      return { verdeckt: a[0].wert, lernrate: a[1].wert, durchlaeufe: a[2].wert, startwert: a[3].wert }; }],
    knn: ['knn', ['zahl', 'text'], a => { if (!['euklid', 'kosinus'].includes(a[1].wert)) throw new Error('erlaubt sind "euklid" und "kosinus"'); if (!a[0].ganz) throw new Error('k muss eine ganze Zahl sein'); return { k: a[0].wert, abstand: a[1].wert }; }],
    trainieren: ['trainieren', [], () => ({})],
    testen: ['testen', null, a => { if (a.length > 1 || (a.length === 1 && a[0].art !== 'bool')) throw new Error('testen() oder testen(true/false)'); return { training: a.length ? a[0].wert : true }; }],
    bewerten: ['bewerten', [], () => ({})],
  };
  const NAMEN = Object.keys(SIG);

  /**
   * Bereich lesen → { pl } oder { fehler, zeile }.
   * altPl: bisherige Pipeline – gleiche Bausteinfolge behält ids und Positionen.
   */
  function lies(f, altPl) {
    const zeilen = f.text.split('\n');
    const schritte = [];
    let variable = null;
    for (let z = 0; z < zeilen.length; z++) {
      const nr = f.ersteZeile + z, roh = ohneKommentar(zeilen[z]).trim();
      if (!roh) continue;
      const m = /^([A-Za-z_]\w*)\s*\.\s*([A-Za-z_]\w*)\s*\((.*)\)\s*;$/.exec(roh);
      const fehler = t => ({ fehler: t, zeile: nr, text: zeilen[z].trim() });
      if (!m) return fehler('Hier sind nur Aufrufe wie p.tokenisieren(); erlaubt');
      if (variable && m[1] !== variable) return fehler(`Alle Aufrufe müssen über dieselbe Variable gehen (${variable})`);
      variable = m[1];
      const sig = SIG[m[2]];
      if (!sig) return fehler(`Unbekannter Baustein ${m[2]}(…) – möglich: ${NAMEN.join(', ')}`);
      let args;
      try { args = argumente(m[3]); } catch (e) { return fehler(e.message); }
      if (sig[1]) {
        if (args.length !== sig[1].length) return fehler(sig[1].length ? `${m[2]} braucht ${sig[1].length} Wert${sig[1].length === 1 ? '' : 'e'} in den Klammern, hier ${args.length === 1 ? 'steht einer' : 'stehen ' + args.length}` : `${m[2]}() hat keine Werte in den Klammern`);
        const falsch = sig[1].findIndex((t, i) => args[i].art !== t);
        if (falsch >= 0) return fehler(`${m[2]}: Wert ${falsch + 1} muss ${({ text: 'ein Text in "…"', zahl: 'eine Zahl', bool: 'true oder false', aufruf: 'ein Aufruf wie Datensatz.gibTrainingsTexte()' })[sig[1][falsch]]} sein`);
      }
      let p;
      try { p = sig[2](args); } catch (e) { return fehler(`${m[2]}: ${e.message}`); }
      schritte.push({ typ: sig[0], p, nr, text: zeilen[z].trim() });
    }
    // Annotieren-Zeilen zu einem Baustein zusammenfassen
    const folge = [];
    for (const s of schritte) {
      if (s.typ === 'annotieren' && folge.length && folge[folge.length - 1].typ === 'annotieren') { folge[folge.length - 1].p.zeilen.push(s.p.zeile); continue; }
      folge.push(s.typ === 'annotieren' ? { typ: 'annotieren', p: { zeilen: [s.p.zeile] }, nr: s.nr, text: s.text } : s);
    }
    // Reihenfolge prüfen
    const ordnung = ['daten-klasse', 'annotieren', 'aufteilen', 'tokenisieren', 'schritt', 'bow', 'modell', 'trainieren', 'testen', 'bewerten'];
    const rang = t => ordnung.indexOf(SCHRITTE.includes(t) ? 'schritt' : MODELLE.includes(t) ? 'modell' : t);
    for (let i = 1; i < folge.length; i++) {
      const a = folge[i - 1], b = folge[i];
      if (rang(b.typ) < rang(a.typ) || (rang(b.typ) === rang(a.typ) && !SCHRITTE.includes(b.typ)))
        return { fehler: `${B.BAUSTEINE[b.typ].titel} steht an der falschen Stelle (nach ${B.BAUSTEINE[a.typ].titel})`, zeile: b.nr, text: b.text };
    }
    for (const muss of ['daten-klasse', 'aufteilen', 'tokenisieren', 'bow', 'trainieren'])
      if (!folge.some(s => s.typ === muss)) return { fehler: `Es fehlt ${B.BAUSTEINE[muss].titel} (${NAMEN.find(k => SIG[k][0] === muss)}(…))`, zeile: f.ersteZeile };
    if (!folge.some(s => MODELLE.includes(s.typ))) return { fehler: 'Es fehlt ein Modell (neuronalesNetz(…) oder knn(…))', zeile: f.ersteZeile };
    if (folge.some(s => s.typ === 'bewerten') && !folge.some(s => s.typ === 'testen')) return { fehler: 'bewerten() braucht vorher testen()', zeile: f.ersteZeile };
    return { pl: baue(folge, altPl) };
  }

  /** Bausteinfolge → Pipeline mit Verbindungen und Anordnung (bei gleicher Folge: alte ids und Positionen) */
  function baue(folge, altPl) {
    const std = typ => B.std(typ);
    const alt = altPl ? kette(altPl) : null;
    const altFolge = alt && !alt.probleme.length ? alt.alle : null;
    const gleich = altFolge && altFolge.length === folge.length && sortiert(altFolge).every((n, i) => n.typ === sortiert(folge)[i].typ);
    const daten = folge.filter(s => !MODELLE.includes(s.typ) && !['trainieren', 'testen', 'bewerten'].includes(s.typ));
    const rest = [folge.find(s => MODELLE.includes(s.typ)), ...folge.filter(s => ['trainieren', 'testen', 'bewerten'].includes(s.typ))];
    const nodes = [], edges = [];
    const benutzt = new Set();
    const id = (s, i) => { if (gleich) { const n = sortiert(altFolge)[sortiert(folge).indexOf(s)]; return n.id; } let k = s.typ.slice(0, 3) + (i + 1); while (benutzt.has(k)) k += '_'; benutzt.add(k); return k; };
    const pos = (s, x, y) => { if (gleich) { const n = sortiert(altFolge)[sortiert(folge).indexOf(s)]; return [n.x, n.y]; } return [x, y]; };
    const knoten = [];
    daten.forEach((s, i) => { const [x, y] = pos(s, 20 + 210 * i, 30); knoten.push({ s, n: { id: id(s, i), typ: s.typ, x, y, p: Object.assign(std(s.typ), s.p) } }); });
    rest.forEach((s, i) => { const [x, y] = pos(s, 20 + 210 * i, 210); knoten.push({ s, n: { id: id(s, daten.length + i), typ: s.typ, x, y, p: Object.assign(std(s.typ), s.p) } }); });
    for (const k of knoten) nodes.push(k.n);
    const N = s => knoten.find(k => k.s === s).n.id;
    for (let i = 1; i < daten.length; i++) edges.push({ von: N(daten[i - 1]), nach: N(daten[i]), port: 0 });
    const tr = rest[1], te = rest.find(s => s.typ === 'testen'), q = rest.find(s => s.typ === 'bewerten');
    edges.push({ von: N(daten[daten.length - 1]), nach: N(tr), port: 0 }, { von: N(rest[0]), nach: N(tr), port: 1 });
    if (te) edges.push({ von: N(tr), nach: N(te), port: 0 });
    if (te && q) edges.push({ von: N(te), nach: N(q), port: 0 });
    const pl = { version: 1, nodes, edges };
    if (altPl) for (const k of ['erlaubteBausteine', 'codeExport']) if (altPl[k] !== undefined) pl[k] = altPl[k];
    return B.normalisiere(pl);
  }
  // Datenkette zuerst, dann Modell, Trainieren, Testen, Bewerten – gleiche Sortierung für alte und neue Folge
  function sortiert(liste) {
    const r = t => MODELLE.includes(t) ? 100 : t === 'trainieren' ? 101 : t === 'testen' ? 102 : t === 'bewerten' ? 103 : 0;
    return liste.map((x, i) => [x, i]).sort((a, b) => r(a[0].typ) - r(b[0].typ) || a[1] - b[1]).map(x => x[0]);
  }

  /** Gleiche Pipeline? (verglichen über die erzeugten Zeilen) */
  function gleich(a, b) {
    const x = bereichZeilen(a), y = bereichZeilen(b);
    return !!(x.zeilen && y.zeilen && x.zeilen.join('\n') === y.zeilen.join('\n'));
  }

  // ------------------------------------------------------------ CSV → Datenklasse
  function datenKlasse(name, d) {
    const tr = [], te = [];
    d.texte.forEach((t, i) => ((d.teil && d.teil[i] === 'test') ? te : tr).push([t, d.labels[i]]));
    const arr = (liste, k) => '{\n' + liste.map(x => '        ' + str(x[k])).join(',\n') + '\n    }';
    return ['/**', ` * ${name} – Daten aus der KI-Werkstatt (CSV), aufgeteilt nach der Spalte „Teil“.`, ' * Ohne Spalte „Teil“ stehen alle Sätze im Trainingsteil (dann in der Pipeline zufällig aufteilen).', ' */',
      `public class ${name}`, '{',
      `    private static final String[] TRAINING_TEXTE = ${arr(tr, 0)};`, `    private static final String[] TRAINING_LABELS = ${arr(tr, 1)};`,
      `    private static final String[] TEST_TEXTE = ${arr(te, 0)};`, `    private static final String[] TEST_LABELS = ${arr(te, 1)};`, '',
      '    public static String[] gibTrainingsTexte() { return TRAINING_TEXTE; }', '    public static String[] gibTrainingsLabels() { return TRAINING_LABELS; }',
      '    public static String[] gibTestTexte() { return TEST_TEXTE; }', '    public static String[] gibTestLabels() { return TEST_LABELS; }', '}', ''].join('\n');
  }

  return { AUF, ZU, kette, bereichZeilen, pipelineJava, finde, ersetze, lies, gleich, datenKlasse, argumente };
});
