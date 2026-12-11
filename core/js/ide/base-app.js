/* W9K Worlds/W9K Classes – gemeinsame IDE-Basis: Layout-Rahmen, Terminal, Editor, Projektverwaltung,
 * Kompilieren, Fehleranzeige, Inspektor, Methodenaufrufe, Klassenverwaltung.
 * Die konkreten Apps (greenfoot/js/app.js, bluej/js/app.js) erweitern BaseApp. */
(function () {
  'use strict';
  window.WG = window.WG || {};
  const { h, $ } = WG.ui;
  const ui = WG.ui, rt = WG.rt;

  class BaseApp {
    constructor() {
      this.project = null; this.compiled = null; this.classes = null; this.meta = null;
      this.dirty = new Set(); this.saveTimer = null; this.runner = null;
      // von Unterklassen überschreibbar
      this.appName = 'W9K Worlds'; this.appKind = 'greenfoot'; this.labels = { project: 'Szenario', projectPl: 'Szenarien', newProject: 'Neues Szenario', projectMenu: 'Szenario' };
    }

    // ------------------------------------------------------------ Hooks (Standardverhalten; Unterklassen überschreiben)
    get mainFocusEl() { return null; }
    beforeCompile() { }            // z. B. Bilder laden (Greenfoot)
    afterCompileSuccess() { }      // z. B. Welt neu erzeugen
    afterCompileFailure() { }
    renderDiagram() { }
    updateControls() { }
    afterLayoutChange() { }
    resolveObjectRef(text) { return undefined; } // Objektleiste / Welt-Objekte als Parameter
    inspectExtraFields(obj) { return []; }
    onMethodInvoked(target, m, args) { }
    get hangTip() { return 'Tipp: Prüfe while-/for-Schleifen auf eine Abbruchbedingung.'; }
    get libHint() { return 'Java-Bibliothek'; }
    get bundledExamples() { return []; }
    get zipAccept() { return '.zip,.jar,application/zip'; }
    emptyProject(name) { return new WG.Project({ name, kind: this.appKind }); }
    extraProjectMenuItems() { return []; }
    editMenuItems() { return []; }
    helpMenuItems() { return []; }
    classMenuExtraItems(name, meta) { return []; }
    projectLoaded(proj) { }
    buildCenter() { return h('div'); } // Hauptbereich zwischen Topbar und Terminal

    // ------------------------------------------------------------ Start
    async init() {
      this.buildLayout();
      this.editor = new WG.Editor(this.editorHost, this);
      this.setSplitScreen(this.splitScreen);
      this.initSplitter();
      this.hookRunner();
      WG.APP_NAME = this.appName;
      this.hookAwt();
      rt.$out = (s, kind) => this.terminalWrite(s, kind);
      rt.$syncInput = prompt => { const r = window.prompt(prompt); return r === null ? '' : r; };
      await this.initApp();
      await WG.storage.init();
      // Erweiterungen (plugins/…) aktivieren
      this.plugins = WG.plugins ? WG.plugins.active() : [];
      if (this.plugins.length) { this.addPluginTopItems(); await WG.plugins.callAsync(this, 'init'); }
      let proj = null;
      try { const id = await WG.storage.getMeta('current:' + this.appKind); if (id) proj = await WG.storage.load(id); } catch (e) { console.warn(e); }
      if (proj && proj.kind && proj.kind !== this.appKind) proj = null;
      for (const r of await WG.plugins.callAsync(this, 'startupProject', proj)) if (r) proj = r;
      if (!proj) proj = this.emptyProject(this.labels.defaultName || 'MeinProjekt');
      await this.loadProject(proj, true, { skipPluginCheck: true });
      window.addEventListener('beforeunload', e => {
        if (this.saveTimer) { clearTimeout(this.saveTimer); this.saveProject(); }
        const warn = WG.plugins.call(this, 'beforeUnloadWarning').find(Boolean);
        if (warn) { e.preventDefault(); e.returnValue = warn; return warn; }
      });
      window.addEventListener('resize', () => this.afterLayoutChange());
      this.hookDragDrop();
      // Direktlink aus Arbeitsblättern: …/#zip=<ZIP als base64url> öffnet eine Codevorlage
      window.addEventListener('hashchange', () => this.openLinkedTemplate());
      await this.openLinkedTemplate();
    }
    /** Vorlage aus dem Link öffnen (#zip=…). Der Teil nach # wird nie an den Server geschickt; das Projekt gelangt nur in den Browser. */
    async openLinkedTemplate() {
      const m = /(?:^#|&)zip=([^&]+)/.exec(location.hash || '');
      if (!m) return;
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { location.hash = ''; } // Neuladen importiert nicht erneut
      let p;
      try {
        let b64 = decodeURIComponent(m[1]).replace(/-/g, '+').replace(/_/g, '/').replace(/\s/g, '');
        while (b64.length % 4) b64 += '=';
        const bin = atob(b64), bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        p = await WG.Project.fromZip(bytes.buffer, 'Vorlage');
      } catch (e) {
        const detail = /keine|kein |Projekt|Szenario/.test(e && e.message || '') ? ' (' + e.message + ')' : ' (beschädigt oder unvollständig)';
        ui.alert('Vorlage aus dem Link', 'Der Link enthält keine gültige Vorlage' + detail + '.\nBitte den Link vollständig kopieren oder die Vorlage als ZIP herunterladen und über „' + this.labels.project + ' öffnen (ZIP)…“ laden.');
        return;
      }
      const other = this.appKind === 'bluej' ? 'W9K Worlds' : 'W9K Classes';
      if (p.kind !== this.appKind && Object.keys(p.props || {}).length) {
        ui.alert('Vorlage aus dem Link', `„${p.name}“ ist ${p.kind === 'greenfoot' ? 'ein Greenfoot-Szenario' : 'ein BlueJ-Projekt'} – bitte in ${other} öffnen.`);
        return;
      }
      const ok = await ui.confirm('Vorlage öffnen', `Die Vorlage „${p.name}“ als neues ${this.labels.project} öffnen?\nDein bisheriges ${this.labels.project} bleibt im Browser gespeichert.`, 'Öffnen');
      if (!ok) return;
      try {
        const names = new Set((await WG.storage.list(this.appKind)).map(x => x.name));
        const baseName = p.name; let n = 2;
        while (names.has(p.name)) p.name = `${baseName} (${n++})`;
      } catch (e) { }
      p.kind = this.appKind;
      if ((await this.loadProject(p)) === false) return;
      ui.toast('Vorlage geöffnet: ' + p.name);
    }
    async initApp() { }
    hookRunner() {
      const r = this.runner; if (!r) return;
      r.onError = (je, loc) => this.reportRuntimeError(je, loc);
      r.onAsk = prompt => this.askDialog(prompt);
      r.onInvokeResult = (label, value) => { if (label && label.ret !== 'void') this.showInvokeResult(label, value); this.afterInvoke(label, value); };
      r.onStateChange = () => this.updateControls();
      r.onExit = () => this.resetVM('System.exit()');
      this.hookThreads();
    }
    /** eigene Threads (core/js/java/threads.js): Fehler, Eingaben, Neuzeichnen und Anzeige „Threads aktiv“ */
    hookThreads() {
      const S = rt.$sched; if (!S) return;
      S.onError = (th, e) => { const je = rt.$wrap(e); this.reportRuntimeError(je, this.runner ? this.runner.mapStack(e && e.$jsError ? e.$jsError : e) : [], `in Thread „${th.$name}“`); };
      S.onExit = () => this.resetVM('System.exit()');
      S.onAsk = prompt => this.askDialog(prompt);
      S.onActivity = () => { if (this.runner) { if (this.runner.delayMs) S.delayMs = this.runner.delayMs; this.runner.requestRepaint(); } };
      S.onChange = n => this.updateThreadBadge(n);
    }
    updateThreadBadge(n) {
      if (!this.compileStatus) return;
      if (!this.threadBadge) {
        this.threadBadge = h('div', { class: 'wg-thread-badge', style: { display: 'none' } },
          this.threadBadgeText = h('span', { class: 'wg-thread-text' }, ''),
          h('button', { class: 'wg-btn small wg-thread-stop', title: 'Alle eigenen Threads beenden', onClick: () => { rt.$sched.killAll(); this.terminalWrite('— Threads beendet —\n', 'result'); } }, '■ Beenden'));
        this.compileStatus.after(this.threadBadge);
      }
      this.threadBadge.style.display = n ? '' : 'none';
      if (n) { this.threadBadgeText.textContent = `⚙ ${n} Thread${n === 1 ? '' : 's'} aktiv`; this.threadBadge.title = rt.$sched.names().join(', '); }
    }
    afterInvoke(label, value) { }
    /** Swing/AWT-Schicht (core/js/awt) an die IDE anbinden: Ereignisse laufen über den Runner, Fenster über den Fenstermanager */
    hookAwt() {
      if (!WG.awt) return;
      this.awtImages = new Map();
      WG.awt.host = {
        kind: this.appKind,
        dispatch: (fn, label) => {
          const r = this.runner;
          if (r && !r.running) { r.invoke(fn, { text: label, ret: 'void', event: true }); return; }
          rt.$resetHang();
          try { const v = fn(); if (rt.$isGen(v)) rt.$runSync(v); rt.$flushOut(); }
          catch (e) { rt.$flushOut(); if (e && e.$wgControl === 'exit') { this.resetVM('System.exit()'); return; } this.reportRuntimeError(rt.$wrap(e), r ? r.mapStack(e) : [], 'in ' + label); }
        },
        reportError: (e, where) => { if (e && e.$wgControl === 'exit') { this.resetVM('System.exit()'); return; } this.reportRuntimeError(rt.$wrap(e), this.runner ? this.runner.mapStack(e) : [], where); },
        exit: () => this.resetVM('Fenster mit EXIT_ON_CLOSE geschlossen'),
        screenSize: () => WG.awt.wm.area(),
        image: name => this.projectImage(name),
      };
      WG.awt.wm.onChange = frames => this.updateWindowsMenu(frames);
    }
    /** Bild des Projekts für ImageIcon/Toolkit.getImage: {img,w,h} oder null */
    projectImage(name) {
      const norm = n => String(n).replace(/\\/g, '/').replace(/^(\.\/)+/, '').replace(/^images\//i, '').replace(/^.*\//, '');
      if (WG.gf && WG.gf.images) { const e = WG.gf.images.get(name); if (e) return e; }
      const n = norm(name); let e = this.awtImages.get(n);
      if (!e) { const k = [...this.awtImages.keys()].find(x => x.toLowerCase() === n.toLowerCase()); if (k) e = this.awtImages.get(k); }
      return e || null;
    }
    async preloadAwtImages() {
      this.awtImages = new Map();
      if (WG.gf && WG.gf.images) return; // Greenfoot lädt seine Bilder selbst
      for (const [n, url] of Object.entries(this.project.images || {})) {
        try { const img = new Image(); await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; }); this.awtImages.set(n, { img, w: img.naturalWidth, h: img.naturalHeight, src: url }); }
        catch (e) { this.terminalWrite('Warnung: Bild ' + n + ' konnte nicht geladen werden\n', 'err'); }
      }
    }
    /** „VM zurücksetzen“ wie BlueJ: laufenden Code abbrechen, alle Swing-Fenster schließen (Unterklassen leeren z. B. die Objektleiste) */
    resetVM(reason) {
      if (this.runner) this.runner.discard();
      if (WG.awt) WG.awt.wm.closeAll();
      if (reason) this.terminalWrite('— ' + reason + ' – Programm beendet —\n', 'result');
      this.updateControls();
    }
    /** Klassen neu laden wie nach einem Neustart der Java-VM: statische Attribute bekommen wieder ihre Anfangswerte
     *  (static-Initialisierer laufen erneut). Ohne Neu-Übersetzen – nutzt den zuletzt kompilierten Code. */
    reloadClasses() {
      const res = this.compiled; if (!res) return false;
      let loaded;
      try { loaded = WG.loadCompiled(res, WG.gf); }
      catch (e) { this.reportRuntimeError(rt.$wrap(e), this.runner ? this.runner.mapStack(e) : [], 'bei der Initialisierung (statische Attribute)'); return false; }
      this.classes = loaded.mod;
      for (const [name, m] of Object.entries(res.classes)) { const c = loaded.mod[name]; if (c) c.$meta = m; }
      if (this.runner) this.runner.lineOffset = loaded.lineOffset;
      return true;
    }
    updateWindowsMenu(frames) {
      const btn = this.winMenuBtn; if (!btn) return;
      btn.style.display = frames.length ? '' : 'none';
      btn.textContent = `Fenster (${frames.length}) ▾`;
    }
    windowsMenu(anchor) {
      const frames = WG.awt ? WG.awt.wm.visible.slice().reverse() : [];
      const items = frames.map(f => ({ label: (f.$title || rt.$className(f.constructor)) + (f === WG.awt.wm.active ? '  ✓' : ''), action: () => WG.awt.wm.focus(f) }));
      items.push('-', { label: 'Alle Fenster schließen', action: () => { for (const f of frames) f.dispose(); } });
      ui.showMenu(items, 0, 0, anchor);
    }

    // ------------------------------------------------------------ Layout-Rahmen
    buildLayout() {
      const root = $('#app');
      root.innerHTML = '';
      root.appendChild(h('div', { class: 'wg-topbar' },
        h('img', { src: WG.ICONS[this.logoIcon || 'greenfoot-icon-32.png'], class: 'wg-logo', alt: '' }),
        h('span', { class: 'wg-title' }, this.appName),
        this.projTitle = h('span', { class: 'wg-projname', title: this.labels.project + ' umbenennen', onClick: () => this.renameProject() }, ''),
        this.wsBtn = h('button', { class: 'wg-menubtn wg-wsbtn', style: { display: 'none' }, title: 'Arbeitsblatt öffnen', onClick: e => WG.worksheet && WG.worksheet.openFromReadme(this, e) }, '📄 Arbeitsblatt'),
        h('span', { class: 'wg-spacer' }),
        h('button', { class: 'wg-menubtn', onClick: e => this.projectMenu(e.currentTarget) }, this.labels.projectMenu + ' ▾'),
        h('button', { class: 'wg-menubtn', onClick: e => this.editMenu(e.currentTarget) }, 'Bearbeiten ▾'),
        ...this.extraTopMenus(),
        this.pluginTopHost = h('span', { class: 'wg-plugin-top' }),
        this.themeBtn = h('button', { class: 'wg-menubtn wg-themebtn', title: 'Helles/dunkles Design umschalten', onClick: () => this.toggleTheme() }, ui.theme.get() === 'dark' ? '☀' : '☾'),
        this.winMenuBtn = h('button', { class: 'wg-menubtn', style: { display: 'none' }, onClick: e => this.windowsMenu(e.currentTarget) }, 'Fenster ▾'),
        h('button', { class: 'wg-menubtn', onClick: e => this.helpMenu(e.currentTarget) }, 'Hilfe ▾')));
      root.appendChild(this.main = this.buildCenter());
      // linke Spalte für Erweiterungen (z. B. Repo-Browser); unsichtbar, solange kein Plugin sie füllt
      this.leftPanel = h('div', { class: 'wg-leftpanel', style: { display: 'none' } });
      this.main.insertBefore(this.leftPanel, this.main.firstChild);
      root.appendChild(this.editorPane = h('div', { class: 'wg-editorpane', style: { display: 'none' } }, this.editorHost = h('div', { class: 'wg-editorhost' })));
      root.appendChild(this.termPane = h('div', { class: 'wg-terminal' },
        h('div', { class: 'wg-term-head' }, 'Terminal / Ausgabe', h('span', { class: 'wg-spacer' }),
          h('button', { class: 'wg-btn small', title: 'Leeren', onClick: () => this.clearTerminal() }, 'Leeren'),
          h('button', { class: 'wg-btn small', title: 'Terminal-Optionen', 'aria-label': 'Terminal-Optionen', onClick: e => this.terminalMenu(e.currentTarget) }, '⚙'),
          h('button', { class: 'wg-btn small', title: 'Ein-/Ausklappen', onClick: () => this.toggleTerminal() }, '▾')),
        this.termBody = h('div', { class: 'wg-term-body' }),
        this.termInputRow = h('div', { class: 'wg-term-input-row', style: { display: 'none' } })));
      this.initTerminalResizer();
      document.addEventListener('keydown', e => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); this.compile(); }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); this.saveProject(); ui.toast('Gespeichert'); }
      });
    }
    clearTerminal() { this.termBody.innerHTML = ''; }
    /** Option wie in BlueJ („Bildschirm bei Methodenaufruf löschen“), Standard aus; gilt für den Browser */
    get clearTermOnCall() { try { return localStorage.getItem('wg.term.clearOnCall') === 'true'; } catch (e) { return false; } }
    terminalMenu(anchor) {
      ui.showMenu([
        { label: 'Leeren', action: () => this.clearTerminal() },
        { label: (this.clearTermOnCall ? '✓ ' : '') + 'Bei jedem Methodenaufruf leeren', hint: 'wie BlueJ', action: () => {
          try { localStorage.setItem('wg.term.clearOnCall', this.clearTermOnCall ? 'false' : 'true'); } catch (e) { }
          ui.toast(this.clearTermOnCall ? 'Terminal wird bei jedem Methodenaufruf geleert' : 'Terminal wird nicht mehr automatisch geleert'); } },
      ], 0, 0, anchor);
    }
    /** vor einem interaktiven Aufruf (Methode, Konstruktor, main): Terminal leeren, falls eingestellt und nichts mehr läuft */
    beforeInteractiveCall() { if (this.clearTermOnCall && !(this.runner && this.runner.running)) this.clearTerminal(); }
    extraTopMenus() { return []; }
    addPluginTopItems() { for (const items of WG.plugins.call(this, 'topMenuItems')) for (const el of items || []) if (el) this.pluginTopHost.appendChild(el); }
    /** linke Spalte ein-/ausblenden (von Plugins genutzt); Breite in px */
    setLeftPanel(content, width) {
      const show = !!content;
      if (show && content !== this.leftPanel.firstChild) { this.leftPanel.innerHTML = ''; this.leftPanel.appendChild(content); }
      if (!show) this.leftPanel.innerHTML = '';
      this.leftPanel.style.display = show ? '' : 'none';
      const w = show ? (width || 240) : 0;
      this.leftPanel.style.width = w + 'px';
      document.documentElement.style.setProperty('--leftw', w + 'px');
      if (this.editor && this.editor.cm) this.editor.cm.refresh();
      this.afterLayoutChange();
    }
    toggleTheme() {
      ui.theme.toggle();
      if (this.themeBtn) this.themeBtn.textContent = ui.theme.get() === 'dark' ? '☀' : '☾';
      if (this.editor && this.editor.cm) this.editor.cm.refresh();
      this.renderDiagram();
    }

    // ------------------------------------------------------------ Terminal
    toggleTerminal(show) { const collapsed = this.termPane.classList.contains('collapsed'); if (show === true && !collapsed) return; this.termPane.classList.toggle('collapsed', show === undefined ? !collapsed : !show); document.body.classList.toggle('term-collapsed', this.termPane.classList.contains('collapsed')); this.afterTermResize(); }
    /** Terminalhöhe per Griff (Maus/Touch) ändern; Doppelklick = Standard, Taste ⤢ = groß/klein */
    initTerminalResizer() {
      const MIN = 60, DEF = 160;
      const maxH = () => Math.max(MIN, window.innerHeight - 42 - 120);
      const apply = (px, save) => { px = Math.round(Math.max(MIN, Math.min(maxH(), px))); document.documentElement.style.setProperty('--termh', px + 'px'); this.termHeight = px; if (save !== false) try { localStorage.setItem('wg.termh', String(px)); } catch (e) { } this.afterTermResize(); };
      try { const v = parseInt(localStorage.getItem('wg.termh')); if (v >= MIN) apply(v, false); else this.termHeight = DEF; } catch (e) { this.termHeight = DEF; }
      const grip = h('div', { class: 'wg-term-grip', title: 'Höhe des Terminals ändern (Doppelklick: Standard)' });
      this.termPane.insertBefore(grip, this.termPane.firstChild);
      let drag = null;
      grip.addEventListener('pointerdown', e => { if (e.button !== 0) return; drag = { id: e.pointerId, y: e.clientY, h: this.termPane.offsetHeight }; try { grip.setPointerCapture(e.pointerId); } catch (err) { } document.body.classList.add('resizing-term'); e.preventDefault(); });
      grip.addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.id) return; apply(drag.h + (drag.y - e.clientY), false); });
      const end = e => { if (!drag || e.pointerId !== drag.id) return; drag = null; document.body.classList.remove('resizing-term'); try { localStorage.setItem('wg.termh', String(this.termHeight)); } catch (err) { } };
      grip.addEventListener('pointerup', end); grip.addEventListener('pointercancel', end);
      grip.addEventListener('dblclick', () => apply(DEF));
      const head = this.termPane.querySelector('.wg-term-head');
      const big = h('button', { class: 'wg-btn small', title: 'Terminal vergrößern/verkleinern', onClick: () => { this.toggleTerminal(true); apply(this.termHeight > DEF + 40 ? DEF : Math.round(window.innerHeight * 0.55)); } }, '⤢');
      head.insertBefore(big, head.querySelector('.wg-btn'));
      window.addEventListener('resize', () => { if (this.termHeight > maxH()) apply(maxH(), false); });
    }
    afterTermResize() { if (this.editor && this.editor.cm) this.editor.cm.refresh(); this.afterLayoutChange(); }
    terminalWrite(s, kind) {
      if (kind === 'err') this.toggleTerminal(true);
      const body = this.termBody;
      const atBottom = body.scrollTop + body.clientHeight >= body.scrollHeight - 20;
      const closed = s.endsWith('\n'); if (closed) s = s.slice(0, -1);
      if (!s && !closed) return;
      const parts = s.split('\n');
      parts.forEach((part, i) => {
        const l = body.lastElementChild;
        if (i === 0 && l && l.classList.contains('wg-term-' + (kind || 'out')) && !l.dataset.closed) { l.textContent += part; } else { body.appendChild(h('div', { class: 'wg-term-line wg-term-' + (kind || 'out') }, part)); }
        if (i < parts.length - 1 || closed) body.lastElementChild.dataset.closed = '1';
      });
      if (body.children.length > 2000) body.removeChild(body.firstElementChild);
      if (atBottom) body.scrollTop = body.scrollHeight;
      if (kind === 'out' && this.termPane.classList.contains('collapsed')) this.toggleTerminal(true);
    }
    terminalNode(node) { this.toggleTerminal(true); this.termBody.appendChild(node); this.termBody.scrollTop = this.termBody.scrollHeight; }

    // ------------------------------------------------------------ Projekt
    async loadProject(proj, silent, opts) {
      opts = opts || {};
      if (!opts.skipPluginCheck && this.project && proj !== this.project) {
        for (const ok of await WG.plugins.callAsync(this, 'beforeProjectSwitch', proj)) if (ok === false) return false;
      }
      if (this.runner) this.runner.discard();
      if (WG.awt) WG.awt.wm.closeAll();
      this.compiled = null; this.classes = null; this.meta = null;
      this.project = proj;
      if (!proj.kind) proj.kind = this.appKind;
      this.dirty = new Set(Object.keys(proj.files));
      this.projTitle.textContent = proj.name;
      document.title = proj.name + ' – ' + this.appName;
      if (WG.worksheet) WG.worksheet.close();
      this.updateWorksheetUi();
      for (const f of [...this.editor.tabs.keys()]) this.editor.close(f);
      this.closeEditor();
      this.termBody.innerHTML = '';
      WG.gf && (WG.gf.scenarioId = proj.id);
      await WG.storage.setMeta('current:' + this.appKind, proj.id);
      await this.saveProject();
      this.projectLoaded(proj);
      this.renderDiagram();
      await this.compile(silent);
      WG.plugins.call(this, 'afterProjectLoad', proj);
      if (WG.plugins.offers) WG.plugins.offers(this, proj);
      return true;
    }
    markDirty(file) { this.dirty.add(file); this.onFileDirty(file); if (this.compileStatus) this.compileStatus.textContent = 'Änderungen noch nicht kompiliert'; this.setCompileButtons('dirty'); }
    onFileDirty(file) { const cls = file.replace(/\.java$/, ''); const el = document.querySelector(`[data-class="${CSS.escape(cls)}"]`); if (el) el.classList.add('uncompiled'); }
    scheduleSave() { clearTimeout(this.saveTimer); this.saveTimer = setTimeout(() => this.saveProject(), 800); }
    async saveProject() { clearTimeout(this.saveTimer); this.saveTimer = null; if (!this.project) return; try { await WG.storage.save(this.project); } catch (e) { console.warn('Speichern fehlgeschlagen', e); } WG.plugins.call(this, 'onProjectSaved', this.project); }
    classMetaForFile(file) { if (!this.meta || !file) return null; return Object.values(this.meta).find(m => m.file === file) || null; }

    // ------------------------------------------------------------ Kompilieren
    async compile(silent) {
      if (!this.project) return false;
      if (this.runner) this.runner.discard();
      const t0 = performance.now();
      if (this.compileStatus) this.compileStatus.textContent = 'Kompiliere…';
      this.setCompileButtons('busy');
      await this.saveProject();
      if (WG.awt) WG.awt.wm.closeAll();
      await this.beforeCompile();
      await this.preloadAwtImages();
      const res = WG.compileJava(this.project.files, { strictImports: this.strictImports });
      this.editor.setErrors(res.errors);
      if (!res.ok) {
        this.compiled = null; this.classes = null;
        this.setCompileStatus(res.errors.length + ' Fehler', 'error');
        const first = res.errors[0];
        for (const e of res.errors) this.terminalNode(h('div', { class: 'wg-term-line wg-term-err' }, h('a', { href: '#', onClick: ev => { ev.preventDefault(); this.openEditor(e.file, e.line, e.col); } }, `${e.file}:${e.line}`), ': ' + e.message));
        this.openEditor(first.file, first.line, first.col);
        this.renderDiagram(); this.afterCompileFailure(); this.updateControls();
        return false;
      }
      let loaded;
      try { loaded = WG.loadCompiled(res, WG.gf); }
      catch (e) {
        const je = rt.$wrap(e); if (this.runner) { this.runner.lineMap = res.lineMap; }
        this.reportRuntimeError(je, this.runner ? this.runner.mapStack(e) : [], 'bei der Initialisierung (statische Attribute)');
        this.setCompileStatus('Laufzeitfehler beim Initialisieren', 'error');
        this.afterCompileFailure();
        return false;
      }
      this.compiled = res; this.classes = loaded.mod; this.meta = res.classes;
      for (const [name, m] of Object.entries(res.classes)) { const c = loaded.mod[name]; if (c) c.$meta = m; }
      if (this.runner) { this.runner.lineMap = res.lineMap; this.runner.lineOffset = loaded.lineOffset; }
      this.dirty.clear();
      this.setCompileStatus(`Kompiliert (${Object.keys(res.classes).length} Klassen, ${Math.round(performance.now() - t0)} ms)` + (res.threadMode ? ' · Threads' : ''), 'ok');
      this.renderDiagram();
      await this.afterCompileSuccess();
      this.updateControls();
      return true;
    }
    /** alle Kompilieren-Knöpfe (Editor-Leiste und Klassenbereich) zeigen denselben Stand */
    setCompileButtons(state, text) { if (this.editor) this.editor.setCompileState(state, text); WG.compileButtonState(this.btnCompile, state, text); WG.compileButtonState(this.btnCompileMini, state, text); }
    setCompileStatus(text, cls) { this.setCompileButtons(cls === 'ok' ? 'ok' : cls === 'error' ? 'error' : 'dirty', text); if (!this.compileStatus) return; this.compileStatus.textContent = text; this.compileStatus.className = 'wg-compile-status ' + (cls || ''); }

    // ------------------------------------------------------------ Fehler / Dialoge
    reportRuntimeError(je, loc, where) {
      const name = je.constructor.$javaName || je.name;
      const pkg = je.constructor.$javaPkg || 'java.lang';
      const msg = je.getMessage ? je.getMessage() : je.message;
      const node = h('div', { class: 'wg-term-line wg-term-err' },
        h('b', null, `${pkg}.${name}`), msg ? ': ' + msg : '', where ? ` (${where})` : '',
        ...(loc || []).slice(0, 8).map(f => h('div', { class: 'wg-frame' }, '    at ', h('a', { href: '#', onClick: ev => { ev.preventDefault(); this.openEditor(f.file, f.line); } }, `${f.file}:${f.line}`), f.fn ? ` ${f.fn}` : '')));
      this.terminalNode(node);
      if (je.$hang) this.terminalWrite(this.hangTip + '\n', 'err');
      if (loc && loc.length) { this.editor.setErrors([{ file: loc[0].file, line: loc[0].line, col: 1, message: `${name}${msg ? ': ' + msg : ''}` }]); this.openEditor(loc[0].file, loc[0].line); }
      this.updateControls();
    }
    askDialog(prompt) {
      return new Promise(resolve => {
        const inp = h('input', { type: 'text', class: 'wg-input' });
        ui.dialog({ title: 'Eingabe', body: h('div', null, h('div', { class: 'wg-label' }, prompt), inp), buttons: [{ label: 'OK', primary: true, action: () => inp.value }] }).then(v => resolve(v === null ? '' : v));
      });
    }
    formatValue(value, type) {
      let s;
      try { s = rt.$str(value); } catch (e) { s = String(value); }
      if (typeof value === 'string') s = '"' + s + '"';
      if (type === 'char' && typeof value === 'number') s = "'" + String.fromCharCode(value) + "'";
      if ((type === 'double' || type === 'float') && typeof value === 'number') s = rt.$dstr(value);
      return s;
    }
    showInvokeResult(label, value) { this.terminalWrite(`${label.text} → ${this.formatValue(value, label.ret)}   (${label.ret})\n`, 'result'); }

    // ------------------------------------------------------------ Editor
    openEditor(file, line, col) {
      if (!this.project.files[file]) return;
      this.editorPane.style.display = '';
      document.body.classList.add('editor-open');
      this.editor.open(file, line, col);
      this.afterLayoutChange();
    }
    closeEditor() { this.editorPane.style.display = 'none'; document.body.classList.remove('editor-open'); const f = this.mainFocusEl; if (f) f.focus(); this.afterLayoutChange(); }
    get splitScreen() { try { return localStorage.getItem('wg.split') === '1'; } catch (e) { return false; } }
    setSplitScreen(on) {
      try { localStorage.setItem('wg.split', on ? '1' : '0'); } catch (e) { }
      document.body.classList.toggle('split', !!on);
      if (this.editor && this.editor.splitBtn) { this.editor.splitBtn.classList.toggle('active', !!on); this.editor.splitBtn.title = on ? 'Splitscreen aus: Editor allein anzeigen' : 'Splitscreen an: Editor und Hauptbereich nebeneinander'; }
      setTimeout(() => { if (this.editor) this.editor.cm.refresh(); this.afterLayoutChange(); }, 50);
    }
    toggleSplitScreen() { this.setSplitScreen(!this.splitScreen); }
    initSplitter() {
      const div = h('div', { class: 'wg-splitter', title: 'Breite ändern (Doppelklick: zurücksetzen)' });
      this.editorPane.appendChild(div);
      const apply = pct => { document.documentElement.style.setProperty('--split', String(pct / 100)); try { localStorage.setItem('wg.splitpct', String(pct)); } catch (e) { } };
      try { const v = parseFloat(localStorage.getItem('wg.splitpct')); if (v >= 20 && v <= 80) apply(v); } catch (e) { }
      let dragging = false;
      div.addEventListener('pointerdown', e => { if (e.button !== 0) return; dragging = e.pointerId; e.preventDefault(); try { div.setPointerCapture(e.pointerId); } catch (err) { } document.body.classList.add('resizing'); });
      div.addEventListener('dblclick', () => apply(50));
      div.addEventListener('pointermove', e => { if (dragging !== e.pointerId) return; const lw = this.leftPanel && this.leftPanel.style.display !== 'none' ? this.leftPanel.offsetWidth : 0; const w = this.main.clientWidth - lw - (this.sidebar ? this.sidebar.offsetWidth : 0); const pct = Math.max(20, Math.min(80, ((e.clientX - lw) / w) * 100)); apply(pct); });
      const up = e => { if (dragging === e.pointerId) { dragging = false; document.body.classList.remove('resizing'); this.editor.cm.refresh(); this.afterLayoutChange(); } };
      div.addEventListener('pointerup', up); div.addEventListener('pointercancel', up);
    }
    hookDragDrop() {
      document.addEventListener('dragover', e => { e.preventDefault(); });
      document.addEventListener('drop', async e => { e.preventDefault(); const files = Array.from(e.dataTransfer.files || []); if (!files.length) return; const zip = files.find(f => /\.(zip|gfar|jar)$/i.test(f.name)); if (zip) return this.importZipFile(zip); await this.handleDroppedFiles(files); });
    }
    async handleDroppedFiles(files) {
      const javas = files.filter(f => /\.java$/i.test(f.name));
      for (const f of javas) this.project.files[f.name] = await f.text();
      if (javas.length) { ui.toast(`${javas.length} Java-Datei(en) hinzugefügt`); this.dirty = new Set([...this.dirty, ...javas.map(f => f.name)]); await this.saveProject(); this.renderDiagram(); await this.compile(true); }
    }

    // ------------------------------------------------------------ Werte / Parameter
    javaLiteral(v, type) {
      if (v === null || v === undefined) return 'null';
      if (typeof v === 'string') return JSON.stringify(v);
      if (typeof v === 'boolean') return String(v);
      if (typeof v === 'number') { if (type === 'char') return "'" + String.fromCharCode(v).replace(/'/g, "\\'") + "'"; if (type === 'double' || type === 'float') return rt.$dstr(v); return String(v); }
      if (v instanceof rt.Box) return v.kind === 'char' ? "'" + String.fromCharCode(v.v) + "'" : rt.$dstr(v.v);
      const ref = this.objectRefName(v); if (ref) return ref;
      return 'null';
    }
    objectRefName(v) { return this.recordVars && this.recordVars.has(v) ? this.recordVars.get(v) : null; }
    parseValue(text, type) {
      text = text.trim();
      const err = m => { throw new Error(m); };
      switch (type) {
        case 'int': case 'long': case 'short': case 'byte': { if (!/^[+-]?\d+$/.test(text)) err(`"${text}" ist keine ganze Zahl (${type})`); return parseInt(text, 10); }
        case 'double': case 'float': { if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(text)) err(`"${text}" ist keine Zahl (${type})`); return parseFloat(text); }
        case 'boolean': { if (text !== 'true' && text !== 'false') err(`"${text}" muss true oder false sein`); return text === 'true'; }
        case 'char': { const m = /^'(.)'$/.exec(text) || /^(.)$/.exec(text); if (!m) err(`"${text}" ist kein einzelnes Zeichen (z. B. 'a')`); return m[1].charCodeAt(0); }
        case 'String': { if (text === 'null') return null; const m = /^"(.*)"$/s.exec(text); return m ? m[1].replace(/\\n/g, '\n').replace(/\\"/g, '"') : text; }
        default: {
          if (text === 'null' || text === '') return null;
          const ref = this.resolveObjectRef(text); if (ref !== undefined) return ref;
          if (/^[+-]?\d+$/.test(text)) return parseInt(text, 10);
          if (/^[+-]?\d*\.\d+$/.test(text)) return parseFloat(text);
          if (text === 'true' || text === 'false') return text === 'true';
          const m = /^"(.*)"$/s.exec(text); if (m) return m[1];
          if (/^'(.)'$/.test(text)) return rt.$box(text.charCodeAt(1), 'char');
          err(`Für den Typ ${type} kann "${text}" nicht interpretiert werden – Objekte über ihren Namen (${this.objectRefHint}) angeben, sonst null`);
        }
      }
    }
    get objectRefHint() { return 'z. B. Objektleiste'; }
    async askParams(title, types, names) {
      const inputs = types.map(t => h('input', { type: 'text', class: 'wg-input', placeholder: t, 'data-type': t }));
      const err = h('div', { class: 'wg-error-text' });
      const body = h('div', null, types.map((t, i) => h('div', { class: 'wg-param-row' }, h('label', { class: 'wg-label' }, `${t} ${names[i] || ''}`), inputs[i])), err);
      return ui.dialog({ title, body, buttons: [{ label: 'Abbrechen', cancel: true }, { label: 'OK', primary: true, action: () => { try { return inputs.map(inp => this.parseValue(inp.value, inp.dataset.type)); } catch (e) { err.textContent = e.message; return false; } } }] });
    }

    // ------------------------------------------------------------ Methodenaufruf
    methodMenuItems(target, meta) {
      const items = [];
      const addMethods = (list, label) => {
        const ms = list.filter(m => !m.isStatic && !m.isAbstract && m.access === 'public');
        if (!ms.length) return;
        const sub = ms.map(m => ({ label: `${m.ret} ${m.name}(${m.params.map((p, i) => p + (m.paramNames[i] ? ' ' + m.paramNames[i] : '')).join(', ')})`, action: () => this.invokeMethod(target, m) }));
        if (label) items.push({ label, sub }); else items.push(...sub);
      };
      if (meta) {
        addMethods(meta.methods, null);
        const byOwner = {};
        for (const m of meta.inheritedMethods || []) (byOwner[m.owner] = byOwner[m.owner] || []).push(m);
        for (const [owner, ms] of Object.entries(byOwner)) addMethods(ms, `Geerbt von ${owner}`);
      }
      return items;
    }
    async invokeMethod(target, m) {
      let args = [];
      if (m.params.length) { args = await this.askParams(`${m.name}(…)`, m.params, m.paramNames); if (!args) return; }
      this.beforeInteractiveCall();
      const label = { text: `${typeof target === 'function' ? rt.$className(target) + '.' : ''}${m.name}(${args.map((a, i) => this.javaLiteral(a, m.params[i])).join(', ')})`, ret: m.ret, method: m, target, args };
      this.onMethodInvoked(target, m, args);
      const owner = m.owner;
      this.runner.invoke(() => {
        if (owner && WG.types.LIB[owner] && !(this.meta && this.meta[owner])) {
          const fn = target[m.jsName || m.name]; if (typeof fn !== 'function') throw new rt.UnsupportedOperationException('Methode ' + m.name + ' kann hier nicht aufgerufen werden'); return fn.apply(target, args);
        }
        return target[m.jsName](...args);
      }, label);
    }
    /** Konstruktor aufrufen; liefert Objekt oder null (Fehler wurde gemeldet) */
    async construct(meta, ctor, title) {
      let args = [];
      if (ctor.params.length) { args = await this.askParams(title || `new ${meta.simpleName || meta.name}(…)`, ctor.params, ctor.paramNames); if (!args) return null; }
      this.beforeInteractiveCall();
      rt.$resetHang();
      try { const obj = new this.classes[meta.name](ctor.index, ...args); rt.$flushOut(); obj.$ctorArgs = args.map((a, i) => this.javaLiteral(a, ctor.params[i])); obj.$ctorRawArgs = args; return obj; }
      catch (e) { rt.$flushOut(); this.reportRuntimeError(rt.$wrap(e), this.runner.mapStack(e), 'im Konstruktor von ' + (meta.simpleName || meta.name)); return null; }
    }

    // ------------------------------------------------------------ Inspektor
    inspect(obj, meta, title) {
      const isClass = typeof obj === 'function';
      const rows = h('div', { class: 'wg-inspect-rows' });
      const fmt = v => { if (v === null || v === undefined) return 'null'; if (typeof v === 'string') return '"' + v + '"'; if (typeof v === 'number') return Number.isInteger(v) ? String(v) : rt.$dstr(v); if (typeof v === 'boolean') return String(v); if (Array.isArray(v)) return `${rt.$arrayTypeCode(v)} [${v.length}] ${v.length <= 12 ? '{' + v.map(fmt).join(', ') + '}' : ''}`; const x = this.formatInspectValue(v); if (x) return x; try { return rt.$className(v.constructor) + (v.toString !== rt.JObject.prototype.toString && typeof v.toString === 'function' ? ' "' + rt.$str(v) + '"' : ''); } catch (e) { return rt.$className(v.constructor); } };
      const refresh = () => {
        rows.innerHTML = '';
        const fields = [];
        if (meta) {
          for (const f of meta.fields) if (!isClass ? !f.isStatic : f.isStatic) fields.push({ ...f, owner: meta.name });
          if (!isClass) for (const f of meta.inheritedFields || []) if (!f.isStatic) fields.push(f);
        }
        if (!isClass) fields.unshift(...this.inspectExtraFields(obj));
        for (const f of fields) {
          let v; try { v = f.get ? f.get() : (isClass ? this.classes[f.owner || meta.name][f.jsName] : obj[f.jsName]); } catch (e) { v = '?'; }
          const valEl = h('span', { class: 'wg-inspect-val' }, fmt(v));
          if (v && typeof v === 'object' && !Array.isArray(v) && v.constructor && v.constructor.$meta) { valEl.classList.add('link'); valEl.title = 'Objekt inspizieren'; valEl.addEventListener('click', () => this.inspect(v, v.constructor.$meta, rt.$className(v.constructor))); }
          else if (v && typeof v === 'object' && (v instanceof rt.ArrayList || v instanceof rt.HashMap || v instanceof rt.HashSet || Array.isArray(v))) { valEl.classList.add('link'); valEl.title = 'Inhalt anzeigen'; valEl.addEventListener('click', () => this.inspectCollection(v, f.name)); }
          if (f.type === 'char' && typeof v === 'number') valEl.textContent = "'" + String.fromCharCode(v) + "' (" + v + ')';
          rows.appendChild(h('div', { class: 'wg-inspect-row' }, h('span', { class: 'wg-inspect-type' }, (f.isStatic ? 'static ' : '') + f.type), h('span', { class: 'wg-inspect-name' }, f.name + (f.owner && f.owner !== (meta && meta.name) ? ` (${f.owner})` : '')), valEl));
        }
        if (!fields.length) rows.appendChild(h('div', { class: 'wg-msg' }, 'Keine Attribute.'));
      };
      refresh();
      ui.dialog({ title: 'Inspektor: ' + title, body: rows, width: '520px', buttons: [{ label: 'Aktualisieren', action: () => { refresh(); return false; } }, { label: 'Schließen', primary: true }] });
    }
    formatInspectValue(v) { return null; }
    inspectCollection(v, name) {
      const rows = h('div', { class: 'wg-inspect-rows' });
      const items = Array.isArray(v) ? v.map((x, i) => [String(i), x]) : v instanceof rt.HashMap ? Array.from(v.m.values()).map(e => [rt.$str(e.k), e.v]) : Array.from(v).map((x, i) => [String(i), x]);
      for (const [k, x] of items.slice(0, 500)) {
        const valEl = h('span', { class: 'wg-inspect-val' }, this.formatValue(x));
        if (x && typeof x === 'object' && x.constructor && x.constructor.$meta) { valEl.classList.add('link'); valEl.addEventListener('click', () => this.inspect(x, x.constructor.$meta, rt.$className(x.constructor))); }
        rows.appendChild(h('div', { class: 'wg-inspect-row' }, h('span', { class: 'wg-inspect-type' }, ''), h('span', { class: 'wg-inspect-name' }, '[' + k + ']'), valEl));
      }
      if (!items.length) rows.appendChild(h('div', { class: 'wg-msg' }, 'Leer.'));
      ui.dialog({ title: 'Inhalt: ' + name + ' (' + items.length + ')', body: rows, width: '520px', buttons: [{ label: 'Schließen', primary: true }] });
    }

    // ------------------------------------------------------------ Klassenverwaltung
    get reservedClassNames() {
      const lang = ['Object', 'String', 'Math', 'System', 'Integer', 'Double', 'Boolean', 'Character', 'Long', 'Float', 'Short', 'Byte', 'Number', 'Void', 'Class', 'Enum', 'Record',
        'StringBuilder', 'StringBuffer', 'CharSequence', 'Comparable', 'Iterable', 'Runnable', 'Thread', 'Throwable', 'Exception', 'Error', 'RuntimeException', 'Cloneable', 'AutoCloseable'];
      const gf = this.appKind === 'greenfoot' ? ['Actor', 'World', 'Greenfoot', 'GreenfootImage', 'GreenfootSound', 'MouseInfo', 'UserInfo', 'Color', 'Font'] : [];
      return new Set([...lang, ...gf, ...Object.keys(WG.types.LIB).filter(k => /^[A-Z]\w*(Exception|Error)$/.test(k))]);
    }
    /** Einstellung „Imports wie in Java prüfen“ (Standard an): Bibliotheksklassen außerhalb von java.lang brauchen einen
     *  import (java.util.Random, javax.swing.*, greenfoot.* …) – wie im echten Java/BlueJ/Greenfoot. Gilt für den Browser. */
    get strictImports() { try { return localStorage.getItem('wg.strictImports') !== 'false'; } catch (e) { return true; } }
    strictImportsMenuItem() {
      return { label: (this.strictImports ? '✓ ' : '') + 'Imports wie in Java prüfen', hint: 'import java.util.…',
        action: () => { try { localStorage.setItem('wg.strictImports', this.strictImports ? 'false' : 'true'); } catch (e) { }
          ui.toast(this.strictImports ? 'Imports werden wie in Java geprüft' : 'Imports werden nicht geprüft (alle Bibliotheksklassen ohne import nutzbar)'); this.compile(true); } };
    }
    validClassName(n, existing) {
      if (!/^[A-Za-z_$][\w$]*$/.test(n)) return 'Ungültiger Klassenname (nur Buchstaben, Ziffern, _; keine Leerzeichen)';
      if (WG.JAVA_KEYWORDS.has(n)) return 'Das ist ein Java-Schlüsselwort';
      if (!/^[A-Z]/.test(n)) return 'Klassennamen beginnen in Java mit einem Großbuchstaben';
      if (this.project.files[n + '.java'] && n !== existing) return 'Eine Klasse mit diesem Namen existiert bereits';
      // Wie in Java/BlueJ sind Namen aus java.util, javax.swing … erlaubt (z. B. die NRW-Abiturklassen List, Queue, Stack) –
      // die eigene Klasse hat im Projekt Vorrang, „import java.util.Queue;“ holt in einer Datei die Bibliotheksklasse.
      // Gesperrt bleiben Grundklassen, deren Verdecken das ganze Projekt unbrauchbar machen würde (java.lang, greenfoot.*).
      if (this.reservedClassNames.has(n)) return 'Dieser Name ist durch die ' + this.libHint + ' belegt (' + n + ' ist eine Grundklasse von Java' + (this.appKind === 'greenfoot' ? '/Greenfoot' : '') + ')';
      return null;
    }
    async addClassFile(name, source, superName) {
      this.project.files[name + '.java'] = source;
      if (superName) this.project.props['class.' + name + '.superclass'] = (superName === 'Actor' || superName === 'World') ? 'greenfoot.' + superName : superName;
      this.dirty.add(name + '.java');
      await this.saveProject();
      this.renderDiagram();
      this.openEditor(name + '.java');
      await this.compile(true);
    }
    async removeClass(name) {
      if (!await ui.confirm('Klasse entfernen', `Soll die Klasse "${name}" wirklich gelöscht werden? Dies kann nicht rückgängig gemacht werden.`, 'Löschen')) return;
      this.project.removeClass(name);
      this.editor.close(name + '.java');
      await this.saveProject(); this.renderDiagram(); await this.compile(true);
    }
    async renameClass(name) {
      const n = await ui.prompt('Klasse umbenennen', 'Neuer Name für ' + name, name, v => this.validClassName(v.trim(), name));
      if (!n || n.trim() === name) return;
      const nn = n.trim();
      const re = new RegExp('\\b' + name.replace(/\$/g, '\\$') + '\\b', 'g');
      for (const f of Object.keys(this.project.files)) this.project.files[f] = this.project.files[f].replace(re, nn);
      this.project.files[nn + '.java'] = this.project.files[name + '.java']; delete this.project.files[name + '.java'];
      for (const k of Object.keys(this.project.props)) { if (k.startsWith('class.' + name + '.')) { this.project.props[k.replace('class.' + name + '.', 'class.' + nn + '.')] = this.project.props[k]; delete this.project.props[k]; } else if (this.project.props[k] === name) this.project.props[k] = nn; }
      this.editor.close(name + '.java');
      for (const f of [...this.editor.tabs.keys()]) this.editor.reloadFile(f);
      await this.saveProject(); this.renderDiagram(); await this.compile(true);
    }
    async duplicateClass(name) {
      const n = await ui.prompt('Klasse duplizieren', 'Name der Kopie', name + '2', v => this.validClassName(v.trim()));
      if (!n) return;
      const nn = n.trim();
      this.project.files[nn + '.java'] = this.project.files[name + '.java'].replace(new RegExp('\\b' + name + '\\b', 'g'), nn);
      for (const k of Object.keys(this.project.props)) if (k.startsWith('class.' + name + '.')) this.project.props[k.replace('class.' + name + '.', 'class.' + nn + '.')] = this.project.props[k];
      await this.saveProject(); this.renderDiagram(); await this.compile(true);
    }
    /** Gemeinsame Einträge des Klassenmenüs (Editor, static, umbenennen, …) */
    classMenuCommonItems(name, meta) {
      const items = [];
      items.push({ label: 'Editor öffnen', action: () => this.openEditor(name + '.java'), hint: 'Doppelklick' });
      items.push(...this.classMenuExtraItems(name, meta));
      if (meta && meta.fields.some(f => f.isStatic)) items.push({ label: 'Statische Attribute inspizieren', action: () => this.inspect(this.classes[name], meta, name + ' (static)') });
      items.push({ label: `Neue Unterklasse von ${name}…`, action: () => this.newClassDialog(name) });
      items.push({ label: 'Klasse umbenennen…', action: () => this.renameClass(name) });
      items.push({ label: 'Klasse duplizieren…', action: () => this.duplicateClass(name) });
      items.push('-');
      items.push({ label: 'Klasse entfernen', action: () => this.removeClass(name) });
      return items;
    }
    staticMethodItems(name, meta) {
      if (!meta) return [];
      return meta.methods.filter(m => m.isStatic && m.access === 'public' && !m.synthetic).map(m => ({ label: `${m.ret} ${m.name}(${m.params.map((p, i) => p + (m.paramNames[i] ? ' ' + m.paramNames[i] : '')).join(', ')})`, action: () => this.invokeStatic(name, m) }));
    }
    async invokeStatic(name, m) {
      let args = [];
      const isMain = m.name === 'main' && m.params.length === 1 && m.params[0] === 'String[]';
      if (isMain) args = [rt.$arr('String', [])];
      // wie BlueJ: main startet mit frischen statischen Attributen (zweiter Lauf zählt nicht weiter)
      if (isMain && this.freshStaticsForMain && !(this.runner && this.runner.running)) this.reloadClasses();
      else if (m.params.length) { args = await this.askParams(`${name}.${m.name}(…)`, m.params, m.paramNames); if (!args) return; }
      this.beforeInteractiveCall();
      const label = { text: `${name}.${m.name}(${m.name === 'main' ? '' : args.map((a, i) => this.javaLiteral(a, m.params[i])).join(', ')})`, ret: m.ret, method: m, target: this.classes[name], args };
      this.runner.invoke(() => this.classes[name][m.jsName](...args), label);
    }

    // ------------------------------------------------------------ Menüs
    projectMenu(anchor) {
      const L = this.labels;
      const examples = this.bundledExamples.map(s => ({ label: s.name, action: () => this.openBundled(s) }));
      // Beispiele aktiver Erweiterungen (Hook examples): [{ name, gruppe?, laden: async () => Beispiel }] – erst beim Öffnen nachgeladen
      const pluginEx = [].concat(...WG.plugins.call(this, 'examples').map(x => x || []));
      for (const g of [...new Set(pluginEx.map(s => s.gruppe || ''))]) {
        examples.push(g ? { header: g } : '-');
        for (const s of pluginEx.filter(x => (x.gruppe || '') === g))
          examples.push({ label: s.name, action: async () => { try { await this.openBundled(s.laden ? await s.laden() : s); } catch (e) { ui.alert('Beispiel öffnen', e.message || String(e)); } } });
      }
      ui.showMenu([
        { label: L.newProject + '…', action: () => this.newProject() },
        { label: L.project + ' öffnen (ZIP)…', action: async () => { const f = (await ui.pickFile(this.zipAccept))[0]; if (f) this.importZipFile(f); } },
        { label: 'Gespeicherte ' + L.projectPl + '…', action: () => this.myProjectsDialog() },
        examples.length ? { label: 'Beispiele', sub: examples } : null,
        '-',
        { label: 'Als ZIP speichern (' + (this.appKind === 'bluej' ? 'BlueJ' : 'Greenfoot') + '-Format)', action: () => this.exportZip() },
        { label: (this.zipStamp ? '✓ ' : '') + 'Zeitstempel im ZIP-Dateinamen', hint: 'Name-JJJJ-MM-TT-HH-MM', action: () => this.toggleZipStamp() },
        { label: L.project + ' umbenennen…', action: () => this.renameProject() },
        { label: L.project + ' duplizieren', action: () => this.duplicateProject() },
        '-',
        ...this.extraProjectMenuItems(),
        ...[].concat(...WG.plugins.call(this, 'projectMenuItems').map(x => x || [])),
        ...(WG.worksheet ? WG.worksheet.readmeMenuItems(this) : [{ label: 'README bearbeiten…', action: () => this.editReadme() }]),
      ].filter(Boolean), 0, 0, anchor);
    }
    editMenu(anchor) {
      ui.showMenu([
        { label: 'Neue Klasse…', action: () => this.newClassDialog() },
        { label: 'Kompilieren', hint: 'Strg+K', action: () => this.compile() },
        this.editor && this.editor.current && this.editorPane.style.display !== 'none' ? { label: 'Auto-Layout (Quelltext einrücken)', hint: 'Strg+Shift+I', action: () => this.editor.autoIndent() } : null,
        { label: 'Editor-Schrift größer', hint: 'Strg +', action: () => this.editor.zoomFont(1) },
        { label: 'Editor-Schrift kleiner', hint: 'Strg −', action: () => this.editor.zoomFont(-1) },
        { label: 'Editor-Schrift Standard' + (this.editor && this.editor.fontSize !== WG.Editor.FONT_DEFAULT ? ` (jetzt ${String(this.editor.fontSize).replace('.', ',')} px)` : ''), hint: 'Strg 0', action: () => this.editor.setFontSize(null) },
        { label: (this.editor && this.editor.keyBarOn ? '✓ ' : '') + 'Code-Tastenleiste (Tab, Klammern …)', action: () => this.editor.setKeyBar(!this.editor.keyBarOn) },
        { label: (this.editor && this.editor.scopesOn ? '✓ ' : '') + 'Farbige Blöcke im Editor (Klasse, Methode, Schleife …)', action: () => this.editor.setScopes(!this.editor.scopesOn) },
        WG.colors ? { label: 'Editor-Farben…', action: () => WG.colors.dialog(this) } : null,
        '-',
        ...this.editMenuItems(),
        { label: (this.splitScreen ? '✓ ' : '') + 'Splitscreen: Editor und Hauptbereich nebeneinander', action: () => this.toggleSplitScreen() },
        { label: 'Terminal ein-/ausblenden', action: () => this.toggleTerminal() },
        { label: (ui.theme.get() === 'dark' ? '✓ ' : '') + 'Dunkles Design', action: () => this.toggleTheme() },
        { label: 'Terminal leeren', action: () => { this.termBody.innerHTML = ''; } },
        ...[].concat(...WG.plugins.call(this, 'editMenuItems').map(x => x || [])),
        WG.plugins && WG.plugins.all.length ? '-' : null,
        WG.plugins && WG.plugins.all.length ? { label: 'Erweiterungen…', action: () => this.pluginsDialog() } : null,
      ].filter(Boolean), 0, 0, anchor);
    }
    pluginsDialog() {
      // Name und Version oben, Beschreibung darunter (lange Namen wie „KI-Werkstatt (BETA)“ brechen sonst in einer schmalen Spalte um)
      const rows = WG.plugins.all.map(p => h('label', { class: 'wg-list-row wg-plugin-row' },
        h('input', { type: 'checkbox', checked: WG.plugins.isEnabled(p.id), onChange: e => WG.plugins.setEnabled(p.id, e.target.checked) }),
        h('div', { class: 'wg-plugin-text' },
          h('div', { class: 'wg-list-name' }, p.name, p.version ? h('span', { class: 'wg-list-meta' }, ' ' + p.version) : null),
          p.description ? h('div', { class: 'wg-list-meta' }, p.description) : null)));
      ui.dialog({ title: 'Erweiterungen', width: '560px', body: h('div', null, ...rows, h('p', { class: 'wg-small' }, 'Änderungen werden nach dem Neuladen der Seite wirksam.')), buttons: [{ label: 'Später', cancel: true }, { label: 'Jetzt neu laden', primary: true, action: () => location.reload() }] });
    }
    helpMenu(anchor) {
      // Impressum/Datenschutz nur, wenn die Installation sie angibt (core/js/instanz.js; in der freien Kopie leer)
      const I = WG.INSTANZ || {}, seite = f => () => window.open(f, '_blank', 'noopener');
      // Verweis auf die jeweils andere App: Adresse aus WG.INSTANZ.apps, sonst wie in der freien Kopie (beide Apps im selben Ordner)
      const andere = this.appKind === 'greenfoot'
        ? { label: '🗂 W9K Classes öffnen (Klassen und Objekte)', url: (I.apps || {}).classes || 'bluej.html' }
        : { label: '🌍 W9K Worlds öffnen (Welten und Akteure)', url: (I.apps || {}).worlds || 'index.html' };
      const ausErweiterungen = WG.plugins.call(this, 'helpMenuItems').flat().filter(Boolean);
      ui.showMenu([...this.helpMenuItems(), ...ausErweiterungen, '-', { label: andere.label, action: seite(andere.url) }, '-', { label: 'Lizenzen', action: () => this.licensesDialog() },
        I.impressum ? { label: 'Impressum', action: seite(I.impressum) } : null, I.datenschutz ? { label: 'Datenschutz', action: seite(I.datenschutz) } : null,
        I.github ? { label: 'Quelltext auf GitHub', action: seite(I.github) } : null,
        { label: 'Über ' + this.appName, action: () => this.aboutDialog() }].filter(Boolean), 0, 0, anchor);
    }
    aboutDialog() { ui.alert('Über ' + this.appName, h('div', null, this.versionBox(), this.maintainerBox())); }
    /** Ansprechpartner und rechtliche Seiten dieser Installation (WG.INSTANZ aus core/js/instanz.js; in der freien Kopie leer) */
    maintainerBox() {
      const I = WG.INSTANZ || {}, M = I.maintainer || {};
      const recht = [I.impressum && h('a', { href: I.impressum, target: '_blank', rel: 'noopener' }, 'Impressum'), I.datenschutz && h('a', { href: I.datenschutz, target: '_blank', rel: 'noopener' }, 'Datenschutz')].filter(Boolean);
      if (I.github) recht.push(h('a', { href: I.github, target: '_blank', rel: 'noopener' }, 'Quelltext auf GitHub'));
      if (!M.name && !recht.length) return null;
      return h('div', { class: 'wg-about-maintainer' },
        M.name ? h('div', null, h('b', null, 'Maintainer: '), M.name, M.rolle ? ' (' + M.rolle + ')' : '') : null,
        M.email ? h('div', null, 'Bei Fragen, Fehlern und Wünschen: ', h('a', { href: 'mailto:' + M.email + '?subject=' + encodeURIComponent(this.appName + ' ' + ((WG.VERSION || {}).version || '')), target: '_blank', rel: 'noopener' }, M.email)) : null,
        recht.length ? h('div', null, ...recht.flatMap((a, i) => i ? [' · ', a] : [a])) : null);
    }
    /** Hilfe → Lizenzen: Urheber und Lizenzen von Programm, Beispielen, Bildern und Bibliotheken (Daten: core/js/licenses.js) */
    licensesDialog() {
      const L = WG.LICENSES || {}, kind = this.appKind === 'greenfoot' ? 'greenfoot' : 'bluej';
      const link = (href, text) => h('a', { href, target: '_blank', rel: 'noopener' }, text);
      const table = rows => h('div', { class: 'wg-lic-tbl' }, h('table', null,
        h('thead', null, h('tr', null, h('th', null, 'Bestandteil'), h('th', null, 'Urheber'), h('th', null, 'Lizenz'))),
        h('tbody', null, ...rows.map(r => h('tr', { class: r.open ? 'open' : '' }, h('td', null, r.name), h('td', null, r.authors), h('td', null, r.file ? link(r.file, r.license) : r.license))))));
      const P = L.project || {};
      const ex = ((L.examples || {})[kind] || []);
      ui.dialog({ title: 'Lizenzen', width: '760px', buttons: [{ label: 'OK', primary: true }], body: h('div', { class: 'wg-lic' },
        h('h4', null, this.appName),
        h('p', null, h('b', null, P.license || ''), ' – © ', P.authors || '', '. ', P.note || ''),
        h('p', { class: 'wg-small' }, 'Volltext: ', link('LICENSE.txt', 'LICENSE.txt'), ' · Einzelheiten: ', link('NOTICE.md', 'NOTICE.md'),
          (WG.INSTANZ || {}).quellcode ? [' · Quelltext dieser Fassung: ', h('a', { href: WG.INSTANZ.quellcode, download: '' }, WG.INSTANZ.quellcode)] : null,
          (WG.INSTANZ || {}).github ? [' · Repository: ', link(WG.INSTANZ.github, WG.INSTANZ.github.replace(/^https?:\/\//, ''))] : null),
        this.maintainerBox(),
        ex.length ? h('h4', null, kind === 'greenfoot' ? 'Beispielszenarien (Szenario ▾ → Beispiele)' : 'Beispielprojekte (Projekt ▾ → Beispiele)') : null,
        ex.length ? table(ex) : null,
        ex.some(r => r.open) ? h('p', { class: 'wg-small' }, 'Markiert: Die Lizenz ist noch nicht geklärt – nur zur Erprobung im Unterricht.') : null,
        h('h4', null, 'Bilder und Icons'), table((L.assets || []).filter(a => !a.app || a.app === kind)),
        h('h4', null, 'Mitgelieferte Bibliotheken'), table(L.libs || []),
        h('p', { class: 'wg-small' }, 'Inoffizielles, unabhängiges Projekt – nicht verbunden mit dem BlueJ/Greenfoot-Team oder King’s College London. BlueJ und Greenfoot: bluej.org, greenfoot.org.')) });
    }
    /** Kasten mit Version, Build-Datum und Commit für „Über …“ (Werte aus core/js/version.js, beim Deployment ergänzt) */
    versionBox() {
      const V = WG.VERSION || {}, dev = !V.commit || V.commit === 'dev';
      const row = (k, v) => h('div', null, h('span', { class: 'wg-about-k' }, k), h('span', { class: 'wg-about-v' }, v));
      return h('div', { class: 'wg-about-version' },
        row('Version', V.version || '–'),
        row('Build', dev ? 'Entwicklungsstand (nicht deployt)' : (V.date || '–')),
        row('Commit', dev ? '–' : V.commit));
    }

    // ------------------------------------------------------------ Projektoperationen
    async newProject() {
      // Erweiterungen (z. B. Gitea) dürfen das Anlegen übernehmen: true = erledigt/abgebrochen
      const handled = await WG.plugins.callAsync(this, 'beforeNewProject');
      if (handled.some(x => x === true)) return;
      const name = await ui.prompt(this.labels.newProject, 'Name', this.labels.defaultName || 'MeinProjekt', v => v.trim() ? null : 'Bitte einen Namen eingeben');
      if (!name) return;
      await this.loadProject(this.emptyProject(name.trim()));
    }
    async openBundled(sc) {
      const saved = (await WG.storage.list(this.appKind)).filter(x => x.name === sc.name && x.id !== this.project.id);
      if (saved.length) {
        const r = await ui.dialog({ title: 'Beispiel öffnen', body: h('div', { class: 'wg-msg' }, `Von „${sc.name}“ gibt es bereits eine gespeicherte Version (${new Date(saved[0].modified).toLocaleString('de-DE')}). Gespeicherte Version öffnen oder eine frische Kopie des Beispiels laden?`), buttons: [{ label: 'Abbrechen', cancel: true }, { label: 'Frische Kopie' }, { label: 'Gespeicherte öffnen', primary: true }] });
        if (r === null) return;
        if (r === 'Gespeicherte öffnen') { const p = await WG.storage.load(saved[0].id); if (p) { await this.loadProject(p); return; } }
      }
      const p = WG.Project.fromBundled(sc); p.kind = this.appKind;
      await this.loadProject(p);
    }
    async importZipFile(file) {
      try { const buf = await ui.readAsArrayBuffer(file); const p = await WG.Project.fromZip(buf, file.name); p.kind = this.appKind; await this.loadProject(p); ui.toast(this.labels.project + ' importiert: ' + p.name); }
      catch (e) { ui.alert('Import fehlgeschlagen', e.message || String(e)); }
    }
    /** Einstellung: Zeitstempel an den ZIP-Dateinamen hängen (Standard an), gespeichert im Browser */
    get zipStamp() { try { return localStorage.getItem('wg.zipStamp') !== 'false'; } catch (e) { return true; } }
    toggleZipStamp() {
      try { localStorage.setItem('wg.zipStamp', this.zipStamp ? 'false' : 'true'); } catch (e) { }
      ui.toast(this.zipStamp ? 'ZIP-Dateien bekommen Datum und Uhrzeit im Namen' : 'ZIP-Dateien heißen wie das ' + this.labels.project + ' (ohne Zeitstempel)');
    }
    async exportZip() {
      // class.<Name>.superclass ist eine Greenfoot-Eigenschaft (project.greenfoot); Oberklasse aus den Compiler-Metadaten, nicht per Regex
      // (ein Regex auf "extends" trifft sonst Typparameter-Schranken wie <T extends ComparableContent<T>>)
      if (this.appKind === 'greenfoot') for (const cls of this.project.classNames()) {
        const meta = this.meta && this.meta[cls]; let sup = meta ? meta.superName : null;
        if (!meta) { const m = /\bclass\s+[\w$]+\s*(?:<[^{]*?>)?\s+extends\s+([\w$.]+)/.exec(this.project.files[cls + '.java'] || ''); sup = m ? m[1].replace(/^greenfoot\./, '') : null; }
        if (sup && sup !== 'Object') this.project.props['class.' + cls + '.superclass'] = (sup === 'Actor' || sup === 'World') ? 'greenfoot.' + sup : sup;
      }
      else for (const k of Object.keys(this.project.props)) if (/^class\..*\.superclass$/.test(k)) delete this.project.props[k];
      // Eingaben der Arbeitsblätter in die HTML-Kopien einbetten – lokal geöffnet (file://) sind sie dann sofort da
      const ws = WG.worksheet, project = this.project;
      const blob = await project.toZipBlob(ws && ws.zipText ? { transformText: (n, t) => ws.zipText(project, n, t) } : undefined);
      // Zeitstempel im Dateinamen (Ortszeit, YYYY-MM-DD-HH-MM): mehrere Sicherungen überschreiben sich nicht und lassen sich ordnen
      const d = new Date(), z = n => String(n).padStart(2, '0');
      const stamp = `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}-${z(d.getHours())}-${z(d.getMinutes())}`;
      ui.download(blob, this.project.name.replace(/[^\w\-. ]/g, '_') + (this.zipStamp ? '-' + stamp : '') + '.zip');
    }
    async renameProject() {
      const n = await ui.prompt(this.labels.project + ' umbenennen', 'Name', this.project.name, v => v.trim() ? null : 'Bitte einen Namen eingeben');
      if (!n) return; this.project.name = n.trim(); this.projTitle.textContent = this.project.name; document.title = this.project.name + ' – ' + this.appName; await this.saveProject();
    }
    async duplicateProject() {
      const np = new WG.Project({ ...JSON.parse(JSON.stringify(this.project.toJSON())), id: undefined }); np.name = this.project.name + ' (Kopie)';
      await this.loadProject(np);
    }
    async myProjectsDialog() {
      const list = (await WG.storage.list(this.appKind)).filter(it => !WG.plugins.call(this, 'projectFilter', it).includes(false));
      const body = h('div', { class: 'wg-list' });
      let closeRef = null;
      const render = () => {
        body.innerHTML = '';
        if (!list.length) body.appendChild(h('div', { class: 'wg-msg' }, 'Noch keine gespeicherten ' + this.labels.projectPl + '.'));
        for (const it of list) body.appendChild(h('div', { class: 'wg-list-row' + (it.id === this.project.id ? ' current' : '') },
          h('span', { class: 'wg-list-name' }, it.name), h('span', { class: 'wg-list-meta' }, `${it.classes} Klassen · ${new Date(it.modified).toLocaleString('de-DE')}`),
          h('button', { class: 'wg-btn small', disabled: it.id === this.project.id, onClick: async () => { const p = await WG.storage.load(it.id); if (p) { closeRef && closeRef(); await this.loadProject(p); } } }, 'Öffnen'),
          h('button', { class: 'wg-btn small danger', disabled: it.id === this.project.id, onClick: async () => { if (await ui.confirm('Löschen', `"${it.name}" endgültig löschen?`, 'Löschen')) { await WG.storage.remove(it.id); list.splice(list.indexOf(it), 1); render(); } } }, 'Löschen')));
      };
      render();
      const pr = ui.dialog({ title: 'Gespeicherte ' + this.labels.projectPl + ' (in diesem Browser)', body, width: '600px', buttons: [{ label: 'Schließen', primary: true }] });
      closeRef = () => { const ov = document.querySelector('.wg-overlay'); if (ov) ov.remove(); };
      await pr;
    }
    async editReadme() {
      const ta = h('textarea', { class: 'wg-input', style: { height: '320px', fontFamily: 'monospace' } }); ta.value = this.project.readme || '';
      const r = await ui.dialog({ title: 'README', body: ta, width: '640px', buttons: [{ label: 'Abbrechen', cancel: true }, { label: 'Speichern', primary: true, action: () => ta.value }] });
      if (r !== null) { this.project.readme = r; await this.saveProject(); this.updateWorksheetUi(); }
    }
    /** Knopf „📄 Arbeitsblatt“ und README-Symbol an die Verknüpfungen in der README anpassen */
    updateWorksheetUi() {
      const ls = WG.worksheet && this.project ? WG.worksheet.links(this.project) : [];
      if (this.wsBtn) { this.wsBtn.style.display = ls.length ? '' : 'none'; this.wsBtn.textContent = ls.length > 1 ? '📄 Arbeitsblätter ▾' : '📄 Arbeitsblatt'; this.wsBtn.title = ls.map(l => l.target).join('\n'); }
      if (this.renderDiagram) this.renderDiagram();
    }
    /** Klassenübersicht einer Bibliothek (Hilfe ▾). Signaturen aus WG.types.LIB; Parameternamen und Texte aus WG.apiDoc, soweit vorhanden.
     *  order: Klassen in Anzeigereihenfolge. opts: { inherited: geerbte Methoden zeigen, groups: [{ label, classes }] für die Auswahl,
     *  note: Hinweistext über der Auswahl } */
    showApiDoc(cls, order, pkg, title, opts) {
      opts = opts || {};
      const body = h('div', { class: 'wg-api' });
      const option = n => h('option', { value: n, selected: n === cls }, n);
      const sel = h('select', { class: 'wg-input', onChange: () => show(sel.value) },
        opts.groups ? opts.groups.map(g => h('optgroup', { label: g.label }, g.classes.filter(n => order.includes(n)).map(option))) : order.map(option));
      const content = h('div', null);
      const line = (sig, text) => [h('div', { class: 'wg-api-sig' }, sig), text ? h('div', { class: 'wg-api-text' }, text) : null];
      const show = n => {
        const d = WG.apiDoc.describe(n, { inherited: !!opts.inherited }); content.innerHTML = ''; if (!d) return;
        content.appendChild(h('h4', null, (d.pkg ? d.pkg + '.' : pkg) + n + (d.superName && d.superName !== 'Object' ? ' extends ' + d.superName : '')));
        if (d.text) content.appendChild(h('p', { class: 'wg-api-doc' }, d.text));
        if (d.ctors.length) content.appendChild(h('div', { class: 'wg-api-group' }, h('b', null, 'Konstruktoren'), d.ctorText ? h('div', { class: 'wg-api-text first' }, d.ctorText) : null, d.ctors.flatMap(c => line(c.sig, c.text))));
        const konst = d.fields.filter(f => f.isStatic), attr = d.fields.filter(f => !f.isStatic);
        if (konst.length) content.appendChild(h('div', { class: 'wg-api-group' }, h('b', null, 'Konstanten'), h('div', { class: 'wg-api-sig' }, konst.map(f => f.name).join(', '))));
        if (attr.length) content.appendChild(h('div', { class: 'wg-api-group' }, h('b', null, 'Attribute'), h('div', { class: 'wg-api-sig' }, attr.map(f => f.type + ' ' + f.name).join(', '))));
        const zeile = m => line(`${m.isStatic ? 'static ' : ''}${m.ret} ${m.sig}`, m.text);
        const eigene = d.methods.filter(m => m.owner === n);
        if (eigene.length || !opts.inherited) content.appendChild(h('div', { class: 'wg-api-group' }, h('b', null, 'Methoden'), eigene.flatMap(zeile)));
        for (const owner of [...new Set(d.methods.filter(m => m.owner !== n).map(m => m.owner))])
          content.appendChild(h('div', { class: 'wg-api-group' }, h('b', null, 'Geerbt von ' + owner), d.methods.filter(m => m.owner === owner).flatMap(zeile)));
      };
      show(order.includes(cls) ? cls : order[0]);
      if (opts.note) body.appendChild(h('p', { class: 'wg-api-note' }, opts.note));
      body.appendChild(sel); body.appendChild(content);
      ui.dialog({ title: title || 'API', body, width: '640px', buttons: [{ label: 'Schließen', primary: true }] });
    }
  }
  WG.BaseApp = BaseApp;
})();
