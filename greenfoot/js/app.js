/* W9K Worlds – Greenfoot-spezifischer Teil der IDE (Welt, Simulation, Klassenbaum) auf Basis von WG.BaseApp */
(function () {
  'use strict';
  WG.GF_COORDS_MIN_CELL = 10; // Koordinaten-Knopf und Gitter erst ab dieser Zellgröße (Rasterwelten)
  const LERNVIDEOS = false; // Hilfe-Menü: Lernvideos anzeigen (aus, bis sie mit dem neuen Namen neu gebaut sind)
  const { h } = WG.ui;
  const ui = WG.ui, rt = WG.rt, gf = WG.gf;

  const ZOOM = [0.25, 0.33, 0.5, 0.67, 0.75, 0.9, 1, 1.25, 1.5, 2, 3, 4]; // Stufen für − / +
  class App extends WG.BaseApp {
    constructor() {
      super();
      this.appName = 'W9K Worlds'; this.appKind = 'greenfoot'; this.logoIcon = 'greenfoot-icon-32.png';
      this.labels = { project: 'Szenario', projectPl: 'Szenarien', newProject: 'Neues Szenario', projectMenu: 'Szenario', defaultName: 'MeinSzenario' };
      this.sim = gf.Greenfoot.$sim; this.runner = this.sim;
      this.worldClassName = null; this.hoverActor = null; this.dragActor = null; this.placing = null; this.lastCreated = null; this.stampMode = false; this.shiftDown = false; this.hoverCell = null;
    }
    async initApp() {
      this.hookSim(); this.hookInput(); this.hookZoom();
      gf.images.defaultActor = await gf.images.load('__default_actor__', WG.ICONS['greenfoot-icon-32.png']);
    }
    get mainFocusEl() { return this.canvas; }
    get hangTip() { return 'Tipp: Prüfe while-/for-Schleifen auf eine Abbruchbedingung. Für Animationen Greenfoot.delay() in act() verwenden.'; }
    get libHint() { return 'Java-/Greenfoot-Bibliothek'; }
    get bundledExamples() { return WG.SCENARIOS; }
    get zipAccept() { return '.zip,.gfar,application/zip'; }
    get objectRefHint() { return 'Klassenname oder Klassenname#Nummer aus der Welt'; }
    extraTopMenus() { return [h('button', { class: 'wg-menubtn', onClick: e => this.controlMenu(e.currentTarget) }, 'Steuerung ▾')]; }
    emptyProject(name) {
      const p = new WG.Project({ name, kind: 'greenfoot' });
      p.files['MyWorld.java'] = WG.TEMPLATES.world('MyWorld', 'World');
      p.props['class.MyWorld.superclass'] = 'greenfoot.World'; p.props['world.lastInstantiated'] = 'MyWorld';
      return p;
    }

    // ------------------------------------------------------------ Layout
    buildCenter() {
      return h('div', { class: 'wg-main' },
        h('div', { class: 'wg-worldpane wg-mainpane' },
          h('div', { class: 'wg-worldarea' },
            this.worldScroll = h('div', { class: 'wg-worldscroll' },
              this.worldWrap = h('div', { class: 'wg-worldwrap' },
                this.canvas = h('canvas', { class: 'wg-world', tabindex: '0', width: 600, height: 400 }),
                this.overlay = h('canvas', { class: 'wg-world-overlay', width: 600, height: 400 }),
                this.worldMsg = h('div', { class: 'wg-worldmsg' }, 'Kein Szenario geladen'))),
            // Zoom der Welt (nur Anzeige): − / Prozent / + / Einpassen; außerdem Strg/⌘ + Mausrad und zwei Finger am iPad
            h('div', { class: 'wg-zoombar', role: 'group', 'aria-label': 'Zoom der Welt' },
              h('button', { class: 'wg-btn small', title: 'Welt verkleinern (Strg/⌘ + Mausrad, iPad: zwei Finger zusammenziehen)', 'aria-label': 'Welt verkleinern', onClick: () => this.zoomStep(-1) }, '−'),
              this.zoomLbl = h('button', { class: 'wg-btn small wg-zoomlbl', title: 'Auf 100 % setzen', onClick: () => this.setZoom(1) }, '100 %'),
              h('button', { class: 'wg-btn small', title: 'Welt vergrößern (Strg/⌘ + Mausrad, iPad: zwei Finger auseinanderziehen)', 'aria-label': 'Welt vergrößern', onClick: () => this.zoomStep(1) }, '+'),
              this.zoomFitBtn = h('button', { class: 'wg-btn small', title: 'Automatisch: 100 %, verkleinert, wenn die Welt nicht ganz hineinpasst', 'aria-label': 'Welt einpassen', onClick: () => this.setZoom('auto') }, '⤢'))),
          h('div', { class: 'wg-controls' },
            this.btnAct = h('button', { class: 'wg-btn ctl', title: 'Einen Act-Zyklus ausführen', onClick: () => this.sim.act() }, '▶| Act'),
            this.btnRun = h('button', { class: 'wg-btn ctl primary', title: 'Simulation starten/pausieren', onClick: () => this.toggleRun() }, '▶ Run'),
            this.btnReset = h('button', { class: 'wg-btn ctl', title: 'Welt neu erzeugen', onClick: () => this.resetWorld() }, '↺ Reset'),
            this.btnSaveWorld = h('button', { class: 'wg-btn ctl', title: 'Interaktiv erzeugte/verschobene Objekte als prepare()-Methode in die Welt-Klasse schreiben (wie „Save the World“ in Greenfoot)', onClick: () => this.saveWorld() }, '💾 Welt speichern'),
            this.btnCoords = h('button', { class: 'wg-btn ctl', title: 'Koordinaten anzeigen: Nummern der Felder einblenden (x nach rechts, y nach unten, gezählt ab 0) – ändert nichts an der Welt', onClick: () => this.setCoords(!this.coords), 'aria-label': 'Koordinaten anzeigen' }, '⌗ x|y'),
            this.btnStamp = h('button', { class: 'wg-btn ctl', title: 'Stempel-Modus: jeder Klick/Tipp in die Welt erzeugt ein weiteres Objekt der zuletzt erzeugten Klasse (am Desktop auch: Shift gedrückt halten). Esc beendet.', onClick: () => this.setStampMode(!this.stampMode) }, '🖊 Stempel'),
            h('span', { class: 'wg-speedlabel' }, 'Geschwindigkeit'),
            this.speedSlider = h('input', { type: 'range', min: 1, max: 100, value: 50, class: 'wg-speed', onInput: e => this.sim.setSpeed(+e.target.value) }),
            h('span', { class: 'wg-spacer' }),
            this.statusLabel = h('span', { class: 'wg-status' }, ''))),
        this.sidebar = h('div', { class: 'wg-sidebar' },
          h('div', { class: 'wg-sidebar-head' }, 'Klassen', h('span', { class: 'wg-spacer' }), h('button', { class: 'wg-btn small', title: 'Neue Klasse anlegen', onClick: () => this.newClassDialog() }, '+ Klasse'),
            h('button', { class: 'wg-btn small wg-side-toggle', title: 'Klassenleiste einklappen (mehr Platz für die Welt)', 'aria-label': 'Klassenleiste einklappen', onClick: () => this.setSidebarCollapsed(true) }, '›')),
          // eingeklappt: schmaler Streifen mit Ausklappen und Kompilieren (zeigt den Kompilierstand als ⚙/✓/✗)
          h('div', { class: 'wg-side-strip' },
            h('button', { class: 'wg-btn small', title: 'Klassenleiste ausklappen', 'aria-label': 'Klassenleiste ausklappen', onClick: () => this.setSidebarCollapsed(false) }, '‹'),
            h('span', { class: 'wg-side-label', title: 'Klassenleiste ausklappen', onClick: () => this.setSidebarCollapsed(false) }, 'Klassen'),
            this.btnCompileMini = h('button', { class: 'wg-btn primary wg-compile-mini', title: 'Alle Klassen kompilieren (Strg+K)', 'aria-label': 'Kompilieren', onClick: () => this.compile() }, '⚙')),
          this.diagram = h('div', { class: 'wg-diagram' }),
          h('div', { class: 'wg-sidebar-foot' },
            this.btnCompile = h('button', { class: 'wg-btn primary wide', title: 'Alle Klassen kompilieren (Strg+K)', onClick: () => this.compile() }, '⚙ Kompilieren'),
            this.compileStatus = h('div', { class: 'wg-compile-status' }, ''))));
    }
    afterLayoutChange() { this.layoutWorld(); }
    /** Klassenleiste ein-/ausklappen; beim Start immer ausgeklappt (wird bewusst nicht gespeichert) */
    setSidebarCollapsed(c) {
      this.sidebarCollapsed = !!c; document.body.classList.toggle('side-collapsed', this.sidebarCollapsed);
      this.afterLayoutChange(); window.dispatchEvent(new Event('resize'));
    }
    editMenuItems() { return [{ label: (this.sidebarCollapsed ? '' : '✓ ') + 'Klassenleiste anzeigen', action: () => this.setSidebarCollapsed(!this.sidebarCollapsed) }, this.strictImportsMenuItem()]; }

    // ------------------------------------------------------------ Hooks
    projectLoaded(proj) {
      this.sim.world = null; this.worldClassName = null;
      this.setCoords(this.coordsPref(proj), true);
      const s = parseInt(proj.props['simulation.speed']); if (s >= 1 && s <= 100) { this.sim.setSpeed(s); this.speedSlider.value = s; }
    }
    async beforeCompile() {
      gf.images.clear(); gf.sounds.clear();
      for (const [n, url] of Object.entries(this.project.images)) { try { await gf.images.load(n, url); } catch (e) { this.terminalWrite('Warnung: Bild ' + n + ' konnte nicht geladen werden\n', 'err'); } }
      for (const [n, url] of Object.entries(this.project.sounds)) gf.sounds.map.set(n, url);
      for (const cls of this.project.classNames()) { const img = this.project.classImage(cls); if (img) gf.images.classImages.set(cls, img); }
    }
    afterCompileSuccess() { this.resetWorld(); }
    afterCompileFailure() { this.setWorldMessage('Kompilierfehler – siehe Editor/Terminal'); }
    resolveObjectRef(text) {
      const w = this.sim.world; if (!w) return undefined;
      const mm = /^([\w$]+)(?:#(\d+))?$/.exec(text); if (!mm) return undefined;
      const list = w.$objects.filter(a => a.constructor.$javaName === mm[1]); const idx = mm[2] ? parseInt(mm[2]) - 1 : 0;
      return list[idx] || undefined;
    }
    inspectExtraFields(obj) {
      if (obj instanceof gf.Actor) return [{ name: 'x', type: 'int', get: () => obj.$x }, { name: 'y', type: 'int', get: () => obj.$y }, { name: 'rotation', type: 'int', get: () => obj.$rotation }, { name: 'image', type: 'GreenfootImage', get: () => obj.$image }];
      if (obj instanceof gf.World) return [{ name: 'width', type: 'int', get: () => obj.$width }, { name: 'height', type: 'int', get: () => obj.$height }, { name: 'cellSize', type: 'int', get: () => obj.$cellSize }, { name: 'objects', type: 'int', get: () => obj.$objects.length }];
      return [];
    }
    formatInspectValue(v) { if (v instanceof gf.GreenfootImage) return 'GreenfootImage ' + v.w + 'x' + v.h; return null; }
    onMethodInvoked(target, m, args) {
      if (m.ret === 'void' && !m.async) { const isWorld = target instanceof gf.World; this.record({ kind: 'call', actor: isWorld ? null : target, method: m.name, args: args.map((a, i) => (a && typeof a === 'object' && a instanceof gf.Actor) ? { ref: a } : this.javaLiteral(a, m.params[i])) }); }
    }
    afterInvoke() { this.repaint(); }
    askDialog(prompt) {
      return new Promise(resolve => {
        const inp = h('input', { type: 'text', class: 'wg-input' });
        ui.dialog({ title: 'Eingabe (Greenfoot.ask)', body: h('div', null, h('div', { class: 'wg-label' }, prompt), inp), buttons: [{ label: 'OK', primary: true, action: () => inp.value }] }).then(v => resolve(v === null ? '' : v));
      });
    }
    extraProjectMenuItems() { return [{ label: 'Bilder & Sounds verwalten…', action: () => this.mediaDialog() }]; }
    helpMenuItems() {
      return [
        // Einführung für SuS (tutorial/, Quellen: tools/tutorials/) – eigener Tab: das Arbeitsblatt-Fenster schließt beim Projektwechsel,
        // das Tutorial lässt aber Projekte wechseln, anlegen und importieren
        { label: '📘 Einführung (Tutorial)', action: () => window.open('tutorial/W9K-Worlds.html', '_blank', 'noopener') },
        // Lernvideos vorübergehend ausgeblendet: werden mit dem neuen Namen neu gebaut (OFFEN L0). Danach LERNVIDEOS = true setzen
        // und die Dateien wieder nach tutorial/W9K-Worlds-Video-1.html / -2.html legen (alte Fassung: tools/tutorials/webgreenfoot/video/alt/).
        ...(LERNVIDEOS ? [
          { label: '🎬 Lernvideo 1: Bedienen und programmieren', action: () => window.open('tutorial/W9K-Worlds-Video-1.html', '_blank', 'noopener') },
          { label: '🎬 Lernvideo 2: Sichern, öffnen, neues Szenario', action: () => window.open('tutorial/W9K-Worlds-Video-2.html', '_blank', 'noopener') },
        ] : []),
        '-',
        { label: 'Greenfoot-API (Klassenübersicht)', action: () => this.showApiDoc('Greenfoot', ['Greenfoot', 'Actor', 'World', 'GreenfootImage', 'Color', 'Font', 'MouseInfo', 'GreenfootSound', 'UserInfo'], 'greenfoot.', 'Greenfoot-API') },
        { label: 'Tastatur-Tasten für isKeyDown', action: () => ui.alert('Tastennamen', 'Pfeiltasten: "up", "down", "left", "right"\nLeertaste: "space", Enter: "enter", Escape: "escape"\nBuchstaben/Ziffern: "a" … "z", "0" … "9" (klein geschrieben)\nWeitere: "shift", "control", "alt", "tab", "backspace", "delete", "F1" … "F12"') },
      ];
    }
    aboutDialog() {
      ui.alert('Über W9K Worlds', h('div', null,
        this.versionBox(),
        this.maintainerBox(),
        h('p', null, 'W9K Worlds (früher „WebGreenfoot“) ist ein Web-Fork von Greenfoot 3.9.0 (k-pet-group/BlueJ-Greenfoot). Java-Code wird vollständig im Browser kompiliert (nach JavaScript übersetzt) und ausgeführt – ohne Server, ohne externe Dienste.'),
        h('p', null, 'Szenarien werden lokal im Browser (IndexedDB) gespeichert und können als Greenfoot-kompatible ZIP-Dateien exportiert werden.'),
        h('p', null, 'Lizenz: GNU GPL Version 3 oder später, mit Classpath Exception – eigene Programme müssen nicht unter der GPL stehen. Bildbibliothek und Beispielszenarien stammen aus Greenfoot (King\'s College London, GPL). Enthält CodeMirror 5 (MIT), JSZip (MIT) und PDF.js (Apache 2.0).'),
        h('p', { class: 'wg-small' }, 'Unabhängiges Projekt von W9K – nicht verbunden mit dem Greenfoot-Team oder King\'s College London; „Greenfoot“ wird nur beschreibend genannt. Kostenlos und ohne Gewähr.'),
        h('p', { class: 'wg-small' }, 'Unterstützte Java-Teilmenge: Klassen, Vererbung, Interfaces, Enums, Records, Generics (vereinfacht), Arrays, Collections (ArrayList, HashMap, HashSet …), Strings, Math, Lambdas (einfach), Exceptions, switch, for-each, Greenfoot.delay()/ask() in act-Methoden.')));
    }
    async handleDroppedFiles(files) {
      const imgs = files.filter(f => WG.Project.IMG_RE.test(f.name)); const snds = files.filter(f => WG.Project.SND_RE.test(f.name));
      for (const f of imgs) this.project.images[f.name] = await ui.readAsDataURL(f); for (const f of snds) this.project.sounds[f.name] = await ui.readAsDataURL(f);
      if (imgs.length || snds.length) { ui.toast(`${imgs.length} Bild(er), ${snds.length} Sound(s) hinzugefügt`); this.scheduleSave(); await this.compile(true); }
      await super.handleDroppedFiles(files);
    }

    // ------------------------------------------------------------ Welt
    worldClasses() { return this.meta ? Object.values(this.meta).filter(m => m.kind === 'world' && !m.isAbstract) : []; }
    pickWorldClass() {
      const ws = this.worldClasses(); if (!ws.length) return null;
      const last = this.project.props['world.lastInstantiated'];
      return ws.find(w => w.name === last && w.ctors.some(c => c.params.length === 0)) || ws.find(w => w.ctors.some(c => c.params.length === 0)) || null;
    }
    resetWorld() {
      this.sim.discard(); this.placing = null; this.dragActor = null; this.hoverActor = null;
      if (!this.classes) { this.sim.world = null; this.repaint(); this.updateControls(); return; }
      const wc = this.pickWorldClass();
      if (!wc) { this.sim.world = null; this.setWorldMessage(this.worldClasses().length ? 'Die Welt-Klasse braucht einen Konstruktor ohne Parameter (Rechtsklick auf die Klasse → new …)' : 'Keine Welt-Klasse vorhanden – lege eine Unterklasse von World an'); this.repaint(); this.updateControls(); return; }
      this.instantiateWorld(wc, wc.ctors.find(c => c.params.length === 0).index, []);
    }
    instantiateWorld(wc, ctorIndex, args) {
      this.sim.discard();
      rt.$resetHang();
      let w;
      try { const C = this.classes[wc.name]; w = new C(ctorIndex, ...args); }
      catch (e) { const je = rt.$wrap(e); this.reportRuntimeError(je, this.sim.mapStack(e), 'im Konstruktor von ' + wc.name); this.sim.world = null; this.repaint(); this.updateControls(); return; }
      this.worldClassName = wc.name; this.project.props['world.lastInstantiated'] = wc.name; this.scheduleSave();
      rt.$flushOut();
      this.recording = []; this.recordVars = new Map(); this.worldChanged = false;
      this.sim.setWorld(w);
      this.setWorldMessage(null);
      this.repaint(); this.updateControls();
    }
    setWorldMessage(msg) { this.worldMsg.textContent = msg || ''; this.worldMsg.style.display = msg ? '' : 'none'; }
    // ------------------------------------------------------------ Zoom der Welt (nur Darstellung; Canvas behält seine Pixelgröße)
    // 'auto' (Standard) = 100 %, aber verkleinert, wenn die Welt nicht in den Bereich passt; Zahl = fester Faktor. Merkt sich der Browser.
    zoomPref() { try { const v = localStorage.getItem('wg.gf.zoom'); if (v && v !== 'auto' && +v > 0) return +v; } catch (e) { } return 'auto'; }
    get zoomEff() {
      const W = this.canvas.width, H = this.canvas.height, z = this.zoom || 'auto';
      if (z !== 'auto') return z;
      const sc = this.worldScroll, pad = 2 * (parseFloat(getComputedStyle(sc).paddingLeft) || 0);
      const aw = sc.clientWidth - pad, ah = sc.clientHeight - pad;
      if (aw <= 0 || ah <= 0) return 1;
      return Math.max(0.1, Math.min(1, aw / W, ah / H));
    }
    setZoom(z, keep) {
      const Z = ZOOM;
      this.zoom = z === 'auto' ? 'auto' : Math.max(Z[0], Math.min(Z[Z.length - 1], z));
      try { localStorage.setItem('wg.gf.zoom', String(this.zoom === 'auto' ? 'auto' : Math.round(this.zoom * 1000) / 1000)); } catch (e) { }
      this.layoutWorld(keep);
    }
    zoomStep(dir) {
      const Z = ZOOM, cur = this.zoomEff;
      const next = dir > 0 ? Z.find(v => v > cur + 0.001) : [...Z].reverse().find(v => v < cur - 0.001);
      if (next) this.setZoom(next);
    }
    /** keep = {clientX, clientY, wx, wy}: diesen Weltpunkt (Canvas-Pixel) unter dem Finger/der Maus halten */
    layoutWorld(keep) {
      const W = this.canvas.width, H = this.canvas.height, z = this.zoomEff;
      const cw = Math.round(W * z) + 'px', ch = Math.round(H * z) + 'px';
      for (const c of [this.canvas, this.overlay]) { c.style.width = cw; c.style.height = ch; }
      this.worldWrap.style.width = cw; this.worldWrap.style.height = ch;
      if (this.zoomLbl) { this.zoomLbl.textContent = Math.round(z * 100) + ' %'; this.zoomFitBtn.classList.toggle('active', (this.zoom || 'auto') === 'auto'); }
      if (keep) { const r = this.canvas.getBoundingClientRect(); this.worldScroll.scrollLeft += r.left + keep.wx * z - keep.clientX; this.worldScroll.scrollTop += r.top + keep.wy * z - keep.clientY; }
    }
    /** Weltpunkt unter einer Bildschirmposition (für Zoom um die Maus/die Finger) */
    worldPointAt(clientX, clientY) { const r = this.canvas.getBoundingClientRect(), z = r.width / this.canvas.width || 1; return { clientX, clientY, wx: (clientX - r.left) / z, wy: (clientY - r.top) / z }; }
    hookZoom() {
      this.zoom = this.zoomPref();
      const sc = this.worldScroll;
      if (window.ResizeObserver) new ResizeObserver(() => { if ((this.zoom || 'auto') === 'auto') this.layoutWorld(); }).observe(sc);
      // Strg/⌘ + Mausrad (auch Trackpad-Pinch in Chrome/Firefox) – stufenlos um den Mauszeiger
      sc.addEventListener('wheel', e => {
        if (!e.ctrlKey && !e.metaKey) return;
        e.preventDefault();
        const k = this.worldPointAt(e.clientX, e.clientY);
        this.setZoom(this.zoomEff * Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) / 300), k);
      }, { passive: false });
      // Safari (macOS-Trackpad/iPad): eigene Gesten-Events → Seitenzoom verhindern, Welt zoomen
      let g0 = null;
      sc.addEventListener('gesturestart', e => { e.preventDefault(); g0 = this.zoomEff; });
      sc.addEventListener('gesturechange', e => { e.preventDefault(); if (g0 && !this.touch2) this.setZoom(g0 * e.scale, this.worldPointAt(e.clientX, e.clientY)); });
      sc.addEventListener('gestureend', e => { e.preventDefault(); g0 = null; });
      // zwei Finger: verschieben (scrollen) und zoomen – unabhängig vom Scroll-Verhalten der iPadOS-Version
      const mid = t => ({ x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 });
      const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY) || 1;
      sc.addEventListener('touchstart', e => {
        if (e.touches.length !== 2) return;
        if (this.cancelPress) this.cancelPress();
        const m = mid(e.touches);
        this.touch2 = { d: dist(e.touches), z: this.zoomEff, k: this.worldPointAt(m.x, m.y) };
        e.preventDefault();
      }, { passive: false, capture: true });
      sc.addEventListener('touchmove', e => {
        if (!this.touch2 || e.touches.length !== 2) return;
        e.preventDefault();
        const m = mid(e.touches), t = this.touch2;
        this.setZoom(t.z * dist(e.touches) / t.d, { clientX: m.x, clientY: m.y, wx: t.k.wx, wy: t.k.wy });
      }, { passive: false, capture: true });
      const end = e => { if (this.touch2 && e.touches.length < 2) this.touch2 = null; };
      sc.addEventListener('touchend', end, { capture: true }); sc.addEventListener('touchcancel', end, { capture: true });
    }
    repaint() {
      const w = this.sim.world;
      if (!w) { this.canvas.width = 600; this.canvas.height = 400; this.overlay.width = 600; this.overlay.height = 400; const ctx = this.canvas.getContext('2d'); ctx.fillStyle = '#e9e9e9'; ctx.fillRect(0, 0, 600, 400); this.layoutWorld(); return; }
      gf.renderWorld(w, this.canvas);
      if (this.overlay.width !== this.canvas.width || this.overlay.height !== this.canvas.height) { this.overlay.width = this.canvas.width; this.overlay.height = this.canvas.height; }
      this.layoutWorld();
      this.drawOverlay();
    }
    // ------------------------------------------------------------ Koordinaten der Felder (nur Anzeige, nicht Teil der Welt)
    // Voreinstellung je Szenario: project.greenfoot „webgreenfoot.coordinates=true“ (Greenfoot am PC ignoriert die Zeile);
    // die eigene Wahl merkt sich der Browser je Projekt (wg.gf.coords).
    coordsPref(proj) {
      try { const m = JSON.parse(localStorage.getItem('wg.gf.coords') || '{}'); if (proj && typeof m[proj.id] === 'boolean') return m[proj.id]; } catch (e) { }
      return !!(proj && proj.props && proj.props['webgreenfoot.coordinates'] === 'true');
    }
    setCoords(on, silent) {
      this.coords = !!on;
      if (this.btnCoords) { this.btnCoords.classList.toggle('active', this.coords); this.btnCoords.setAttribute('aria-pressed', this.coords ? 'true' : 'false'); }
      if (!silent && this.project) try { const m = JSON.parse(localStorage.getItem('wg.gf.coords') || '{}'); m[this.project.id] = this.coords; const ks = Object.keys(m); while (ks.length > 200) delete m[ks.shift()]; localStorage.setItem('wg.gf.coords', JSON.stringify(m)); } catch (e) { }
      this.drawOverlay();
    }
    setCoordsDefault(on) {
      if (!this.project) return;
      if (on) this.project.props['webgreenfoot.coordinates'] = 'true'; else delete this.project.props['webgreenfoot.coordinates'];
      this.scheduleSave(); if (on && !this.coords) this.setCoords(true);
    }
    /** Feldkoordinaten lohnen sich nur in Rasterwelten: ab dieser Zellgröße (Pixelwelten mit Zellgröße 1 haben keine Felder) */
    coordsAvailable(w) { return !!(w && w.$cellSize >= WG.GF_COORDS_MIN_CELL); }
    updateCoordsButton(w) {
      if (!this.btnCoords) return;
      const ok = this.coordsAvailable(w);
      this.btnCoords.style.display = ok ? '' : 'none';
      if (!ok && this.hoverCell && this.coords) this.hoverCell = null;
    }
    drawCoords(ctx, w) {
      const cs = w.$cellSize, W = w.$width, H = w.$height;
      const c = this.hoverCell, inside = c && c.x >= 0 && c.y >= 0 && c.x < W && c.y < H;
      ctx.save();
      if (cs >= WG.GF_COORDS_MIN_CELL) {
        // dünnes Gitter, hell und dunkel übereinander – auf jedem Hintergrund sichtbar
        ctx.lineWidth = 1;
        for (const [col, off] of [['rgba(0,0,0,0.28)', 0.5], ['rgba(255,255,255,0.35)', 1.5]]) {
          ctx.strokeStyle = col; ctx.beginPath();
          for (let x = 1; x < W; x++) { ctx.moveTo(x * cs + off - 1, 0); ctx.lineTo(x * cs + off - 1, H * cs); }
          for (let y = 1; y < H; y++) { ctx.moveTo(0, y * cs + off - 1); ctx.lineTo(W * cs, y * cs + off - 1); }
          ctx.stroke();
        }
        const fs = Math.max(9, Math.min(14, Math.round(cs * 0.3)));
        ctx.font = '600 ' + fs + 'px -apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
        const pill = (t, x, y, hot) => {
          const tw = ctx.measureText(t).width + 6, th = fs + 4;
          ctx.fillStyle = hot ? 'rgba(30,90,200,0.92)' : 'rgba(20,24,32,0.62)'; ctx.fillRect(Math.round(x - tw / 2), Math.round(y - th / 2), Math.round(tw), th);
          ctx.fillStyle = '#fff'; ctx.fillText(t, x, y + 0.5);
        };
        // Spalten oben (Mitte der Zelle), Zeilen links (Mitte); y = 0 unten links in Feld (0|0); bei kleinen Zellen nur jede 5.
        const step = cs >= 20 ? 1 : 5, lx = Math.max(fs * 0.7, ctx.measureText(String(H - 1)).width / 2 + 5);
        for (let x = 0; x < W; x += step) pill(String(x), x * cs + cs / 2, fs / 2 + 3, inside && c.x === x);
        for (let y = step; y < H; y += step) pill(String(y), lx, y * cs + cs / 2, inside && c.y === y);
        if (cs >= 2 * fs + 10) pill('0', lx, cs - fs / 2 - 3, inside && c.y === 0);
        if (inside) { ctx.strokeStyle = 'rgba(30,90,200,0.95)'; ctx.lineWidth = 2; ctx.setLineDash([]); ctx.strokeRect(c.x * cs + 1, c.y * cs + 1, cs - 2, cs - 2); }
      }
      if (inside) {
        // Schild „x = 1 | y = 4“ am Feld (rechts oben daneben, am Rand nach innen geklappt)
        const t = 'x = ' + c.x + ' | y = ' + c.y, fs = 13;
        ctx.font = '700 ' + fs + 'px -apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
        const tw = ctx.measureText(t).width + 12, th = fs + 9, cw = W * cs, ch = H * cs;
        const px = cs > 1 ? c.x * cs + cs : c.x + 12, py = cs > 1 ? c.y * cs - th / 2 : c.y - th - 6;
        const x = px + tw + 2 > cw ? (cs > 1 ? c.x * cs - tw - 2 : c.x - tw - 12) : px + 2, y = Math.max(2, Math.min(ch - th - 2, py));
        ctx.fillStyle = 'rgba(30,90,200,0.95)'; ctx.fillRect(Math.round(x), Math.round(y), Math.round(tw), th);
        ctx.fillStyle = '#fff'; ctx.fillText(t, Math.round(x + 6), Math.round(y + th / 2) + 0.5);
      }
      ctx.restore();
    }
    drawOverlay() {
      const ctx = this.overlay.getContext('2d'); ctx.clearRect(0, 0, this.overlay.width, this.overlay.height);
      const w = this.sim.world; this.updateCoordsButton(w); if (!w) return;
      if (this.coords && this.coordsAvailable(w)) this.drawCoords(ctx, w);
      const a = this.dragActor || (!this.sim.running ? this.hoverActor : null);
      if (a && a.$world === w && a.$image) {
        const b = a.$getBounds(); ctx.save(); ctx.strokeStyle = 'rgba(30,120,255,0.9)'; ctx.lineWidth = 2; ctx.setLineDash([4, 3]);
        if (b.corners && a.$rotation) { ctx.beginPath(); b.corners.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.stroke(); } else ctx.strokeRect(b.x, b.y, b.w, b.h);
        ctx.restore();
      }
      if (!this.placing && this.hoverCell && !this.sim.running && this.lastCreated && (this.stampMode || this.shiftDown)) {
        const img = this.stampImage(); const cs = w.$cellSize; const cx = this.hoverCell.x * cs + cs / 2, cy = this.hoverCell.y * cs + cs / 2;
        ctx.save(); ctx.globalAlpha = 0.55; if (img) ctx.drawImage(img.img || img.canvas, Math.round(cx - img.w / 2), Math.round(cy - img.h / 2)); else { ctx.fillStyle = '#4a90e2'; ctx.fillRect(cx - 4, cy - 4, 8, 8); } ctx.restore();
      }
      if (this.placing && this.placing.pos) {
        const p = this.placing; const img = p.actor.$image; const cs = w.$cellSize; const cx = p.pos.x * cs + cs / 2, cy = p.pos.y * cs + cs / 2;
        ctx.save(); ctx.globalAlpha = 0.7; if (img) ctx.drawImage(img.canvas, Math.round(cx - img.w / 2), Math.round(cy - img.h / 2)); else { ctx.fillStyle = '#4a90e2'; ctx.fillRect(cx - 4, cy - 4, 8, 8); } ctx.restore();
      }
    }
    updateControls() {
      if (!this.btnRun) return;
      const running = this.sim.running, hasWorld = !!this.sim.world;
      this.btnRun.textContent = running ? '⏸ Pause' : '▶ Run';
      this.btnRun.disabled = !hasWorld; this.btnAct.disabled = !hasWorld || running; this.btnReset.disabled = !this.classes;
      this.btnSaveWorld.disabled = !hasWorld || running || !this.worldChanged;
      if (this.lastCreated && !(this.meta && this.meta[this.lastCreated.meta.name])) { this.lastCreated = null; this.stampMode = false; }
      this.btnStamp.disabled = !hasWorld || running || !this.lastCreated;
      this.btnStamp.textContent = '🖊 Stempel' + (this.lastCreated ? ': ' + this.lastCreated.meta.simpleName : '');
      this.btnStamp.classList.toggle('active', this.stampMode && !this.btnStamp.disabled);
      this.canvas.classList.toggle('stamp', this.stampMode && !this.btnStamp.disabled);
      this.speedSlider.value = this.sim.speed;
      this.statusLabel.textContent = hasWorld ? (running ? (this.sim.invokeMode ? 'Methode läuft…' : 'Läuft') : 'Pausiert') : '';
      this.canvas.classList.toggle('running', running);
    }
    toggleRun() { if (this.sim.running) this.sim.pause(); else { this.canvas.focus(); this.sim.start(); } }
    hookSim() {
      const sim = this.sim;
      sim.onRepaint = () => this.repaint();
      sim.onWorldChanged = w => { if (w) { this.worldClassName = w.constructor.$javaName; this.setWorldMessage(null); } this.repaint(); this.updateControls(); };
    }
    hookRunner() {
      super.hookRunner();
      const sim = this.sim;
      sim.onStateChange = () => { this.updateControls(); if (this.project && this.project.props['simulation.speed'] !== String(sim.speed)) { this.project.props['simulation.speed'] = String(sim.speed); this.scheduleSave(); } };
    }

    // ------------------------------------------------------------ Eingabe (Welt-Canvas)
    cellFromEvent(e) {
      const w = this.sim.world; if (!w) return null;
      const r = this.canvas.getBoundingClientRect();
      const px = (e.clientX - r.left) * (this.canvas.width / r.width), py = (e.clientY - r.top) * (this.canvas.height / r.height);
      const cs = w.$cellSize;
      return { px, py, x: Math.floor(px / cs), y: Math.floor(py / cs) };
    }
    hookInput() {
      // Pointer Events statt Maus-Events: so funktionieren Maus, Stift und Touch (iPad) gleich.
      // Touch kennt keinen Rechtsklick → Kontextmenü per langem Drücken (~500 ms) oder kurzem Tippen auf ein Objekt (nur pausiert).
      const cv = this.canvas; const sim = this.sim;
      const LONG_PRESS_MS = 500, MOVE_TOL = 10; // px (CSS) Bewegungstoleranz, bis ein Druck als Ziehen gilt
      cv.addEventListener('contextmenu', e => e.preventDefault());
      // iOS: nach einem Touch synthetische Maus-Events (mousedown/mouseup/click) unterdrücken –
      // sie würden das gerade per Long-Press geöffnete Menü sofort wieder schließen.
      cv.addEventListener('touchend', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
      let pressPos = null, pressActor = null, dragging = false, pressId = null, pressClient = null, isTouch = false, longTimer = null, menuShown = false, stamping = false;
      let lastClick = { t: 0, x: -1, y: -1, n: 0 };
      const clickCount = (c) => { const now = performance.now(); lastClick.n = (now - lastClick.t < 400 && lastClick.x === c.x && lastClick.y === c.y) ? lastClick.n + 1 : 1; lastClick.t = now; lastClick.x = c.x; lastClick.y = c.y; return lastClick.n; };
      const clearLong = () => { if (longTimer) { clearTimeout(longTimer); longTimer = null; } };
      const moved = e => pressClient && (Math.abs(e.clientX - pressClient.x) > MOVE_TOL || Math.abs(e.clientY - pressClient.y) > MOVE_TOL);
      const showMenu = (actor, x, y) => {
        menuShown = true; clearLong();
        if (this.dragActor) { this.dragActor = null; this.drawOverlay(); }
        this.objectMenu(actor, sim.world, x, y);
      };
      // zweiter Finger (Zoom/Verschieben): angefangenes Ziehen/Long-Press verwerfen, Objekt zurück an den Start
      this.cancelPress = () => {
        clearLong();
        if (this.dragActor) { const a = this.dragActor; this.dragActor = null; if (dragging && this.dragStart && a.$world) { try { a.setLocation(this.dragStart.x, this.dragStart.y); } catch (err) { } } this.repaint(); }
        if (pressId !== null) { try { cv.releasePointerCapture(pressId); } catch (err) { } }
        pressPos = null; pressActor = null; dragging = false; pressId = null; pressClient = null; stamping = false; menuShown = true;
      };
      cv.addEventListener('pointerdown', e => {
        if (this.touch2) return;
        if (!e.isPrimary || pressId !== null) return;
        cv.focus();
        const c = this.cellFromEvent(e); if (!c) return;
        const w = sim.world;
        isTouch = e.pointerType !== 'mouse'; menuShown = false;
        if (this.coords) { this.hoverCell = { x: c.x, y: c.y }; this.drawOverlay(); } // Touch: Antippen zeigt das Feld
        if (this.placing) { if (e.button === 0) this.finishPlacing(c); else this.placing = null; this.drawOverlay(); return; }
        const actor = w.$actorAtPixel(c.px, c.py);
        pressPos = c; pressActor = actor; dragging = false; pressId = e.pointerId; pressClient = { x: e.clientX, y: e.clientY };
        try { cv.setPointerCapture(e.pointerId); } catch (err) { }
        if (sim.running) { sim.mouseEvent('pressed', c.x, c.y, e.button + 1, actor, 1); return; }
        if (e.button === 0 && this.lastCreated && (e.shiftKey || this.stampMode)) { stamping = true; this.stampAt(c); return; } // Shift+Klick / Stempel: Objekt der zuletzt erzeugten Klasse hinzufügen
        if (e.button === 2) { showMenu(actor, e.clientX, e.clientY); return; }
        if (e.button === 0 && actor) { this.dragActor = actor; this.dragStart = { x: actor.$x, y: actor.$y }; this.dragOffset = { dx: c.x - actor.$x, dy: c.y - actor.$y }; this.drawOverlay(); }
        if (isTouch) { const x = e.clientX, y = e.clientY; longTimer = setTimeout(() => { longTimer = null; if (pressId !== null && !dragging && !sim.running) showMenu(actor, x, y); }, LONG_PRESS_MS); }
      });
      cv.addEventListener('pointermove', e => {
        if (!e.isPrimary || this.touch2) return;
        const c = this.cellFromEvent(e); if (!c) return;
        const w = sim.world;
        if (pressId !== null && longTimer && moved(e)) clearLong();
        if (this.coords && (!this.hoverCell || this.hoverCell.x !== c.x || this.hoverCell.y !== c.y)) { this.hoverCell = { x: c.x, y: c.y }; this.drawOverlay(); }
        if (menuShown) return;
        if (stamping) { if (e.buttons & 1) this.stampAt(c); return; } // Ziehen mit Shift/Stempel: Zelle für Zelle füllen (Labyrinthe)
        if (!this.hoverCell || this.hoverCell.x !== c.x || this.hoverCell.y !== c.y) { this.hoverCell = { x: c.x, y: c.y }; if (this.lastCreated && (this.stampMode || this.shiftDown) && !sim.running) this.drawOverlay(); }
        if (this.placing) { this.placing.pos = { x: c.x, y: c.y }; this.drawOverlay(); return; }
        if (sim.running) {
          if (pressPos && (e.buttons & 1)) { dragging = true; sim.mouseEvent('dragged', c.x, c.y, 1, pressActor, 1); }
          else if (!isTouch) sim.mouseEvent('moved', c.x, c.y, 0, w.$actorAtPixel(c.px, c.py), 0);
          return;
        }
        if (this.dragActor && (e.buttons & 1)) {
          if (!dragging && !moved(e)) return; // Touch: erst ab Bewegungstoleranz ziehen (sonst Tipp/Long-Press)
          dragging = true;
          try { this.dragActor.setLocation(c.x - this.dragOffset.dx, c.y - this.dragOffset.dy); } catch (err) { } this.repaint(); return;
        }
        if (isTouch) return;
        const a = w.$actorAtPixel(c.px, c.py);
        if (a !== this.hoverActor) { this.hoverActor = a; this.drawOverlay(); cv.title = a ? a.constructor.$javaName : ''; }
      });
      const release = (e, cancelled) => {
        if (pressId === null || e.pointerId !== pressId) return;
        clearLong();
        const c = this.cellFromEvent(e);
        if (!cancelled && !menuShown && sim.running && pressPos && c) { const actor = pressActor; if (dragging) sim.mouseEvent('dragEnded', c.x, c.y, e.button + 1, actor, 1); if (!dragging || (Math.abs(c.x - pressPos.x) + Math.abs(c.y - pressPos.y)) === 0) sim.mouseEvent('clicked', c.x, c.y, e.button + 1, actor, clickCount(c)); }
        if (this.dragActor) { const a = this.dragActor; this.dragActor = null; if (this.dragStart && a.$world && (a.$x !== this.dragStart.x || a.$y !== this.dragStart.y)) { this.worldChanged = true; this.updateControls(); } this.repaint(); }
        // Touch: kurzes Tippen auf ein Objekt (ohne Ziehen) öffnet dessen Menü – Ersatz für den Rechtsklick
        if (!cancelled && !menuShown && !stamping && isTouch && !sim.running && !dragging && pressActor && pressActor.$world === sim.world) showMenu(pressActor, e.clientX, e.clientY);
        try { cv.releasePointerCapture(e.pointerId); } catch (err) { }
        pressPos = null; pressActor = null; dragging = false; pressId = null; pressClient = null; stamping = false;
      };
      cv.addEventListener('pointerup', e => release(e, false));
      cv.addEventListener('pointercancel', e => release(e, true));
      cv.addEventListener('pointerleave', e => { if (pressId !== null) return; if (e.pointerType === 'mouse' || !this.coords) { this.hoverCell = null; if (this.coords) this.drawOverlay(); } /* Touch: angetipptes Feld bleibt markiert */ if (this.hoverActor) { this.hoverActor = null; this.drawOverlay(); } if (this.placing) { this.placing.pos = null; this.drawOverlay(); } if (this.stampMode || this.shiftDown) this.drawOverlay(); });
      document.addEventListener('keydown', e => { if (e.key === 'Shift' && !this.shiftDown) { this.shiftDown = true; if (this.lastCreated && !sim.running) { this.drawOverlay(); cv.classList.add('stamp'); } } });
      document.addEventListener('keyup', e => { if (e.key === 'Shift') { this.shiftDown = false; cv.classList.toggle('stamp', this.stampMode && !!this.lastCreated); this.drawOverlay(); } });
      const isTyping = e => e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable || e.target.closest('.CodeMirror'));
      document.addEventListener('keydown', e => {
        if (isTyping(e)) return;
        if (e.target === cv || (sim.running && !document.querySelector('.wg-overlay'))) {
          if (e.key === 'Escape' && this.placing) { this.placing = null; this.drawOverlay(); return; }
          if (e.key === 'Escape' && this.stampMode) { this.setStampMode(false); return; }
          sim.keyDown(e);
          if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'Tab'].includes(e.key) || e.target === cv) if (!e.ctrlKey && !e.metaKey) e.preventDefault();
        }
      });
      document.addEventListener('keyup', e => { if (isTyping(e)) return; sim.keyUp(e); });
      window.addEventListener('blur', () => sim.clearKeys());
    }
    startPlacing(actor, meta) { this.placing = { actor, meta, pos: null }; this.canvas.focus(); ui.toast('Klicke in die Welt, um das Objekt zu platzieren (Esc = abbrechen)'); }
    finishPlacing(c) {
      const p = this.placing; this.placing = null;
      try { this.sim.world.addObject(p.actor, c.x, c.y); rt.$flushOut(); } catch (e) { this.reportRuntimeError(rt.$wrap(e), this.sim.mapStack(e), 'in addObject/addedToWorld'); }
      this.worldChanged = true; this.updateControls();
      this.repaint();
    }

    // ------------------------------------------------------------ Stempel (Shift+Klick / Touch-Modus): weitere Objekte der zuletzt erzeugten Klasse
    rememberCreated(meta, ctorIndex, args) { this.lastCreated = { meta, ctorIndex, args: args || [] }; this.updateControls(); }
    setStampMode(on) {
      this.stampMode = !!on && !!this.lastCreated;
      this.canvas.classList.toggle('stamp', this.stampMode);
      if (this.stampMode) { this.canvas.focus(); ui.toast(`Stempel: Jeder Klick/Tipp in die Welt erzeugt ein neues ${this.lastCreated.meta.simpleName}-Objekt (Esc oder Taste erneut = aus)`); }
      this.updateControls(); this.drawOverlay();
    }
    stampImage() {
      const lc = this.lastCreated; if (!lc) return null;
      if (lc.image === undefined) { const file = this.project.classImage(lc.meta.name) || (() => { let n = lc.meta.superName; let guard = 0; while (n && this.meta && this.meta[n] && guard++ < 20) { const f = this.project.classImage(n); if (f) return f; n = this.meta[n].superName; } return null; })(); lc.image = (file && gf.images.get(file)) || gf.images.defaultActor || null; }
      return lc.image;
    }
    /** Objekt der zuletzt erzeugten Klasse in Zelle c anlegen (nicht doppelt in derselben Zelle) */
    stampAt(c) {
      const lc = this.lastCreated; const w = this.sim.world; if (!lc || !w || !this.classes) return;
      const cls = this.classes[lc.meta.name]; if (!cls) return;
      if (w.$objects.some(o => o.$x === c.x && o.$y === c.y && o.constructor === cls)) return;
      rt.$resetHang();
      try {
        const obj = new cls(lc.ctorIndex, ...lc.args); obj.$ctorArgs = lc.args.map((a, i) => this.javaLiteral(a, ((lc.meta.ctors[lc.ctorIndex] || {}).params || [])[i])); obj.$ctorRawArgs = lc.args;
        w.addObject(obj, c.x, c.y); rt.$flushOut();
      } catch (e) { rt.$flushOut(); this.reportRuntimeError(rt.$wrap(e), this.sim.mapStack(e), 'beim Erzeugen von ' + lc.meta.simpleName); return; }
      this.worldChanged = true; this.updateControls(); this.repaint();
    }

    // ------------------------------------------------------------ "Welt speichern"
    record(entry) { if (!this.recording) { this.recording = []; this.recordVars = new Map(); } this.recording.push(entry); this.worldChanged = true; this.updateControls(); }
    generatePrepare() {
      const w = this.sim.world; if (!w) return [];
      const out = []; const vars = new Map(); const used = new Set(); const warnings = [];
      for (const a of w.$objects) {
        const meta = a.constructor.$meta; if (!meta) continue;
        if (meta.name.includes('.') || meta.name.includes('$')) continue;
        const cls = meta.simpleName || meta.name;
        const base = cls.charAt(0).toLowerCase() + cls.slice(1);
        let name = base, i = 1; while (used.has(name) || WG.JAVA_KEYWORDS.has(name)) name = base + (++i);
        used.add(name); vars.set(a, name);
        let args = a.$ctorArgs;
        if (!args) { if (meta.ctors.some(c => c.params.length === 0)) args = []; else { args = meta.ctors[0].params.map(() => 'null'); warnings.push(`${cls}: kein parameterloser Konstruktor – Argumente von ${name} bitte ergänzen`); } }
        out.push(`${cls} ${name} = new ${cls}(${args.join(', ')});`, `addObject(${name}, ${a.$x}, ${a.$y});`);
        if (a.$rotation) out.push(`${name}.setRotation(${a.$rotation});`);
      }
      this.recordVars = vars;
      for (const e of this.recording || []) {
        if (e.kind !== 'call') continue;
        if (e.actor && !vars.has(e.actor)) continue;
        if (e.actor && e.method === 'setRotation') continue;
        out.push(`${e.actor ? vars.get(e.actor) + '.' : ''}${e.method}(${e.args.map(a => (typeof a === 'object' && a && a.ref) ? (vars.get(a.ref) || 'null') : a).join(', ')});`);
      }
      for (const wmsg of warnings) out.push(`// TODO ${wmsg}`);
      return out;
    }
    async saveWorld() {
      const w = this.sim.world; if (!w || !this.worldClassName) return;
      const file = this.worldClassName + '.java';
      let src = this.project.files[file]; if (!src) return;
      const body = this.generatePrepare();
      let cu;
      try { cu = WG.parseJava(src, file); } catch (e) { ui.alert('Welt speichern', 'Die Datei ' + file + ' enthält Syntaxfehler und kann nicht automatisch geändert werden:\n' + e.message); return; }
      const cls = cu.types.find(t => t.name === this.worldClassName); if (!cls) return;
      const srcLines = src.split('\n');
      const indent = '    ';
      const method = [`${indent}/**`, `${indent} * Bereitet die Welt für den Programmstart vor.`, `${indent} * Das heißt: Erzeuge die Anfangs-Objekte und füge sie der Welt hinzu.`, `${indent} */`, `${indent}private void prepare()`, `${indent}{`, ...body.map(l => indent + indent + l), `${indent}}`];
      const prep = cls.members.find(m => m.node === 'method' && m.name === 'prepare' && m.params.length === 0);
      if (prep) {
        let start = prep.line - 1;
        while (start > 0 && /^\s*(\*|\/\*\*|\*\/|@)/.test(srcLines[start - 1])) start--;
        srcLines.splice(start, (prep.endLine || prep.line) - start, ...method);
      } else srcLines.splice((cls.endLine || srcLines.length) - 1, 0, '', ...method);
      const src2 = srcLines.join('\n');
      const cu2 = WG.parseJava(src2, file); const cls2 = cu2.types.find(t => t.name === this.worldClassName);
      const ctors = cls2.members.filter(m => m.node === 'ctor');
      const l2 = src2.split('\n');
      let inserted = 0;
      for (const c of ctors) {
        const text = l2.slice(c.line - 1, c.endLine).join('\n');
        if (/\bprepare\s*\(\s*\)/.test(text)) continue;
        l2.splice(c.endLine - 1 + inserted, 0, `${indent}${indent}prepare();`); inserted++;
      }
      if (!ctors.length) ui.toast('Hinweis: Die Welt hat keinen Konstruktor – prepare() wird nicht automatisch aufgerufen.');
      const cu3 = WG.parseJava(l2.join('\n'), file); const cls3 = cu3.types.find(t => t.name === this.worldClassName);
      const others = cls3.members.filter(m => (m.node === 'method' && m.name !== 'prepare' || m.node === 'ctor') && /\baddObject\s*\(/.test(l2.slice(m.line - 1, m.endLine).join('\n'))).map(m => m.node === 'ctor' ? 'Konstruktor' : m.name + '()');
      if (others.length) this.terminalWrite(`Hinweis: ${file} erzeugt auch außerhalb von prepare() Objekte (${others.join(', ')}). prepare() enthält jetzt ALLE aktuellen Objekte – ggf. die anderen addObject-Aufrufe entfernen, sonst erscheinen Objekte doppelt.\n`, 'err');
      this.project.files[file] = l2.join('\n');
      this.markDirty(file);
      this.editor.reloadFile(file);
      await this.saveProject();
      ui.toast('Welt gespeichert: prepare() in ' + file + ` (${this.sim.world.$objects.length} Objekte)`);
      await this.compile(true);
    }
  }
  WG.App = App;
})();
