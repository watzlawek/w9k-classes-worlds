/* W9K Worlds – Quelltext-Editor (CodeMirror 5) mit Datei-Tabs und Fehlermarkierungen */
(function () {
  'use strict';
  const { h } = WG.ui;

  /** Kompilierstand an einem Kompilieren-Knopf (Editor-Leiste, Klassenbereich): dirty | busy | ok | error.
   *  Gefüllt = noch kompilieren; grün umrandet ✓ = kompiliert; rot ✗ = Fehler. Der ursprüngliche Text und die
   *  übrigen Klassen des Knopfs (z. B. „wide“) bleiben erhalten; Tooltip = voller Statustext. */
  WG.compileButtonState = function (b, state, text) {
    if (!b) return;
    if (b.dataset.base === undefined) { b.dataset.mini = b.classList.contains('wg-compile-mini') ? '1' : ''; b.dataset.base = b.textContent; b.dataset.tip = b.title || 'Kompilieren (Strg+K)'; b.dataset.cls = b.className.replace(/\b(primary|ok|error|flash|wg-compile-btn)(?![\w-])/g, '').replace(/\s+/g, ' ').trim(); }
    const label = (b.dataset.mini ? { busy: '…', ok: '✓', error: '✗' } : { busy: '… Kompiliere', ok: '✓ Kompiliert', error: '✗ ' + (/^\d+ Fehler$/.test(text || '') ? text : 'Fehler') })[state] || b.dataset.base;
    const changed = b.dataset.state !== state; b.dataset.state = state;
    b.className = b.dataset.cls + ' wg-compile-btn' + (state === 'ok' || state === 'error' ? ' ' + state : ' primary');
    b.textContent = label;
    b.title = (text ? text + ' – ' : '') + b.dataset.tip;
    if (changed && (state === 'ok' || state === 'error')) { b.classList.remove('flash'); void b.offsetWidth; b.classList.add('flash'); }
  };

  class Editor {
    constructor(container, app) {
      this.app = app; this.container = container;
      this.tabs = new Map(); // file -> {doc, tabEl, errors:[]}
      this.current = null;
      this.el = h('div', { class: 'wg-editor' },
        this.tabBar = h('div', { class: 'wg-tabs' }),
        this.toolbar = h('div', { class: 'wg-editor-toolbar' },
          this.compileBtn = h('button', { class: 'wg-btn primary wg-compile-btn', title: 'Kompilieren (Strg+K)', onClick: () => app.compile() }, '⚙ Kompilieren'),
          h('button', { class: 'wg-btn', title: 'Rückgängig (Strg+Z)', onClick: () => this.cm.undo() }, '↶'),
          h('button', { class: 'wg-btn', title: 'Wiederholen (Strg+Y)', onClick: () => this.cm.redo() }, '↷'),
          h('button', { class: 'wg-btn', title: 'Auto-Layout: ganzen Quelltext sauber einrücken wie in BlueJ (Strg+Shift+I)', onClick: () => this.autoIndent() }, '≣ Auto-Layout'),
          h('button', { class: 'wg-btn', title: 'Suchen', onClick: () => this.find() }, '🔍 Suchen'),
          h('span', { class: 'wg-spacer' }),
          this.posLabel = h('span', { class: 'wg-editor-pos' }, ''),
          h('span', { class: 'wg-fontctl', title: 'Schriftgröße nur im Editor (Strg + / Strg − / Strg 0, Strg + Mausrad)' },
            h('button', { class: 'wg-btn wg-fontbtn', title: 'Editor-Schrift kleiner (Strg −)', onClick: () => this.zoomFont(-1) }, 'A−'),
            this.fontLbl = h('button', { class: 'wg-btn wg-fontsize', title: 'Editor-Schrift auf Standard (Strg 0)', onClick: () => this.setFontSize(null) }, ''),
            h('button', { class: 'wg-btn wg-fontbtn', title: 'Editor-Schrift größer (Strg +)', onClick: () => this.zoomFont(1) }, 'A+')),
          this.kbBtn = h('button', { class: 'wg-btn', title: 'Code-Tastenleiste ein-/ausblenden (Tab, Klammern, Sonderzeichen – für iPad und Bildschirmtastaturen)', onClick: () => this.setKeyBar(!this.keyBarOn) }, '⌨ Tasten'),
          this.docBtn = h('button', { class: 'wg-btn', title: 'Zwischen Quelltext und Dokumentation (Javadoc) umschalten', onClick: () => this.setDocMode(!this.docMode) }, '📄 Dokumentation'),
          this.splitBtn = h('button', { class: 'wg-btn', title: 'Splitscreen: Editor und Welt nebeneinander', onClick: () => app.toggleSplitScreen() }, '◫ Split'),
          h('button', { class: 'wg-btn', title: 'Editor schließen (Esc)', onClick: () => app.closeEditor() }, '✕')),
        this.keyBar = this.buildKeyBar(),
        this.cmHost = h('div', { class: 'wg-cm-host' }),
        this.docHost = h('div', { class: 'wg-doc-host', style: { display: 'none' } }),
        this.errorBar = h('div', { class: 'wg-editor-errors', style: { display: 'none' } }));
      container.appendChild(this.el);
      this.cm = CodeMirror(this.cmHost, {
        mode: (WG.colors && WG.colors.MODE) || 'text/x-java', lineNumbers: true, indentUnit: 4, tabSize: 4, indentWithTabs: false, matchBrackets: true, autoCloseBrackets: true, styleActiveLine: true,
        gutters: ['CodeMirror-linenumbers', 'wg-gutter'], lineWrapping: false, viewportMargin: 50,
        extraKeys: {
          'Ctrl-K': () => app.compile(), 'Cmd-K': () => app.compile(),
          'Ctrl-/': 'toggleComment', 'Cmd-/': 'toggleComment',
          'Shift-Ctrl-I': () => this.autoIndent(), 'Shift-Cmd-I': () => this.autoIndent(),
          'Ctrl-Space': () => this.complete(),
          'Ctrl-S': () => { app.saveProject(); WG.ui.toast('Gespeichert'); }, 'Cmd-S': () => { app.saveProject(); WG.ui.toast('Gespeichert'); },
          'Tab': cm => { if (cm.somethingSelected()) cm.indentSelection('add'); else cm.execCommand('insertSoftTab'); }, // Leerzeichen bis zum nächsten Tabstopp
          'Shift-Tab': cm => cm.indentSelection('subtract'),
          'Esc': () => app.closeEditor(),
        },
      });
      this.cm.on('change', (cm, ch) => { if (!this.current || ch.origin === 'setValue') return; const t = this.tabs.get(this.current); this.app.project.files[this.current] = cm.getValue(); this.app.markDirty(this.current); this.clearErrorsSoon(this.current); this.app.scheduleSave(); });
      this.cm.on('cursorActivity', cm => { const c = cm.getCursor(); this.posLabel.textContent = `Zeile ${c.line + 1}, Spalte ${c.ch + 1}`; });
      this.cm.on('inputRead', (cm, ch) => { if (ch.text[0] === '.' && !cm.state.completionActive) this.complete(true); });
      // iPad/macOS ersetzen " und ' beim Tippen oft durch typografische Anführungszeichen („Smart Punctuation“)
      // – im Code sind das Compilerfehler, daher beim Tippen gerade Zeichen einsetzen (nicht in Kommentaren)
      const SMART = /[\u201C\u201D\u201E\u201F\u2018\u2019\u201A\u201B]/;
      this.cm.on('beforeChange', (cm, ch) => {
        if (ch.origin !== '+input' || !ch.update || !ch.text.some(l => SMART.test(l))) return;
        const tt = cm.getTokenTypeAt(ch.from) || ''; if (/comment/.test(tt)) return; // auch in Strings: sonst endet "Text“ nie (Einfügen bleibt unverändert)
        ch.update(ch.from, ch.to, ch.text.map(l => l.replace(/[\u201C\u201D\u201E\u201F]/g, '"').replace(/[\u2018\u2019\u201A\u201B]/g, "'")));
      });
      // Farbige Blöcke wie in BlueJ (abschaltbar, Standard: an)
      this.scopeLayer = WG.scopes ? new WG.scopes.ScopeLayer(this.cm) : null;
      let sc = null; try { sc = localStorage.getItem('wg.scopes'); } catch (e) { }
      this.setScopes(sc !== '0', true);
      // Schriftgröße nur im Editor (wie BlueJ: Strg + / Strg −); Browser-Zoom bleibt außerhalb des Editors erhalten
      let fs = null; try { fs = parseFloat(localStorage.getItem('wg.editor.font')); } catch (e) { }
      this.setFontSize(fs, true);
      this.el.addEventListener('keydown', e => {
        if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
        const k = e.key, c = e.code;
        const d = (k === '+' || k === '=' || c === 'NumpadAdd') ? 1 : (k === '-' || k === '_' || c === 'NumpadSubtract') ? -1 : (k === '0' || c === 'Numpad0') ? 0 : null;
        if (d === null) return;
        e.preventDefault(); e.stopPropagation();
        if (d) this.zoomFont(d); else this.setFontSize(null);
      }, true);
      let wheelT = 0;
      this.cmHost.addEventListener('wheel', e => {
        if (!e.ctrlKey && !e.metaKey) return; // Strg + Mausrad, auch Pinch-Geste auf dem Mac-Trackpad
        e.preventDefault();
        const now = Date.now(); if (now - wheelT < 90) return; wheelT = now;
        if (e.deltaY) this.zoomFont(e.deltaY < 0 ? 1 : -1);
      }, { passive: false });
      let kb = null; try { kb = localStorage.getItem('wg.keybar'); } catch (e) { }
      this.setKeyBar(kb === null ? !!(window.matchMedia && window.matchMedia('(hover: none), (pointer: coarse)').matches) : kb === '1', true);
    }
    open(file, line, col) {
      if (!this.tabs.has(file)) {
        const doc = CodeMirror.Doc(this.app.project.files[file] || '', (WG.colors && WG.colors.MODE) || 'text/x-java');
        const tabEl = h('div', { class: 'wg-tab', onClick: () => this.open(file) }, h('span', { class: 'wg-tab-label' }, file), h('span', { class: 'wg-tab-close', title: 'Tab schließen', onClick: e => { e.stopPropagation(); this.close(file); } }, '×'));
        this.tabBar.appendChild(tabEl);
        this.tabs.set(file, { doc, tabEl, errors: [] });
      }
      const t = this.tabs.get(file);
      if (this.current !== file) {
        for (const [f, tt] of this.tabs) tt.tabEl.classList.toggle('active', f === file);
        this.cm.swapDoc(t.doc); this.current = file;
      }
      this.showErrors(file);
      if (line && this.docMode) this.setDocMode(false);
      if (this.docMode) this.renderDoc();
      if (line) { const pos = { line: Math.max(0, line - 1), ch: Math.max(0, (col || 1) - 1) }; this.cm.setCursor(pos); this.cm.scrollIntoView(pos, 120); }
      setTimeout(() => { this.cm.refresh(); this.cm.focus(); }, 0);
    }
    close(file) {
      const t = this.tabs.get(file); if (!t) return;
      t.tabEl.remove(); this.tabs.delete(file);
      if (this.current === file) { this.current = null; const next = [...this.tabs.keys()].pop(); if (next) this.open(next); else { this.cm.swapDoc(CodeMirror.Doc('', 'text/x-java')); this.app.closeEditor(); } }
    }
    // ---- Dokumentationsansicht (Javadoc) ----
    setDocMode(on) {
      this.docMode = !!on;
      this.cmHost.style.display = on ? 'none' : ''; this.docHost.style.display = on ? '' : 'none';
      this.docBtn.textContent = on ? '✎ Quelltext' : '📄 Dokumentation'; this.docBtn.classList.toggle('active', !!on);
      this.el.classList.toggle('docmode', !!on);
      if (on) this.renderDoc(); else setTimeout(() => { this.cm.refresh(); this.cm.focus(); }, 0);
    }
    renderDoc() {
      if (!this.current || !WG.javadoc) return;
      const src = this.app.project.files[this.current] || '';
      this.docHost.innerHTML = '';
      const bar = h('div', { class: 'wg-doc-bar' },
        h('span', { class: 'wg-doc-title' }, 'Dokumentation: ' + this.current.replace(/\.java$/, '')),
        h('span', { class: 'wg-spacer' }),
        h('label', { class: 'wg-doc-opt' }, h('input', { type: 'checkbox', checked: !!this.docShowPrivate, onChange: e => { this.docShowPrivate = e.target.checked; this.renderDoc(); } }), ' private Mitglieder anzeigen'));
      this.docHost.appendChild(bar);
      const page = WG.javadoc.render(this.app, this.current, src, { showPrivate: this.docShowPrivate, onJump: line => { this.setDocMode(false); if (line) { const pos = { line: Math.max(0, line - 1), ch: 0 }; this.cm.setCursor(pos); this.cm.scrollIntoView(pos, 120); } } });
      this.docHost.appendChild(page);
    }
    reloadFile(file) { const t = this.tabs.get(file); if (t && t.doc.getValue() !== this.app.project.files[file]) t.doc.setValue(this.app.project.files[file]); }
    renameFile(oldF, newF) { const t = this.tabs.get(oldF); if (!t) return; this.tabs.delete(oldF); this.tabs.set(newF, t); t.tabEl.querySelector('.wg-tab-label').textContent = newF; if (this.current === oldF) this.current = newF; }
    /** Auto-Layout wie in BlueJ/Greenfoot: ganze Datei neu einrücken (siehe autolayout.js). Nur Leerraum am Zeilenanfang/-ende
     *  wird geändert – Cursor, Markierungen und Rückgängig (ein Schritt) bleiben erhalten. */
    autoIndent() {
      const cm = this.cm; if (!this.current) return;
      const old = cm.getValue().split('\n'); const neu = WG.autoLayout.layout(old.map(l => l.replace(/\r$/, '')));
      let n = 0;
      cm.operation(() => {
        for (let i = old.length - 1; i >= 0; i--) {
          const o = old[i].replace(/\r$/, ''), w = neu[i]; if (o === w) continue;
          const oLead = o.match(/^\s*/)[0].length, oBody = o.trim(), wLead = w.match(/^\s*/)[0];
          if (oBody !== w.trim()) continue; // Sicherheitsnetz: nur Leerraum ändern
          if (!oBody) { cm.replaceRange('', { line: i, ch: 0 }, { line: i, ch: o.length }, '+autolayout'); n++; continue; }
          const oEnd = oLead + oBody.length;
          if (oEnd < o.length) cm.replaceRange('', { line: i, ch: oEnd }, { line: i, ch: o.length }, '+autolayout');
          if (o.slice(0, oLead) !== wLead) cm.replaceRange(wLead, { line: i, ch: 0 }, { line: i, ch: oLead }, '+autolayout');
          n++;
        }
      });
      WG.ui.toast(n ? `Auto-Layout: ${n} Zeile${n === 1 ? '' : 'n'} angepasst` : 'Auto-Layout: alles schon sauber eingerückt');
      cm.focus();
    }
    /** Schriftgröße des Editors in px (null = Standard); gespeichert pro Gerät */
    setFontSize(px, silent) {
      const D = Editor.FONT_DEFAULT;
      px = px && isFinite(px) ? Math.max(Editor.FONT_STEPS[0], Math.min(Editor.FONT_STEPS[Editor.FONT_STEPS.length - 1], px)) : D;
      this.fontSize = px;
      this.el.style.setProperty('--editor-font', px + 'px');
      this.fontLbl.textContent = (Math.round(px * 10) / 10).toString().replace('.', ',') + ' px';
      this.fontLbl.classList.toggle('changed', px !== D);
      if (!silent) { try { if (px === D) localStorage.removeItem('wg.editor.font'); else localStorage.setItem('wg.editor.font', String(px)); } catch (e) { } }
      if (this.cm) { this.cm.refresh(); }
    }
    zoomFont(dir) {
      const S = Editor.FONT_STEPS, cur = this.fontSize || Editor.FONT_DEFAULT;
      const next = dir > 0 ? S.find(x => x > cur + 0.01) : [...S].reverse().find(x => x < cur - 0.01);
      if (next === undefined) { WG.ui.toast(dir > 0 ? 'Größte Schrift erreicht' : 'Kleinste Schrift erreicht'); return; }
      this.setFontSize(next);
    }
    setScopes(on, silent) {
      this.scopesOn = !!on; if (this.scopeLayer) this.scopeLayer.setEnabled(on);
      if (!silent) { try { localStorage.setItem('wg.scopes', on ? '1' : '0'); } catch (e) { } }
    }
    // ---- Code-Tastenleiste (iPad / Bildschirmtastatur) ----
    setKeyBar(on, silent) {
      this.keyBarOn = !!on; this.keyBar.style.display = on ? '' : 'none'; this.kbBtn.classList.toggle('active', !!on);
      if (!silent) { try { localStorage.setItem('wg.keybar', on ? '1' : '0'); } catch (e) { } if (this.cm && this.current) setTimeout(() => this.cm.focus(), 0); }
      if (this.cm) this.cm.refresh();
      if (on && this.keyBarEdge) setTimeout(this.keyBarEdge, 0);
    }
    /** Zeichen so einfügen, als wäre es getippt (inkl. automatischem Klammerschließen von CodeMirror) */
    typeChar(ch) {
      const cm = this.cm;
      for (const km of cm.state.keyMaps || []) { const f = km["'" + ch + "'"]; if (typeof f === 'function' && f(cm) !== CodeMirror.Pass) return; }
      cm.replaceSelection(ch, 'end', '+input');
    }
    /** Vorlage einfügen: Zeilen mit Einrückung der aktuellen Zeile; „|“ markiert die Cursorposition */
    insertSnippet(text) {
      const cm = this.cm; const cur = cm.getCursor(); const line = cm.getLine(cur.line);
      const ind = line.match(/^\s*/)[0]; const blank = !line.trim();
      const lines = text.split('\n').map((l, i) => (i === 0 && !blank ? '' : ind) + l);
      let s = lines.join('\n'); const at = s.indexOf('|'); s = s.replace('|', '');
      const from = blank ? { line: cur.line, ch: 0 } : cur, to = blank ? { line: cur.line, ch: line.length } : cur;
      cm.replaceRange(s, from, to, '+input');
      cm.setCursor(cm.posFromIndex(cm.indexFromPos(from) + at)); cm.focus();
    }
    buildKeyBar() {
      const SNIPPETS = [
        ['if', 'if (|)\n{\n    \n}'], ['if … else', 'if (|)\n{\n    \n}\nelse\n{\n    \n}'], ['else', 'else\n{\n    |\n}'],
        ['while', 'while (|)\n{\n    \n}'], ['for', 'for (int i = 0; i < |; i++)\n{\n    \n}'], ['for-each', 'for (|Typ element : liste)\n{\n    \n}'],
        ['do … while', 'do\n{\n    |\n}\nwhile ();'], ['switch', 'switch (|)\n{\n    case 1:\n        \n        break;\n    default:\n        \n}'],
        ['Methode', '/**\n * Beschreibung\n */\npublic void |name()\n{\n    \n}'], ['System.out.println', 'System.out.println(|);'],
        ['Kommentar /** */', '/**\n * |\n */'],
      ];
      const repeatable = new Set(['left', 'right', 'up', 'down', 'tab', 'bs']);
      const act = {
        tab: cm => { if (cm.somethingSelected()) cm.indentSelection('add'); else cm.execCommand('insertSoftTab'); },
        untab: cm => cm.indentSelection('subtract'),
        left: cm => cm.execCommand('goCharLeft'), right: cm => cm.execCommand('goCharRight'),
        up: cm => cm.execCommand('goLineUp'), down: cm => cm.execCommand('goLineDown'),
        home: cm => cm.execCommand('goLineStartSmart'), end: cm => cm.execCommand('goLineEnd'),
        bs: cm => cm.execCommand('delCharBefore'),
        comment: cm => cm.execCommand('toggleComment'),
        complete: () => this.complete(),
        layout: () => this.autoIndent(),
        snippets: (cm, btn) => { const r = btn.getBoundingClientRect(); WG.ui.showMenu([{ header: 'Vorlage einfügen' }, ...SNIPPETS.map(([l, t]) => ({ label: l, action: () => this.insertSnippet(t) }))], r.left, r.bottom + 2); },
      };
      const key = (label, what, title, cls, sub) => {
        const b = h('button', { class: 'wg-key' + (cls ? ' ' + cls : '') + (sub ? ' two' : ''), title: title || label, 'data-key': what, tabindex: '-1', 'aria-label': title || label }, sub ? [h('span', { class: 'wg-key-main' }, label), h('span', { class: 'wg-key-sub' }, sub)] : label);
        // Auslösen erst beim Loslassen (Wischen über die Leiste scrollt sie nur seitlich); gedrückt halten wiederholt
        // Pfeil-/Tab-Tasten. preventDefault bei pointerdown: der Editor behält den Fokus, die Bildschirmtastatur bleibt offen.
        let timer = null, armed = false, repeated = false, x0 = 0;
        const stop = () => { clearTimeout(timer); clearInterval(timer); timer = null; };
        const fire = () => { if (!this.current || this.docMode) return; if (what !== 'snippets') this.cm.focus(); if (act[what]) act[what](this.cm, b); else this.typeChar(what); };
        b.addEventListener('pointerdown', e => {
          e.preventDefault(); armed = true; repeated = false; x0 = e.clientX; b.classList.add('down');
          if (repeatable.has(what)) timer = setTimeout(() => { repeated = true; fire(); timer = setInterval(fire, 70); }, 420);
        });
        b.addEventListener('pointermove', e => { if (armed && Math.abs(e.clientX - x0) > 10) { armed = false; stop(); b.classList.remove('down'); } });
        b.addEventListener('pointerup', e => { e.preventDefault(); stop(); b.classList.remove('down'); if (armed && !repeated) fire(); armed = false; });
        for (const ev of ['pointerleave', 'pointercancel']) b.addEventListener(ev, () => { stop(); armed = false; b.classList.remove('down'); });
        b.addEventListener('mousedown', e => e.preventDefault());
        b.addEventListener('click', e => e.preventDefault());
        return b;
      };
      // Jede Gruppe mit sichtbarer Überschrift (Tooltips gibt es auf dem iPad nicht)
      const grp = (caption, ...keys) => h('div', { class: 'wg-keygrp' }, h('div', { class: 'wg-keycap' }, caption), h('div', { class: 'wg-keyrow' }, ...keys));
      const bar = h('div', { class: 'wg-keybar', role: 'toolbar', 'aria-label': 'Code-Tasten' },
        grp('Einrücken', key('⇥', 'tab', 'Einrücken (Tab)', '', 'Tab'), key('⇤', 'untab', 'Ausrücken (Shift+Tab)', '', 'aus')),
        grp('Klammern', ...'{}()[]'.split('').map(c => key(c, c)), key(';', ';', 'Semikolon')),
        grp('Zeichen', ...['"', "'", '=', '<', '>', '+', '-', '*', '/', '!', '&', '|', '.', ',', ':', '?', '_', '%', '\\'].map(c => key(c, c))),
        grp('Cursor', key('←', 'left', 'Cursor nach links'), key('↑', 'up', 'Cursor nach oben'), key('↓', 'down', 'Cursor nach unten'), key('→', 'right', 'Cursor nach rechts'), key('⇱', 'home', 'Zeilenanfang', '', 'Anfang'), key('⇲', 'end', 'Zeilenende', '', 'Ende')),
        grp('Hilfen', key('//', 'comment', 'Zeile(n) aus-/einkommentieren (Strg+/)', '', 'Kommentar'), key('Aa…', 'complete', 'Code vervollständigen (Strg+Leertaste)', '', 'ergänzen'), key('Vorlagen ▾', 'snippets', 'Vorlage einfügen (if, for, while, Methode …)', 'wide')));
      // Verlauf am Rand zeigt an, dass die Leiste seitlich weitergeht
      const edge = () => { bar.classList.toggle('more-right', bar.scrollLeft + bar.clientWidth < bar.scrollWidth - 2); bar.classList.toggle('more-left', bar.scrollLeft > 2); };
      bar.addEventListener('scroll', edge, { passive: true }); if (window.ResizeObserver) new ResizeObserver(edge).observe(bar); else window.addEventListener('resize', edge);
      this.keyBarEdge = edge;
      return bar;
    }
    find() { const q = window.prompt('Suchen nach:'); if (!q) return; const cur = this.cm.getSearchCursor ? null : null; void cur; const text = this.cm.getValue(); const from = this.cm.indexFromPos(this.cm.getCursor('to')); let idx = text.indexOf(q, from); if (idx < 0) idx = text.indexOf(q); if (idx < 0) { WG.ui.toast('Nicht gefunden: ' + q); return; } const a = this.cm.posFromIndex(idx), b = this.cm.posFromIndex(idx + q.length); this.cm.setSelection(a, b); this.cm.scrollIntoView({ from: a, to: b }, 80); }
    // ---- errors ----
    /** Kompilierstand am Knopf in der Editor-Leiste (sichtbar auch ohne Splitscreen) – siehe WG.compileButtonState */
    setCompileState(state, text) { WG.compileButtonState(this.compileBtn, state, text); }
    setErrors(errors) {
      for (const t of this.tabs.values()) { t.errors = []; }
      for (const e of errors) { if (!this.tabs.has(e.file)) this.open(e.file); const t = this.tabs.get(e.file); t.errors.push(e); }
      for (const [f, t] of this.tabs) { this.applyMarks(f); }
      if (this.current) this.showErrors(this.current);
    }
    /** Fehlermarkierungen erst nach Abschluss der laufenden CodeMirror-Änderung entfernen – innerhalb des
     *  'change'-Ereignisses wirkt removeLineClass nicht zuverlässig (roter Zeilenhintergrund blieb nach der Korrektur stehen) */
    clearErrorsSoon(file) { const t = this.tabs.get(file); if (!t || !t.errors.length || t.clearPending) return; t.clearPending = true; setTimeout(() => { t.clearPending = false; this.clearErrors(file); }, 0); }
    clearErrors(file) { const t = this.tabs.get(file); if (!t || !t.errors.length) return; t.errors = []; this.applyMarks(file); this.showErrors(file); }
    applyMarks(file) {
      const t = this.tabs.get(file); const doc = t.doc;
      doc.clearGutter('wg-gutter');
      (t.marks || []).forEach(m => m.clear()); t.marks = [];
      for (let i = 0, n = doc.lineCount(); i < n; i++) doc.removeLineClass(i, 'background', 'wg-error-line');
      for (const e of t.errors) {
        const ln = Math.max(0, (e.line || 1) - 1);
        doc.addLineClass(ln, 'background', 'wg-error-line');
        const marker = h('div', { class: 'wg-gutter-error', title: e.message }, '●');
        doc.setGutterMarker(ln, 'wg-gutter', marker);
        const text = doc.getLine(ln) || '';
        let ch = Math.max(0, (e.col || 1) - 1); if (ch >= text.length) ch = Math.max(0, text.length - 1);
        let end = ch; while (end < text.length && /[\w$.]/.test(text[end])) end++; if (end === ch) end = text.length;
        if (text.trim()) t.marks.push(doc.markText({ line: ln, ch }, { line: ln, ch: end }, { className: 'wg-error-mark', title: e.message }));
      }
    }
    showErrors(file) {
      const t = this.tabs.get(file); const errs = t ? t.errors : [];
      if (!errs.length) { this.errorBar.style.display = 'none'; this.errorBar.innerHTML = ''; return; }
      this.errorBar.style.display = ''; this.errorBar.innerHTML = '';
      for (const e of errs) this.errorBar.appendChild(h('div', { class: 'wg-error-row', onClick: () => this.open(file, e.line, e.col) }, h('span', { class: 'wg-error-loc' }, `Zeile ${e.line}: `), e.message));
    }
    // ---- completion ----
    // Vorschläge nach „Empfänger.“ (Greenfoot., this., getWorld()., eigene Klassen, Variablen) oder nach einem Wortanfang.
    // Die Liste wird bei jedem Tastendruck neu berechnet und gefiltert (CodeMirror ruft hint() erneut auf).
    complete(auto) {
      const cm = this.cm, first = this.hints(cm);
      if (!first || (auto && first.list.length > 60)) return;
      cm.showHint({ hint: c => this.hints(c), completeSingle: false });
    }
    hints(cm) {
      const cur = cm.getCursor(), before = cm.getLine(cur.line).slice(0, cur.ch);
      const prefix = (/([\w$]*)$/.exec(before) || ['', ''])[1];
      const lead = before.slice(0, before.length - prefix.length);
      let list;
      if (lead.endsWith('.')) {
        const recv = WG.Editor.receiverBefore(lead.slice(0, -1));
        if (!recv || /^\d/.test(recv)) return null; // Zahl wie 3. – keine Vorschläge
        list = this.membersOf(recv, cm, cur);
      } else {
        const api = WG.COMPLETIONS || {}, cls = this.app.classMetaForFile(this.current);
        const gfApi = this.app.appKind === 'greenfoot' ? (cls && cls.kind === 'world' ? api.World : api.Actor) : [];
        list = [...(cls ? this.userMembers(cls.name, false, true) : []), ...gfApi, ...api.keywords,
          ...Object.keys(this.app.project.files).map(f => f.replace(/\.java$/, '')), ...Object.keys(api).filter(k => /^[A-Z]/.test(k)), ...WG.apiDoc.classes()];
      }
      const seen = new Set(), p = prefix.toLowerCase();
      const items = list.filter(s => s && s.toLowerCase().startsWith(p) && !seen.has(s) && seen.add(s))
        .map(s => ({ text: s.replace(/\(.*$/, '('), displayText: s, className: 'wg-hint' }));
      if (!items.length) return null;
      return { list: items, from: { line: cur.line, ch: cur.ch - prefix.length }, to: cur };
    }
    /** Vorschläge für „recv.“: zuerst den Typ des Ausdrucks bestimmen, dann dessen Methoden/Attribute */
    membersOf(recv, cm, cur) {
      const api = WG.COMPLETIONS || {};
      const t = this.typeOf(recv, cm, cur);
      if (t) {
        const own = this.userMembers(t.type, t.isStatic, false);
        const lib = api[t.type] || WG.apiDoc.completions(t.type, t.isStatic); // ohne feste Liste: aus dem Bibliotheks-Register (auch Klassen von Erweiterungen)
        if (own.length || lib.length) return [...own, ...lib];
      }
      // unbekannt: wie bisher eine allgemeine Liste
      return this.app.appKind === 'greenfoot'
        ? [...(api.Actor || []), ...(api.World || []), ...(api.String || []), ...(api.List || []), ...(api.GreenfootImage || [])]
        : [...(api.String || []), ...(api.List || []), ...(this.app.meta ? Object.values(this.app.meta).flatMap(m => m.methods.filter(x => x.access === 'public' && !x.synthetic).map(x => x.name + '(' + x.params.join(', ') + ')')) : [])];
    }
    /** Methoden und Attribute einer eigenen Klasse samt Oberklassen; static: nur statische; inner: auch private (eigene Datei) */
    userMembers(name, isStatic, inner) {
      const api = WG.COMPLETIONS || {}, meta = this.app.meta || {}, out = [];
      for (let n = name, guard = 0; n && guard < 20; guard++) {
        const m = meta[n];
        if (!m) { if (!isStatic && n !== name && n !== 'Object') out.push(...(api[n] || WG.apiDoc.completions(n, false))); break; } // Bibliotheks-Oberklasse (Actor, World, GLKugel …)
        for (const x of m.methods || []) if (!x.synthetic && x.name !== '<init>' && !!x.isStatic === !!isStatic && (inner || x.access !== 'private'))
          out.push(x.name + '(' + x.params.map((p, i) => p + (x.paramNames && x.paramNames[i] ? ' ' + x.paramNames[i] : '')).join(', ') + ')');
        for (const f of m.fields || []) if (!!f.isStatic === !!isStatic && (inner || f.access !== 'private')) out.push(f.name);
        n = m.superName; inner = false;
      }
      return out;
    }
    /** Typ eines Ausdrucks wie Greenfoot, this, getWorld(), getWorld().getBackground(), rover, Rover → { type, isStatic } */
    typeOf(expr, cm, cur) {
      const api = WG.COMPLETIONS || {}, meta = this.app.meta || {};
      const cls = this.app.classMetaForFile(this.current);
      const parts = WG.Editor.splitTop(expr);
      const RET = { getWorld: 'World', getBackground: 'GreenfootImage', getImage: 'GreenfootImage', getOneIntersectingObject: 'Actor',
        getOneObjectAtOffset: 'Actor', getMouseInfo: 'MouseInfo', getActor: 'Actor', getFont: 'Font', getColor: 'Color',
        toString: 'String', substring: 'String', trim: 'String', toUpperCase: 'String', toLowerCase: 'String', replace: 'String', getKey: 'String', ask: 'String' };
      const retOf = (owner, name) => {
        let n = owner;
        for (let g = 0; n && meta[n] && g < 20; g++, n = meta[n].superName) {
          const m = (meta[n].methods || []).find(x => x.name === name); if (m && m.ret) return String(m.ret).replace(/<.*>$/, '');
        }
        return RET[name] || (n ? WG.apiDoc.returnType(n, name) : null); // n: erste Bibliotheksklasse in der Kette
      };
      const fieldOf = (owner, name) => {
        for (let n = owner, g = 0; n && meta[n] && g < 20; g++, n = meta[n].superName) {
          const f = (meta[n].fields || []).find(x => x.name === name); if (f && f.type) return String(f.type).replace(/<.*>$/, '');
        }
        return null;
      };
      let type = null, isStatic = false;
      parts.forEach((raw, i) => {
        const call = /^([\w$]+)\s*\(/.exec(raw), name = call ? call[1] : raw.replace(/\[.*$/, '');
        if (i === 0) {
          if (name === 'this') { type = cls && cls.name; return; }
          if (name === 'super') { type = cls && cls.superName; return; }
          if (call) { type = retOf(cls && cls.name, name); return; }
          const decl = this.declaredType(name, cm, cur) || fieldOf(cls && cls.name, name);
          if (decl) { type = decl; return; }
          if (/^[A-Z]/.test(name) && (api[name] || meta[name] || (WG.types && WG.types.LIB[name]))) { type = name; isStatic = true; return; }
          type = null; return;
        }
        if (!type) return;
        type = call ? retOf(type, name) : (fieldOf(type, name) || (type === 'System' && name === 'out' ? 'PrintStream' : null));
        isStatic = false;
      });
      return type ? { type, isStatic } : null;
    }
    /** Deklarierter Typ einer Variablen im Text vor dem Cursor: „Rover r“, „GreenfootImage bild =“, „for (Actor a :“ */
    declaredType(name, cm, cur) {
      const text = cm.getRange({ line: 0, ch: 0 }, cur);
      const re = new RegExp('\\b([A-Z][\\w$]*|int|double|boolean|char|long|float)(?:<[^<>;()]*>)?(?:\\[\\])?\\s+' + name.replace(/\$/g, '\\$') + '\\s*(?=[=;,):])', 'g');
      let m, last = null; while ((m = re.exec(text))) last = m[1];
      return last && /^[A-Z]/.test(last) ? last : null;
    }
  }
  /** Ausdruck direkt vor einem Punkt: rückwärts Bezeichner, Punkte und ausgeglichene Klammern lesen („if (Greenfoot“ → „Greenfoot“) */
  Editor.receiverBefore = text => {
    let i = text.length, depth = 0;
    while (i > 0) {
      const c = text[i - 1];
      if (c === ')' || c === ']') depth++;
      else if (c === '(' || c === '[') { if (!depth) break; depth--; }
      else if (!depth && !/[\w$.\s]/.test(c)) break;
      else if (!depth && /\s/.test(c) && !/^\s*\./.test(text.slice(i))) break;
      i--;
    }
    return depth ? '' : text.slice(i).trim().replace(/\s+/g, '');
  };
  /** „getWorld().getObjects(Rover.class).size()“ → ["getWorld()", "getObjects(Rover.class)", "size()"] (Punkte in Klammern zählen nicht) */
  Editor.splitTop = expr => {
    const out = []; let depth = 0, start = 0;
    for (let i = 0; i < expr.length; i++) {
      const c = expr[i];
      if (c === '(' || c === '[') depth++; else if (c === ')' || c === ']') depth--;
      else if (c === '.' && !depth) { out.push(expr.slice(start, i)); start = i + 1; }
    }
    out.push(expr.slice(start)); return out.filter(Boolean);
  };
  Editor.FONT_DEFAULT = 13.5;
  Editor.FONT_STEPS = [10, 11, 12, 13, 14, 16, 18, 20, 22, 24, 28, 32];
  WG.Editor = Editor;

  // completion data
  const sig = (names) => names;
  WG.COMPLETIONS = {
    keywords: ['public', 'private', 'protected', 'static', 'final', 'void', 'int', 'double', 'boolean', 'char', 'String', 'long', 'float', 'return', 'if', 'else', 'while', 'for', 'do', 'switch', 'case', 'break', 'continue', 'new', 'this', 'super', 'null', 'true', 'false', 'class', 'extends', 'implements', 'import', 'try', 'catch', 'finally', 'throw', 'throws', 'instanceof', 'abstract', 'interface', 'enum'],
    Actor: sig(['act()', 'getX()', 'getY()', 'getRotation()', 'setRotation(int rotation)', 'turnTowards(int x, int y)', 'isAtEdge()', 'setLocation(int x, int y)', 'move(int distance)', 'turn(int amount)', 'sleepFor(int cycles)', 'getWorld()', 'getWorldOfType(Class cls)', 'addedToWorld(World world)', 'getImage()', 'setImage(String filename)', 'intersects(Actor other)', 'getNeighbours(int distance, boolean diagonal, Class cls)', 'getObjectsAtOffset(int dx, int dy, Class cls)', 'getOneObjectAtOffset(int dx, int dy, Class cls)', 'getObjectsInRange(int radius, Class cls)', 'getIntersectingObjects(Class cls)', 'getOneIntersectingObject(Class cls)', 'isTouching(Class cls)', 'removeTouching(Class cls)']),
    World: sig(['act()', 'addObject(Actor object, int x, int y)', 'removeObject(Actor object)', 'removeObjects(Collection objects)', 'getObjects(Class cls)', 'getObjectsAt(int x, int y, Class cls)', 'numberOfObjects()', 'getWidth()', 'getHeight()', 'getCellSize()', 'getBackground()', 'setBackground(GreenfootImage image)', 'getColorAt(int x, int y)', 'setPaintOrder(Class... classes)', 'setActOrder(Class... classes)', 'showText(String text, int x, int y)', 'repaint()', 'started()', 'stopped()']),
    Greenfoot: sig(['setWorld(World world)', 'getKey()', 'isKeyDown(String keyName)', 'delay(int time)', 'setSpeed(int speed)', 'stop()', 'start()', 'getRandomNumber(int limit)', 'playSound(String soundFile)', 'mousePressed(Object obj)', 'mouseClicked(Object obj)', 'mouseDragged(Object obj)', 'mouseDragEnded(Object obj)', 'mouseMoved(Object obj)', 'getMouseInfo()', 'getMicLevel()', 'ask(String prompt)']),
    GreenfootImage: sig(['getWidth()', 'getHeight()', 'rotate(int degrees)', 'scale(int width, int height)', 'mirrorVertically()', 'mirrorHorizontally()', 'fill()', 'drawImage(GreenfootImage image, int x, int y)', 'setFont(Font f)', 'getFont()', 'setColor(Color color)', 'getColor()', 'getColorAt(int x, int y)', 'setColorAt(int x, int y, Color color)', 'setTransparency(int t)', 'getTransparency()', 'fillRect(int x, int y, int width, int height)', 'clear()', 'drawRect(int x, int y, int width, int height)', 'drawString(String string, int x, int y)', 'fillOval(int x, int y, int width, int height)', 'drawOval(int x, int y, int width, int height)', 'fillPolygon(int[] xPoints, int[] yPoints, int nPoints)', 'drawPolygon(int[] xPoints, int[] yPoints, int nPoints)', 'drawLine(int x1, int y1, int x2, int y2)']),
    Color: ['WHITE', 'LIGHT_GRAY', 'GRAY', 'DARK_GRAY', 'BLACK', 'RED', 'PINK', 'ORANGE', 'YELLOW', 'GREEN', 'MAGENTA', 'CYAN', 'BLUE', 'brighter()', 'darker()', 'getRed()', 'getGreen()', 'getBlue()', 'getAlpha()'],
    MouseInfo: ['getX()', 'getY()', 'getActor()', 'getButton()', 'getClickCount()'],
    GreenfootSound: ['play()', 'playLoop()', 'stop()', 'pause()', 'isPlaying()', 'getVolume()', 'setVolume(int level)'],
    Math: ['abs(x)', 'max(a, b)', 'min(a, b)', 'sqrt(x)', 'pow(a, b)', 'sin(x)', 'cos(x)', 'tan(x)', 'atan2(y, x)', 'toRadians(deg)', 'toDegrees(rad)', 'floor(x)', 'ceil(x)', 'round(x)', 'random()', 'hypot(x, y)', 'PI', 'E'],
    String: ['length()', 'charAt(int index)', 'substring(int begin, int end)', 'indexOf(String s)', 'equals(Object o)', 'equalsIgnoreCase(String s)', 'toUpperCase()', 'toLowerCase()', 'trim()', 'contains(String s)', 'startsWith(String s)', 'endsWith(String s)', 'replace(String a, String b)', 'split(String regex)', 'isEmpty()', 'compareTo(String s)', 'toCharArray()', 'valueOf(x)', 'format(String f, Object... args)'],
    List: ['size()', 'get(int index)', 'add(E e)', 'remove(int index)', 'isEmpty()', 'contains(Object o)', 'indexOf(Object o)', 'clear()', 'set(int index, E e)'],
    Integer: ['parseInt(String s)', 'toString(int i)', 'valueOf(int i)', 'MAX_VALUE', 'MIN_VALUE'],
    Double: ['parseDouble(String s)', 'toString(double d)', 'MAX_VALUE'],
    System: ['out.println()', 'out.print()', 'currentTimeMillis()', 'nanoTime()'],
    PrintStream: ['println(x)', 'print(x)', 'printf(String format, Object... args)'],
    UserInfo: ['getMyInfo()', 'isStorageAvailable()', 'getScore()', 'setScore(int)', 'store()', 'getInt(int)', 'setInt(int, int)', 'getString(int)', 'setString(int, String)'],
  };
  // Swing/AWT-Klassen: Vervollständigung aus den Typbeschreibungen (core/js/awt/awt-types.js) ableiten
  if (WG.types && WG.compilerCore) {
    const t = WG.compilerCore.t;
    for (const [n, d] of Object.entries(WG.types.LIB)) {
      if (!d.pkg || WG.COMPLETIONS[n] || n.includes('.')) continue;
      const seen = new Set(); const list = [];
      for (const h of [d, ...(d.superName && d.superName !== 'Object' ? [WG.types.LIB[d.superName]] : [])]) if (h) for (const m of h.methods) { const s = `${m.name}(${m.params.map(t.str).join(', ')})`; if (!seen.has(s)) { seen.add(s); list.push(s); } }
      list.push(...Object.keys(d.fields));
      if (list.length) WG.COMPLETIONS[n] = list;
    }
  }
})();
