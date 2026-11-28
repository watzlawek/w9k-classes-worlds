/* W9K Classes – BlueJ-spezifischer Teil der IDE (Klassendiagramm, Objektleiste, Methodenergebnisse) auf Basis von WG.BaseApp */
(function () {
  'use strict';
  const { h } = WG.ui;
  const ui = WG.ui, rt = WG.rt;
  const T = WG.BLUEJ_TEMPLATES;

  class BlueJApp extends WG.BaseApp {
    constructor() {
      super();
      this.appName = 'W9K Classes'; this.appKind = 'bluej'; this.logoIcon = 'bluej-icon.png';
      this.labels = { project: 'Projekt', projectPl: 'Projekte', newProject: 'Neues Projekt', projectMenu: 'Projekt', defaultName: 'MeinProjekt' };
      this.runner = new WG.Runner();
      this.runner.onRepaint = () => { };
    }
    async initApp() { document.body.classList.add('nosidebar', 'bluej'); }
    get libHint() { return 'Java-Bibliothek'; }
    get bundledExamples() { return WG.BLUEJ_EXAMPLES || []; }
    get objectRefHint() { return 'Name auf der Objektleiste, z. B. konto1'; }
    emptyProject(name) {
      const p = new WG.Project({ name, kind: 'bluej' });
      p.props['package.showExtends'] = 'true'; p.props['package.showUses'] = 'true';
      return p;
    }
    extraTopMenus() { return [h('button', { class: 'wg-menubtn', onClick: e => this.toolsMenu(e.currentTarget) }, 'Werkzeuge ▾')]; }

    // ------------------------------------------------------------ Layout
    buildCenter() {
      return h('div', { class: 'wg-main' },
        h('div', { class: 'wg-mainpane bj-main' },
          h('div', { class: 'bj-work' },
            h('div', { class: 'bj-toolbar' },
              h('button', { class: 'wg-btn wide', title: 'Neue Klasse anlegen', onClick: () => this.newClassDialog() }, 'Neue Klasse…'),
              this.btnCompile = h('button', { class: 'wg-btn primary wide', title: 'Alle Klassen kompilieren (Strg+K)', onClick: () => this.compile() }, 'Kompilieren'),
              this.btnTests = h('button', { class: 'wg-btn wide', title: 'Unit-Tests ausführen (Phase 3)', disabled: true, style: { display: 'none' } }, 'Tests ausführen'),
              this.compileStatus = h('div', { class: 'wg-compile-status' }, ''),
              h('span', { class: 'wg-spacer' }),
              h('div', { class: 'bj-legend' }, h('div', null, h('span', { class: 'bj-leg-line solid' }), ' erbt von'), h('div', null, h('span', { class: 'bj-leg-line dashed-tri' }), ' implementiert'), h('div', null, h('span', { class: 'bj-leg-line dashed' }), ' benutzt'))),
            h('div', { class: 'bj-diagram-area' }, this.diagramScroll = h('div', { class: 'bj-diagram-scroll' }))),
          this.benchHost = h('div', { class: 'bj-bench-host' })));
    }
    async init() {
      await super.init();
    }
    buildLayout() {
      super.buildLayout();
      this.diagram = new WG.ClassDiagram(this.diagramScroll, this);
      this.bench = new WG.ObjectBench(this.benchHost, this);
    }
    renderDiagram() { if (this.diagram) this.diagram.render(); }
    onFileDirty() { this.renderDiagram(); }
    updateControls() { }
    projectLoaded() { if (this.bench) this.bench.clear(); }
    async afterCompileSuccess() { this.bench.clear(); }
    // wie BlueJ: neue VM = Objektleiste leer und statische Attribute wieder auf Anfangswerten (Greenfoot behält die Klassen,
    // weil die Welt ihre Objekte weiterhin nutzt; dort setzt erst Kompilieren die statischen Attribute zurück).
    // Auch ein Aufruf von main(String[]) startet in BlueJ mit frischen statischen Attributen.
    resetVM(reason) { super.resetVM(reason); if (this.bench) this.bench.clear(); this.reloadClasses(); }
    get freshStaticsForMain() { return true; }
    resolveObjectRef(text) { const e = this.bench.find(text); return e ? e.obj : undefined; }
    objectRefName(v) { return this.bench.nameOf(v); }
    helpMenuItems() {
      return [
        // Einführung für SuS (tutorial/, Quellen: tools/tutorials/) – eigener Tab: das Arbeitsblatt-Fenster schließt beim Projektwechsel,
        // das Tutorial lässt aber Projekte wechseln, anlegen und importieren
        { label: '📘 Einführung (Tutorial)', action: () => window.open('tutorial/W9K-Classes.html', '_blank', 'noopener') },
        '-',
        { label: 'Bedienung', action: () => ui.alert('Bedienung', h('div', { class: 'wg-msg' }, h('p', null, h('b', null, 'Klassen'), ': Klick auf einen Klassenkasten öffnet das Menü (Konstruktoren, statische Methoden, Editor …), Doppelklick den Editor. Kästen lassen sich mit der Maus verschieben.'), h('p', null, h('b', null, 'Objekte'), ': „new …“ erzeugt ein Objekt und legt es auf die Objektleiste unten. Rechtsklick auf ein Objekt zeigt seine Methoden; Doppelklick inspiziert es.'), h('p', null, h('b', null, 'Parameter'), ': Zahlen, true/false, "Text", \'z\' oder der Name eines Objekts der Objektleiste.'), h('p', null, h('b', null, 'Ergebnisse'), ' erscheinen in einem Dialog; Objekte können von dort auf die Leiste gelegt werden.'))) },
        { label: 'Java-Bibliothek (Übersicht)', action: () => this.showApiDoc('String', ['String', 'Math', 'Integer', 'Double', 'Character', 'ArrayList', 'HashMap', 'HashSet', 'Random', 'StringBuilder', 'System', 'Arrays', 'Collections'], 'java.', 'Java-Bibliothek (Teilmenge)') },
        { label: 'Swing/AWT (Übersicht)', action: () => this.showApiDoc('JFrame', ['JFrame', 'JPanel', 'JComponent', 'Component', 'Container', 'JLabel', 'JButton', 'JCheckBox', 'JRadioButton', 'ButtonGroup', 'JTextField', 'JTextArea', 'JComboBox', 'JList', 'DefaultListModel', 'JScrollPane', 'JSlider', 'JProgressBar', 'JOptionPane', 'FlowLayout', 'BorderLayout', 'GridLayout', 'BorderFactory', 'ImageIcon', 'Graphics', 'Graphics2D', 'Color', 'Font', 'Dimension', 'Point', 'Rectangle', 'Ellipse2D.Double', 'ActionEvent', 'ActionListener', 'ChangeListener', 'Toolkit'], '', 'Swing/AWT (Teilmenge)') },
      ];
    }
    aboutDialog() {
      ui.alert('Über W9K Classes', h('div', null,
        this.versionBox(),
        this.maintainerBox(),
        h('p', null, 'W9K Classes (früher „WebBlueJ“) ist ein Web-Nachbau von BlueJ (k-pet-group/BlueJ-Greenfoot, Version 6.0.1) mit demselben Kern wie W9K Worlds: Java-Code wird vollständig im Browser kompiliert (nach JavaScript übersetzt) und ausgeführt – ohne Server, ohne externe Dienste.'),
        h('p', null, 'Projekte werden lokal im Browser (IndexedDB) gespeichert und können als BlueJ-kompatible ZIP-Dateien (package.bluej) exportiert und importiert werden.'),
        h('p', null, 'Lizenz: GNU GPL Version 3 oder später, mit Classpath Exception – eigene Programme müssen nicht unter der GPL stehen. Enthält CodeMirror 5 (MIT), JSZip (MIT) und PDF.js (Apache 2.0).'),
        h('p', { class: 'wg-small' }, 'Unabhängiges Projekt von W9K – nicht verbunden mit dem BlueJ-Team oder King\'s College London; „BlueJ“ wird nur beschreibend genannt. Kostenlos und ohne Gewähr.'),
        h('p', { class: 'wg-small' }, 'Enthalten: Swing/AWT-Teilmenge (JFrame, JPanel mit paint, JLabel, JButton, JTextField, … als Fenster in der Seite). Nicht enthalten: Debugger, Unit-Tests und Code Pad (in Arbeit), Pakete, Kotlin, Teamwork.')));
    }
    toolsMenu(anchor) {
      ui.showMenu([
        { label: 'Kompilieren', hint: 'Strg+K', action: () => this.compile() },
        { label: 'Objektleiste leeren', action: () => this.bench.clear(), disabled: !this.bench.objects.length },
        { label: 'Java-VM zurücksetzen', hint: 'Fenster schließen, Objekte entfernen', action: () => this.resetVM('Java-VM zurückgesetzt') },
        this.strictImportsMenuItem(),
        '-',
        { label: 'Klassen automatisch anordnen', action: () => this.autoLayout() },
        { label: (this.project && this.project.props['package.showUses'] !== 'false' ? '✓ ' : '') + '„benutzt“-Pfeile anzeigen', action: () => { this.project.props['package.showUses'] = this.project.props['package.showUses'] === 'false' ? 'true' : 'false'; this.scheduleSave(); this.renderDiagram(); } },
        { label: (this.diagram.arrowStyle === 'bluej' ? '✓ ' : '') + 'Pfeile rechtwinklig (wie BlueJ)', action: () => this.diagram.setArrowStyle('bluej') },
        { label: (this.diagram.arrowStyle === 'direkt' ? '✓ ' : '') + 'Pfeile direkt (schräg)', action: () => this.diagram.setArrowStyle('direkt') },
      ], 0, 0, anchor);
    }
    autoLayout() {
      for (const n of this.project.classNames()) this.diagram.removeTarget(n);
      // Oberklassen oben, Unterklassen darunter
      const names = this.project.classNames().sort(); const meta = this.meta || {};
      const depth = n => { let d = 0, c = n; while (c && meta[c] && meta[c].superName && names.includes(meta[c].superName) && d < 10) { c = meta[c].superName; d++; } return d; };
      const rows = {}; for (const n of names) (rows[depth(n)] = rows[depth(n)] || []).push(n);
      Object.keys(rows).sort().forEach(r => rows[r].forEach((n, i) => this.diagram.setPos(n, { x: 60 + i * 150, y: 40 + r * 110, w: Math.max(90, Math.ceil(this.diagram.textWidth(n) + 28)), h: 50 })));
      this.renderDiagram();
    }

    // ------------------------------------------------------------ Klassenmenü
    classMenu(name, x, y) {
      const meta = this.meta && this.meta[name];
      const items = [{ header: name + (meta ? (meta.isInterface ? ' (Interface)' : meta.isEnum ? ' (Enum)' : meta.isAbstract ? ' (abstrakt)' : '') : ' (nicht kompiliert)') }];
      if (meta && !meta.isAbstract && !meta.isInterface && !meta.isEnum) {
        for (const c of meta.ctors.filter(c => c.access !== 'private')) items.push({ label: `new ${name}(${c.params.map((p, i) => p + (c.paramNames[i] ? ' ' + c.paramNames[i] : '')).join(', ')})`, action: () => this.newInstance(meta, c) });
        items.push('-');
      }
      if (meta && meta.isEnum && meta.enumConstants.length) { items.push({ label: 'Konstanten', sub: meta.enumConstants.map(k => ({ label: `${name}.${k}`, action: () => this.bench.add(this.bench.uniqueName(k.toLowerCase()), this.classes[name][k], meta) })) }, '-'); }
      const st = this.staticMethodItems(name, meta); if (st.length) { items.push(...st, '-'); }
      items.push(...this.classMenuCommonItems(name, meta));
      ui.showMenu(items, x, y);
    }
    diagramMenu(x, y) {
      ui.showMenu([{ label: 'Neue Klasse…', action: () => this.newClassDialog() }, { label: 'Kompilieren', action: () => this.compile() }, '-', { label: 'Klassen automatisch anordnen', action: () => this.autoLayout() }, { label: 'README bearbeiten…', action: () => this.editReadme() }, '-',
        { label: ((this.diagram.zoom || 'auto') === 'auto' ? '✓ ' : '') + 'Diagramm einpassen (automatisch verkleinern)', action: () => this.diagram.setZoom('auto') },
        { label: 'Vergrößern', hint: 'Strg + Rad', action: () => this.diagram.zoomStep(1) }, { label: 'Verkleinern', hint: 'Strg + Rad', action: () => this.diagram.zoomStep(-1) }, { label: '100 %', action: () => this.diagram.setZoom(1) }], x, y);
    }
    async newInstance(meta, ctor) {
      if (!this.classes) return;
      const cls = meta.simpleName || meta.name;
      // Dialog: Objektname + Parameter (wie BlueJ)
      const nameInp = h('input', { type: 'text', class: 'wg-input', value: this.bench.uniqueName(cls) });
      const inputs = ctor.params.map(t => h('input', { type: 'text', class: 'wg-input', placeholder: t, 'data-type': t }));
      const err = h('div', { class: 'wg-error-text' });
      const body = h('div', null,
        h('div', { class: 'bj-sig' }, `new ${cls}(${ctor.params.map((p, i) => p + ' ' + (ctor.paramNames[i] || '')).join(', ')})`),
        h('label', { class: 'wg-label' }, 'Name der Instanz'), nameInp,
        ctor.params.length ? h('div', { class: 'wg-label', style: { marginTop: '12px' } }, 'Parameter') : null,
        ...ctor.params.map((t, i) => h('div', { class: 'wg-param-row' }, h('label', { class: 'wg-label' }, `${t} ${ctor.paramNames[i] || ''}`), inputs[i])), err);
      const r = await ui.dialog({ title: 'Objekt erzeugen', width: '440px', body, buttons: [{ label: 'Abbrechen', cancel: true }, { label: 'OK', primary: true, action: () => { const n = nameInp.value.trim(); const m = this.bench.validName(n); if (m) { err.textContent = m; return false; } try { return { name: n, args: inputs.map(inp => this.parseValue(inp.value, inp.dataset.type)) }; } catch (e) { err.textContent = e.message; return false; } } }] });
      if (!r) return;
      rt.$resetHang();
      let obj;
      try { obj = new this.classes[meta.name](ctor.index, ...r.args); rt.$flushOut(); obj.$ctorArgs = r.args.map((a, i) => this.javaLiteral(a, ctor.params[i])); }
      catch (e) { rt.$flushOut(); this.reportRuntimeError(rt.$wrap(e), this.runner.mapStack(e), 'im Konstruktor von ' + cls); return; }
      this.bench.add(r.name, obj, meta);
    }

    // ------------------------------------------------------------ Methodenergebnis
    showInvokeResult(label, value) {
      super.showInvokeResult(label, value);
      if (value === null || value === undefined || typeof value !== 'object' || value instanceof rt.Box) {
        ui.dialog({ title: 'Methodenergebnis', body: h('div', null, h('div', { class: 'bj-sig' }, label.text), h('div', { class: 'bj-result' }, h('span', { class: 'bj-result-type' }, label.ret + ' '), h('span', { class: 'bj-result-val' }, this.formatValue(value, label.ret)))), buttons: [{ label: 'Schließen', primary: true }] });
        return;
      }
      const meta = value.constructor && value.constructor.$meta;
      const cls = rt.$className(rt.$getClass(value));
      const isColl = value instanceof rt.ArrayList || value instanceof rt.HashMap || value instanceof rt.HashSet || Array.isArray(value);
      const buttons = [{ label: 'Schließen', cancel: true }];
      if (meta) buttons.unshift({ label: 'Auf Objektleiste legen', action: () => { this.bench.add(this.bench.uniqueName(cls), value, meta); } });
      buttons.unshift({ label: 'Inspizieren', primary: true, action: () => { if (meta) this.inspect(value, meta, cls); else if (isColl) this.inspectCollection(value, label.text); else ui.alert(cls, this.formatValue(value, label.ret)); return false; } });
      ui.dialog({ title: 'Methodenergebnis', body: h('div', null, h('div', { class: 'bj-sig' }, label.text), h('div', { class: 'bj-result' }, h('span', { class: 'bj-result-type' }, label.ret + ' '), h('span', { class: 'bj-result-val' }, this.formatValue(value, label.ret)))), buttons });
    }

    // ------------------------------------------------------------ Neue Klasse
    async newClassDialog(superName) {
      const names = this.project.classNames();
      const nameInp = h('input', { type: 'text', class: 'wg-input', placeholder: 'z. B. Konto' });
      const kinds = [['stdclass', 'Klasse'], ['abstractclass', 'Abstrakte Klasse'], ['interface', 'Interface'], ['enum', 'Enum (Aufzählung)'], ['record', 'Record'], ['mainclass', 'Klasse mit main-Methode'], ['unittest', 'Unit-Test (JUnit 5)']];
      const kindSel = h('select', { class: 'wg-input' }, kinds.map(([v, l]) => h('option', { value: v }, l)));
      const supSel = h('select', { class: 'wg-input' }, h('option', { value: 'Object' }, '(keine)'), names.map(s => h('option', { value: s, selected: s === superName }, s)));
      const supRow = h('div', null, h('label', { class: 'wg-label' }, 'Oberklasse (erbt von)'), supSel);
      kindSel.addEventListener('change', () => { supRow.style.display = ['stdclass', 'abstractclass'].includes(kindSel.value) ? '' : 'none'; });
      const err = h('div', { class: 'wg-error-text' });
      const r = await ui.dialog({
        title: 'Neue Klasse', width: '440px',
        body: h('div', null, h('label', { class: 'wg-label' }, 'Klassenname'), nameInp, h('label', { class: 'wg-label' }, 'Typ'), kindSel, supRow, err),
        buttons: [{ label: 'Abbrechen', cancel: true }, { label: 'OK', primary: true, action: () => { const n = nameInp.value.trim(); const m = this.validClassName(n); if (m) { err.textContent = m; return false; } return { name: n, kind: kindSel.value, sup: supSel.value }; } }],
      });
      if (!r) return;
      const src = T[r.kind](r.name, ['stdclass', 'abstractclass'].includes(r.kind) ? r.sup : null);
      await this.addClassFile(r.name, src, r.sup !== 'Object' && ['stdclass', 'abstractclass'].includes(r.kind) ? r.sup : null);
    }
    async removeClass(name) { await super.removeClass(name); if (!this.project.files[name + '.java']) { this.diagram.removeTarget(name); this.renderDiagram(); } }
  }
  WG.BlueJApp = BlueJApp;
})();
