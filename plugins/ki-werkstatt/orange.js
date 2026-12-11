/* KI-Werkstatt – Austausch mit Orange (.ows, Orange 3.41 / Orange3-Text 1.17 geprüft). Ohne DOM, auch in Node.
 *
 * Export: Workflow mit
 *   „MensaBot: Daten und Netz“ (Python Script: Trainings-/Testdaten der Werkstatt + Lerner, der bitgleich wie Java rechnet),
 *   „Testdaten“ (Python Script, reicht die Testdaten weiter), Preprocess Text → Bag of Words (Standardweg von Orange),
 *   Neural Network / Tree / kNN, Test and Score („Test on test data“), Confusion Matrix.
 *   In Orange genügt ein Klick auf „Run“ im ersten Python Script.
 * Import: eigene Exporte exakt (Pipeline steckt im Skript), fremde Workflows so weit, wie es passende Bausteine gibt.
 */
(function (root, factory) {
  const K = root.WG && root.WG.kiw && root.WG.kiw.kern || (typeof require === 'function' ? require('./kern.js') : null);
  const B = root.WG && root.WG.kiw && root.WG.kiw.bausteine || (typeof require === 'function' ? require('./bausteine.js') : null);
  const o = factory(K, B);
  if (typeof module === 'object' && module.exports) module.exports = o; else root.WG.kiw.orange = o;
})(typeof self !== 'undefined' ? self : this, function (K, B) {
  'use strict';
  const Q = {
    py: 'Orange.widgets.data.owpythonscript.OWPythonScript',
    pre: 'orangecontrib.text.widgets.owpreprocess.OWPreprocess',
    bow: 'orangecontrib.text.widgets.owbagofwords.OWTBagOfWords',
    nn: 'Orange.widgets.model.owneuralnetwork.OWNNLearner',
    tree: 'Orange.widgets.model.owtree.OWTreeLearner',
    knn: 'Orange.widgets.model.owknn.OWKNNLearner',
    ts: 'Orange.widgets.evaluate.owtestandscore.OWTestAndScore',
    cm: 'Orange.widgets.evaluate.owconfusionmatrix.OWConfusionMatrix',
    corpus: 'orangecontrib.text.widgets.owcorpus.OWCorpus',
    file: 'Orange.widgets.data.owfile.OWFile',
    select: 'Orange.widgets.data.owselectrows.OWSelectRows',
    sampler: 'Orange.widgets.data.owdatasampler.OWDataSampler',
  };
  const NAME = { [Q.py]: ['Python Script', 'Orange3'], [Q.pre]: ['Preprocess Text', 'Orange3-Text'], [Q.bow]: ['Bag of Words', 'Orange3-Text'], [Q.nn]: ['Neural Network', 'Orange3'], [Q.tree]: ['Tree', 'Orange3'], [Q.knn]: ['kNN', 'Orange3'], [Q.ts]: ['Test and Score', 'Orange3'], [Q.cm]: ['Confusion Matrix', 'Orange3'] };
  const KANAL_ID = { Data: 'data', Learner: 'learner', Object: 'object', Corpus: 'corpus', 'Test Data': 'test_data', 'Evaluation Results': 'evaluations_results' };
  const xml = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const unxml = s => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&amp;/g, '&');
  const py = K.toPython, tupel = K.tupel;
  const MARKE = '# KIW-PIPELINE ';

  /** Python-Text für die Einstellungen (Konstanten oben im Skript) */
  function pyStr(s) { return py(String(s)); }

  /**
   * Erzeugt das Skript für „MensaBot: Daten und Netz“.
   * basis = Inhalt von orange/mensabot_orange.py, daten = Ergebnis von „Aufteilen“ (training/test), schritte = Aufbereitung,
   * netz = Einstellungen (oder null bei Baum/k-NN), klassen = Klassenreihenfolge, pl = Pipeline (wird eingebettet)
   */
  function skript(basis, daten, schritte, netz, klassen, pl) {
    let s = String(basis).replace(/\r\n/g, '\n');
    const setze = (name, wert) => { s = s.replace(new RegExp('^' + name + ' = .*$', 'm'), name + ' = ' + wert); };
    if (netz) { setze('VERDECKT', netz.verdeckt); setze('LERNRATE', String(netz.lernrate).includes('.') ? netz.lernrate : netz.lernrate + '.0'); setze('DURCHLAEUFE', netz.durchlaeufe); setze('STARTWERT', netz.startwert); }
    setze('KLASSEN', py(klassen));
    setze('SCHRITTE', py(schritte.map(x => tupel(...x))));
    s = s.replace(/\nif __name__ == '__main__':[\s\S]*$/, '\n');
    const zeilen = (teil) => teil.texte.map((t, i) => '    (' + pyStr(t) + ', ' + pyStr(teil.labels[i]) + '),').join('\n');
    const b = K.b64encode(JSON.stringify({ version: 1, nodes: pl.nodes, edges: pl.edges })), chunks = [];
    for (let i = 0; i < b.length; i += 100) chunks.push(MARKE + b.slice(i, i + 100));
    s += [
      '', '# ------------------------------------------------------------------ Daten aus der KI-Werkstatt (Aufteilung wie dort)',
      'TRAINING = [', zeilen(daten.training), ']', 'TEST = [', zeilen(daten.test), ']', '',
      'def _corpus(zeilen):',
      '    from Orange.data import Domain, DiscreteVariable, StringVariable, Table',
      '    from orangecontrib.text import Corpus',
      "    domain = Domain([], DiscreteVariable('Label', values=KLASSEN), metas=[StringVariable('Text')])",
      '    t = Table.from_list(domain, [[l, x] for x, l in zeilen])',
      '    return Corpus.from_table(domain, t)', '',
      'out_data = _corpus(TRAINING)          # Trainingsdaten → Preprocess Text / Test and Score',
      'out_object = _corpus(TEST)            # Testdaten → Python Script „Testdaten“ → Test and Score (Test Data)',
      netz ? 'out_learner = MensaBotLerner()       # rechnet wie das Java-Projekt → Test and Score (Learner)' : 'out_learner = None                   # Modell der Werkstatt ist kein Netz',
      '', '# Pipeline der KI-Werkstatt (für den Rückweg „Orange-Datei laden“ – bitte nicht ändern)', ...chunks, ''].join('\n');
    return s;
  }

  /**
   * Orange-Workflow (.ows) erzeugen.
   * erg = Ergebnisse der Werkstatt (Map id → {wert}); basis = Text von mensabot_orange.py.
   * → { ows, hinweise }
   */
  function exportOws(pl, erg, basis, titel) {
    const hinweise = [];
    if (pl.nodes.some(n => ['daten-bilder', 'aufteilen-bild', 'bilder-veraendern', 'pixel-merkmale'].includes(n.typ))) throw new Error('Bildketten lassen sich nicht für Orange exportieren: Orange kann Bilder nur über das Add-on „Image Analytics“ mit vortrainierten Einbettungen verarbeiten – das rechnet nicht wie die Werkstatt.');
    const knoten = typ => pl.nodes.filter(n => n.typ === typ);
    const auf = knoten('aufteilen')[0], r = auf && erg && erg.get(auf.id);
    if (!r || !r.wert) throw new Error('Erst ▶ Ausführen: Der Export übernimmt die Trainings- und Testdaten aus dem Baustein „Aufteilen“.');
    const daten = r.wert, klassen = daten.klassen;
    // Kette Tokenisieren → … → Bag of Words (Aufbereitungsschritte)
    const schritte = []; let modus = 'binaer';
    const bowNode = knoten('bow')[0];
    if (bowNode) {
      modus = bowNode.p.modus;
      let cur = bowNode; const kette = [];
      for (let i = 0; i < 20; i++) { const e = pl.edges.find(x => x.nach === cur.id && x.port === 0); if (!e) break; cur = pl.nodes.find(n => n.id === e.von); if (!cur || cur.typ === 'tokenisieren') break; kette.unshift(cur); }
      for (const n of kette) { if (n.typ === 'stoppwoerter') schritte.push(['stopp', n.p.liste]); else if (n.typ === 'stemming') schritte.push(['stamm']); else if (n.typ === 'bigramme') schritte.push(['bigramme', !!n.p.einzeln]); }
    }
    const modelle = pl.nodes.filter(n => ['netz', 'baum', 'knn'].includes(n.typ));
    const netz = modelle.find(n => n.typ === 'netz');
    if (modelle.length > 1) hinweise.push('Mehrere Modelle – exportiert wird jedes als eigener Lerner in „Test and Score“.');
    if (schritte.length) hinweise.push('Stoppwörter/Stemming/Bigramme rechnet nur der MensaBot-Lerner (Python Script) wie die Werkstatt; „Preprocess Text“ macht nur Kleinschreibung und Wörter (R1).');
    const N = [], L = [], P = [];
    const node = (q, title, x, y, props) => { const id = N.length; N.push({ id, q, title, x, y }); if (props) P.push({ id, props }); return id; };
    const link = (a, ca, b, cb) => L.push({ a, ca, b, cb });
    const pyProps = (name, text) => ({ __version__: 2, currentScriptIndex: 0, scriptLibrary: [{ name, script: text, filename: null }], scriptText: text, splitterState: null, vimModeEnabled: false, controlAreaVisible: true, savedWidgetGeometry: null });
    const s1 = node(Q.py, 'MensaBot: Daten und Netz', 60, 180, pyProps('MensaBot: Daten und Netz', skript(basis, daten, schritte, netz ? netz.p : null, klassen, pl)));
    const s2 = node(Q.py, 'Testdaten', 300, 340, pyProps('Testdaten', '# reicht die Testdaten aus „MensaBot: Daten und Netz“ weiter\nout_data = in_object\n'));
    const pre = node(Q.pre, 'Preprocess Text', 300, 60, { __version__: 4, autocommit: true, controlAreaVisible: true, savedWidgetGeometry: null, storedsettings: { name: '', preprocessors: [tupel('preprocess.transform', { methods: [0] }), tupel('preprocess.tokenize', { method: 3, pattern: '[a-zäöüß]+' })] } });
    const bow = node(Q.bow, 'Bag of Words', 500, 60, { __version__: 1, autocommit: true, controlAreaVisible: true, hidden_cb: true, normalization: '(None)', savedWidgetGeometry: null, wglobal: '(None)', wlocal: modus === 'anzahl' ? 'Count' : 'Binary' });
    const ts = node(Q.ts, 'Test and Score', 720, 200, { __version__: 4, resampling: 5, controlAreaVisible: true, savedWidgetGeometry: null });
    const cm = node(Q.cm, 'Confusion Matrix', 920, 200, { __version__: 1, controlAreaVisible: true, savedWidgetGeometry: null });
    link(s1, 'Data', pre, 'Corpus'); link(pre, 'Corpus', bow, 'Corpus'); link(bow, 'Corpus', ts, 'Data');
    link(s1, 'Object', s2, 'Object'); link(s2, 'Data', ts, 'Test Data');
    if (netz) link(s1, 'Learner', ts, 'Learner');
    let y = 300;
    for (const m of modelle) {
      let id;
      if (m.typ === 'netz') id = node(Q.nn, 'Neural Network (Orange)', 500, y, { __version__: 2, auto_apply: true, controlAreaVisible: true, savedWidgetGeometry: null, learner_name: 'Neural Network (Orange)', hidden_layers_input: m.p.verdeckt + ',', activation_index: 1, solver_index: 1, alpha_index: 0, max_iterations: Math.max(10, Math.round(m.p.durchlaeufe / 10) * 10), replicable: true });
      else if (m.typ === 'baum') id = node(Q.tree, 'Tree', 500, y, { __version__: 1, auto_apply: true, controlAreaVisible: true, savedWidgetGeometry: null, learner_name: 'Tree', binary_trees: true, limit_depth: true, max_depth: m.p.maxTiefe, limit_min_leaf: true, min_leaf: m.p.minBlatt, limit_min_internal: false, limit_majority: false });
      else id = node(Q.knn, 'kNN', 500, y, { __version__: 1, auto_apply: true, controlAreaVisible: true, savedWidgetGeometry: null, learner_name: 'kNN', n_neighbors: m.p.k, metric_index: m.p.abstand === 'kosinus' ? 3 : 0, weight_index: 0 });
      link(id, 'Learner', ts, 'Learner'); y += 110;
    }
    if (netz) hinweise.push('„Neural Network (Orange)“ rechnet mit scikit-learn (SGD, Softmax, Log-Loss, Normalisierung) – zum Vergleich. Bitgleich mit der Werkstatt ist der Lerner aus „MensaBot: Daten und Netz“.');
    link(ts, 'Evaluation Results', cm, 'Evaluation Results');
    const t = titel || 'KI-Werkstatt';
    const out = ["<?xml version='1.0' encoding='utf-8'?>", `<scheme version="2.0" title="${xml(t)}" description="${xml('Aus der KI-Werkstatt (W9K Classes) exportiert. Im Python Script „MensaBot: Daten und Netz“ einmal auf Run klicken.')}">`, '\t<nodes>'];
    for (const n of N) out.push(`\t\t<node id="${n.id}" name="${xml(NAME[n.q][0])}" qualified_name="${n.q}" project_name="${NAME[n.q][1]}" version="" title="${xml(n.title)}" position="(${n.x}, ${n.y})" />`);
    out.push('\t</nodes>', '\t<links>');
    L.forEach((l, i) => out.push(`\t\t<link id="${i}" source_node_id="${l.a}" sink_node_id="${l.b}" source_channel="${xml(l.ca)}" sink_channel="${xml(l.cb)}" enabled="true" source_channel_id="${KANAL_ID[l.ca]}" sink_channel_id="${KANAL_ID[l.cb]}" />`));
    out.push('\t</links>', '\t<annotations>',
      `\t\t<text id="0" type="text/plain" rect="(60.0, 420.0, 520.0, 90.0)" font-family="Helvetica" font-size="14">${xml('Aus der KI-Werkstatt (W9K Classes). 1. Python Script „MensaBot: Daten und Netz“ öffnen und auf Run klicken. 2. Test and Score und Confusion Matrix zeigen beide Lerner im Vergleich.')}</text>`,
      '\t</annotations>', '\t<thumbnail />', '\t<node_properties>');
    for (const p of P) out.push(`\t\t<properties node_id="${p.id}" format="literal">${xml(py(p.props))}</properties>`);
    out.push('\t</node_properties>', '\t<session_state>', '\t\t<window_groups />', '\t</session_state>', '</scheme>', '');
    return { ows: out.join('\n'), hinweise };
  }

  /** Einfacher XML-Leser für .ows (Knoten, Verbindungen, Eigenschaften) */
  function leseOws(text) {
    const s = String(text);
    if (!/<scheme\b/.test(s)) throw new Error('Keine Orange-Datei (.ows)');
    const attrs = t => { const o = {}; t.replace(/([\w:-]+)="([^"]*)"/g, (_, k, v) => { o[k] = unxml(v); }); return o; };
    const nodes = [...s.matchAll(/<node\s([^>]*?)\/?>/g)].map(m => attrs(m[1]));
    const links = [...s.matchAll(/<link\s([^>]*?)\/?>/g)].map(m => attrs(m[1]));
    const props = {};
    for (const m of s.matchAll(/<properties\s([^>]*)>([\s\S]*?)<\/properties>/g)) {
      const a = attrs(m[1]), raw = unxml(m[2]);
      try { props[a.node_id] = a.format === 'literal' ? K.parsePython(raw) : a.format === 'json' ? JSON.parse(raw) : { $nicht_lesbar: a.format }; }
      catch (e) { props[a.node_id] = { $fehler: e.message }; }
    }
    return { titel: (/<scheme\s[^>]*title="([^"]*)"/.exec(s) || [])[1] || '', nodes, links, props };
  }

  /** Pipeline aus .ows → { pl, hinweise } */
  function importOws(text) {
    const o = leseOws(text), hinweise = [];
    // 1) eigener Export: Pipeline steckt im Python Script
    for (const n of o.nodes) {
      const p = o.props[n.id]; const sc = p && (p.scriptText || (p.scriptLibrary && p.scriptLibrary[p.currentScriptIndex || 0] && p.scriptLibrary[p.currentScriptIndex || 0].script));
      if (sc && sc.includes(MARKE)) {
        const b = sc.split('\n').filter(z => z.startsWith(MARKE)).map(z => z.slice(MARKE.length).trim()).join('');
        try { const pl = B.normalisiere(JSON.parse(K.b64decode(b))); hinweise.push('Pipeline aus einem Export der KI-Werkstatt – vollständig übernommen.'); if (/^VERDECKT = /m.test(sc)) uebernimmNetz(pl, sc, hinweise); return { pl, hinweise }; } catch (e) { hinweise.push('Eingebettete Pipeline nicht lesbar – Widgets werden einzeln übernommen.'); }
      }
    }
    // 2) fremder Workflow: Widgets einzeln abbilden
    const pl = { version: 1, nodes: [], edges: [] }; const zuord = {}; let nr = 0;
    const neu = (typ, n, p, dx) => { const id = 'o' + (++nr); const pos = /\(([-\d.]+),\s*([-\d.]+)\)/.exec(n.position || '') || [0, 0, 0]; pl.nodes.push({ id, typ, x: Math.max(0, Math.round(+pos[1] * 1.2 / 10) * 10 + (dx || 0)), y: Math.max(0, Math.round(+pos[2] / 10) * 10), p: Object.assign(B.std(typ), p || {}) }); return id; };
    for (const n of o.nodes) {
      const p = o.props[n.id] || {}, q = n.qualified_name || '';
      if (p.$nicht_lesbar) hinweise.push(`„${n.title}“: Einstellungen im Format ${p.$nicht_lesbar} – Standardwerte übernommen.`);
      if (q === Q.corpus || q === Q.file) zuord[n.id] = { a: neu('daten-csv', n, { csv: 'Text;Label;Teil\n' }), e: null };
      else if (q === Q.select) zuord[n.id] = { a: neu('aufteilen', n, { modus: 'spalte' }), e: null, aufteilen: true };
      else if (q === Q.sampler) zuord[n.id] = { a: neu('aufteilen', n, { modus: 'zufall', anteil: Math.round((100 - (+p.sampleSizePercentage || 70))) / 100, geschichtet: !!p.stratify }), e: null, aufteilen: true };
      else if (q === Q.pre) {
        const tok = ((p.storedsettings && p.storedsettings.preprocessors) || []).find(x => x[0] === 'preprocess.tokenize');
        if (tok && tok[1] && tok[1].pattern && tok[1].pattern !== '[a-zäöüß]+') hinweise.push(`„${n.title}“: Muster ${tok[1].pattern} – die Werkstatt tokenisiert immer nach R1 ([a-zäöüß]+).`);
        const t = neu('tokenisieren', n); zuord[n.id] = { a: t, e: t };
        const filt = ((p.storedsettings && p.storedsettings.preprocessors) || []).find(x => x[0] === 'preprocess.filter');
        if (filt && filt[1] && (filt[1].methods === undefined ? [0] : filt[1].methods).includes(0)) { const s2 = neu('stoppwoerter', n, null, 0); pl.nodes.find(x => x.id === s2).y += 120; pl.edges.push({ von: t, nach: s2, port: 0 }); zuord[n.id].e = s2; hinweise.push(`„${n.title}“: Orange filtert Stoppwörter mit eigener Liste – übernommen als Baustein „Stoppwörter“ mit der Liste der Werkstatt.`); }
        const norm = ((p.storedsettings && p.storedsettings.preprocessors) || []).find(x => x[0] === 'preprocess.normalize');
        if (norm) { const s3 = neu('stemming', n); pl.nodes.find(x => x.id === s3).y += 240; pl.edges.push({ von: zuord[n.id].e, nach: s3, port: 0 }); zuord[n.id].e = s3; hinweise.push(`„${n.title}“: Normalisierung von Orange (z. B. Porter, Snowball) ersetzt durch den einfachen Stemmer der Werkstatt.`); }
      }
      else if (q === Q.bow) { zuord[n.id] = { a: neu('bow', n, { modus: p.wlocal === 'Count' ? 'anzahl' : 'binaer' }) }; if (p.wlocal && !['Count', 'Binary'].includes(p.wlocal)) hinweise.push(`„${n.title}“: ${p.wlocal} gibt es in der Werkstatt nicht – binär übernommen.`); if (p.wglobal && p.wglobal !== '(None)') hinweise.push(`„${n.title}“: Gewichtung ${p.wglobal} nicht übernommen.`); }
      else if (q === Q.nn) {
        const h = String(p.hidden_layers_input || '100,').split(',').map(x => parseInt(x, 10)).filter(x => x > 0);
        if (h.length > 1) hinweise.push(`„${n.title}“: ${h.length} verdeckte Schichten – die Werkstatt hat eine; übernommen: ${h[0]} Neuronen.`);
        if (p.activation_index !== undefined && p.activation_index !== 1) hinweise.push(`„${n.title}“: Aktivierung ist nicht logistisch – die Werkstatt rechnet immer mit Sigmoid.`);
        zuord[n.id] = { a: neu('netz', n, { verdeckt: Math.min(64, h[0] || 8), durchlaeufe: Math.min(2000, +p.max_iterations || 100) }), modell: true };
      }
      else if (q === Q.tree) zuord[n.id] = { a: neu('baum', n, { maxTiefe: Math.min(30, p.limit_depth === false ? 30 : (+p.max_depth || 6)), minBlatt: p.limit_min_leaf === false ? 1 : (+p.min_leaf || 1) }), modell: true };
      else if (q === Q.knn) zuord[n.id] = { a: neu('knn', n, { k: +p.n_neighbors || 3, abstand: p.metric_index === 3 ? 'kosinus' : 'euklid' }), modell: true };
      else if (q === Q.ts) { const tr = neu('trainieren', n), te = neu('testen', n, null, 0); pl.nodes.find(x => x.id === te).x += 210; pl.edges.push({ von: tr, nach: te, port: 0 }); zuord[n.id] = { a: tr, e: te, ts: true }; if (p.resampling !== undefined && p.resampling !== 5) hinweise.push(`„${n.title}“: Orange prüft hier nicht mit Testdaten (z. B. Kreuzvalidierung) – die Werkstatt testet mit den Testdaten aus „Aufteilen“.`); }
      else if (q === Q.cm) zuord[n.id] = { a: neu('bewerten', n) };
      else if (q === Q.py && /VERDECKT\s*=/.test((o.props[n.id] || {}).scriptText || '')) { const sc = o.props[n.id].scriptText; const g = k => { const m = new RegExp('^' + k + ' = ([-\\d.]+)', 'm').exec(sc); return m ? +m[1] : undefined; }; zuord[n.id] = { a: neu('netz', n, { verdeckt: g('VERDECKT'), lernrate: g('LERNRATE'), durchlaeufe: g('DURCHLAEUFE'), startwert: g('STARTWERT') }), modell: true }; }
      else { zuord[n.id] = { a: neu('platzhalter', n, { name: n.title || n.name }), platz: true }; hinweise.push(`„${n.title || n.name}“ (${q.split('.').pop()}) wird nicht unterstützt – als grauer Platzhalter übernommen.`); }
    }
    const ende = id => zuord[id].e || zuord[id].a;
    // Datenquelle direkt an Bag of Words/Test and Score? → Aufteilen bzw. Tokenisieren ergänzen, wenn nötig (durch Typprüfung gesteuert)
    for (const l of o.links) {
      const a = zuord[l.source_node_id], b = zuord[l.sink_node_id]; if (!a || !b || a.platz || b.platz) continue;
      const von = ende(l.source_node_id);
      let ziel = b.a;
      if (b.ts) { if (l.sink_channel === 'Learner') { (b.lerner = b.lerner || []).push(von); continue; } if (l.sink_channel === 'Test Data') continue; }
      const zn = pl.nodes.find(x => x.id === ziel), def = B.BAUSTEINE[zn.typ];
      const port = def.ein.findIndex((_, i) => !B.pruefeVerbindung(pl, von, ziel, i) && !pl.edges.some(e => e.nach === ziel && e.port === i));
      if (port >= 0) pl.edges.push({ von, nach: ziel, port });
    }
    // Lerner an „Test and Score“: erstes Modell an „Trainieren“, jedes weitere bekommt ein eigenes Trainieren/Testen (Vergleich wie in Orange)
    for (const z of Object.values(zuord)) {
      if (!z.ts || !z.lerner) continue;
      z.lerner.forEach((m, i) => {
        if (i === 0) { if (!B.pruefeVerbindung(pl, m, z.a, 1)) pl.edges.push({ von: m, nach: z.a, port: 1 }); return; }
        const tr0 = pl.nodes.find(x => x.id === z.a), te0 = pl.nodes.find(x => x.id === z.e);
        const tr = 'o' + (++nr), te = 'o' + (++nr);
        pl.nodes.push({ id: tr, typ: 'trainieren', x: tr0.x, y: tr0.y + 150 * i, p: {} }, { id: te, typ: 'testen', x: te0.x, y: te0.y + 150 * i, p: B.std('testen') });
        const merk = pl.edges.find(e => e.nach === z.a && e.port === 0);
        if (merk) pl.edges.push({ von: merk.von, nach: tr, port: 0 });
        pl.edges.push({ von: m, nach: tr, port: 1 }, { von: tr, nach: te, port: 0 });
        hinweise.push('Weiteres Modell aus „Test and Score“ bekommt ein eigenes „Trainieren“ und „Testen“ (Vergleich).');
      });
    }
    // Mehrere „Aufteilen“ (z. B. zwei Select Rows für Training/Test) zu einem zusammenfassen
    const auf = pl.nodes.filter(n => n.typ === 'aufteilen');
    if (auf.length > 1) { const [keep, ...weg] = auf; for (const w of weg) { pl.edges = pl.edges.filter(e => e.nach !== w.id).map(e => e.von === w.id ? Object.assign(e, { von: keep.id }) : e); pl.nodes = pl.nodes.filter(n => n.id !== w.id); } hinweise.push('Mehrere „Select Rows“/„Data Sampler“ zu einem Baustein „Aufteilen“ (nach Spalte „Teil“) zusammengefasst.'); }
    // Kette ergänzen: Aufteilen → Tokenisieren fehlt (Orange: Corpus ohne Preprocess)
    if (!pl.nodes.some(n => n.typ === 'tokenisieren') && pl.nodes.some(n => n.typ === 'bow')) hinweise.push('Kein „Preprocess Text“ – „Tokenisieren“ bitte ergänzen.');
    if (pl.nodes.some(n => n.typ === 'daten-csv')) hinweise.push('Die Daten selbst stehen nicht in der .ows-Datei – im Baustein „CSV einfügen“ die Daten einfügen (Spalten Text, Label, Teil).');
    return { pl: B.normalisiere(pl), hinweise };
  }
  function uebernimmNetz(pl, sc, hinweise) {
    const g = k => { const m = new RegExp('^' + k + ' = ([-\\d.]+)', 'm').exec(sc); return m ? +m[1] : undefined; };
    const n = pl.nodes.find(x => x.typ === 'netz'); if (!n) return;
    const neu = { verdeckt: g('VERDECKT'), lernrate: g('LERNRATE'), durchlaeufe: g('DURCHLAEUFE'), startwert: g('STARTWERT') };
    const anders = Object.keys(neu).filter(k => neu[k] !== undefined && +n.p[k] !== neu[k]);
    if (anders.length) { for (const k of anders) n.p[k] = neu[k]; hinweise.push('Einstellungen des Netzes wurden in Orange geändert und übernommen: ' + anders.join(', ') + '.'); }
  }

  /** CSV für Orange: Zielklasse muss als „c#Label“ markiert sein, sonst kennt Orange keine Klasse */
  function csvFuerOrange(teil) { const q = x => /[",\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; return 'Text,c#Label\n' + teil.texte.map((t, i) => q(t) + ',' + q(teil.labels[i])).join('\n') + '\n'; }

  return { exportOws, importOws, leseOws, csvFuerOrange, skript, Q };
});
