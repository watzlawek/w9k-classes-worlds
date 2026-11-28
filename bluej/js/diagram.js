/* W9K Classes – Klassendiagramm im BlueJ-Stil (SVG): frei platzierbare Klassenkästen,
 * Vererbungs-, Implementierungs- und Benutzt-Pfeile, Positionen in package.bluej */
(function () {
  'use strict';
  const { h } = WG.ui;
  const SVGNS = 'http://www.w3.org/2000/svg';
  function sv(tag, attrs, ...children) {
    const el = document.createElementNS(SVGNS, tag);
    for (const [k, v] of Object.entries(attrs || {})) { if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v); else if (v !== null && v !== undefined) el.setAttribute(k, v); }
    for (const c of children.flat()) if (c) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    return el;
  }

  const ZOOM = [0.25, 0.33, 0.5, 0.67, 0.75, 0.9, 1, 1.25, 1.5, 2, 3]; // Stufen für − / +
  class ClassDiagram {
    constructor(container, app) {
      this.app = app; this.container = container;
      this.svg = sv('svg', { class: 'bj-diagram-svg', width: 800, height: 600 });
      this.container.appendChild(this.svg);
      this.drag = null;
      this.container.addEventListener('contextmenu', e => { if (e.target === this.svg || e.target === this.container) { e.preventDefault(); this.app.diagramMenu(e.clientX, e.clientY); } });
      this.container.addEventListener('dblclick', e => { if (e.target === this.svg || e.target === this.container) this.app.newClassDialog(); });
      // Pointer Events: Ziehen der Klassen funktioniert so auch mit Touch (iPad) und Stift
      document.addEventListener('pointermove', e => this.onMove(e));
      document.addEventListener('pointerup', e => this.onUp(e));
      document.addEventListener('pointercancel', e => this.onUp(e));
      this.hookZoom();
    }

    // ---- Zoom (nur Darstellung; Positionen in package.bluej bleiben in Diagramm-Pixeln) ----
    // 'auto' (Standard) = 100 %, verkleinert, wenn das Diagramm nicht hineinpasst; Zahl = fester Faktor. Wie die Welt in W9K Worlds.
    get zoomEff() {
      const z = this.zoom || 'auto'; if (z !== 'auto') return z;
      const cw = this.container.clientWidth, ch = this.container.clientHeight, W = this.contentW || 400, H = this.contentH || 300;
      if (cw <= 0 || ch <= 0) return 1;
      return Math.max(0.3, Math.min(1, cw / W, ch / H));
    }
    setZoom(z, keep) {
      this.zoom = z === 'auto' ? 'auto' : Math.max(ZOOM[0], Math.min(ZOOM[ZOOM.length - 1], z));
      try { localStorage.setItem('wg.bj.zoom', String(this.zoom === 'auto' ? 'auto' : Math.round(this.zoom * 1000) / 1000)); } catch (e) { }
      this.applyZoom(keep);
    }
    zoomStep(dir) {
      const cur = this.zoomEff;
      const next = dir > 0 ? ZOOM.find(v => v > cur + 0.001) : [...ZOOM].reverse().find(v => v < cur - 0.001);
      if (next) this.setZoom(next);
    }
    /** viewBox mindestens so groß wie der sichtbare Bereich (Fläche bleibt anklickbar), Pixelgröße = viewBox × Zoom */
    applyZoom(keep) {
      const z = this.zoomEff, cw = this.container.clientWidth, ch = this.container.clientHeight;
      const W = Math.max(this.contentW || 400, Math.floor(cw / z)), H = Math.max(this.contentH || 300, Math.floor(ch / z));
      this.vb = { w: W, h: H };
      this.svg.setAttribute('viewBox', `0 0 ${W} ${H}`); this.svg.setAttribute('width', Math.floor(W * z)); this.svg.setAttribute('height', Math.floor(H * z));
      this.svg.style.backgroundSize = `${20 * z}px ${20 * z}px`;
      if (this.zoomLbl) { this.zoomLbl.textContent = Math.round(z * 100) + ' %'; this.zoomFitBtn.classList.toggle('active', (this.zoom || 'auto') === 'auto'); }
      if (keep) { const r = this.svg.getBoundingClientRect(); this.container.scrollLeft += r.left + keep.wx * z - keep.clientX; this.container.scrollTop += r.top + keep.wy * z - keep.clientY; }
    }
    pointAt(clientX, clientY) { const r = this.svg.getBoundingClientRect(), z = this.vb ? r.width / this.vb.w : 1; return { clientX, clientY, wx: (clientX - r.left) / z, wy: (clientY - r.top) / z }; }
    hookZoom() {
      try { const v = localStorage.getItem('wg.bj.zoom'); this.zoom = v && v !== 'auto' && +v > 0 ? +v : 'auto'; } catch (e) { this.zoom = 'auto'; }
      const sc = this.container, B = (label, title, onClick, cls) => h('button', { class: 'wg-btn small' + (cls ? ' ' + cls : ''), title, 'aria-label': title, onClick }, label);
      const bar = h('div', { class: 'wg-zoombar', role: 'group', 'aria-label': 'Zoom des Klassendiagramms' },
        B('−', 'Diagramm verkleinern (Strg/⌘ + Mausrad, Touch: zwei Finger zusammenziehen)', () => this.zoomStep(-1)),
        this.zoomLbl = B('100 %', 'Auf 100 % setzen', () => this.setZoom(1), 'wg-zoomlbl'),
        B('+', 'Diagramm vergrößern (Strg/⌘ + Mausrad, Touch: zwei Finger auseinanderziehen)', () => this.zoomStep(1)),
        this.zoomFitBtn = B('⤢', 'Automatisch: 100 %, verkleinert, wenn das Diagramm nicht ganz hineinpasst', () => this.setZoom('auto')));
      (sc.parentElement || sc).appendChild(bar);
      if (window.ResizeObserver) new ResizeObserver(() => this.applyZoom()).observe(sc);
      sc.addEventListener('wheel', e => {
        if (!e.ctrlKey && !e.metaKey) return;
        e.preventDefault();
        this.setZoom(this.zoomEff * Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) / 300), this.pointAt(e.clientX, e.clientY));
      }, { passive: false });
      let g0 = null;
      sc.addEventListener('gesturestart', e => { e.preventDefault(); g0 = this.zoomEff; });
      sc.addEventListener('gesturechange', e => { e.preventDefault(); if (g0 && !this.touch2) this.setZoom(g0 * e.scale, this.pointAt(e.clientX, e.clientY)); });
      sc.addEventListener('gestureend', e => { e.preventDefault(); g0 = null; });
      // zwei Finger: zoomen und verschieben; ein angefangenes Ziehen einer Klasse wird verworfen
      const mid = t => ({ x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 });
      const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY) || 1;
      sc.addEventListener('touchstart', e => {
        if (e.touches.length !== 2) return;
        if (this.drag) { this.drag = null; this.render(); }
        const m = mid(e.touches); this.touch2 = { d: dist(e.touches), z: this.zoomEff, k: this.pointAt(m.x, m.y) };
        e.preventDefault();
      }, { passive: false, capture: true });
      sc.addEventListener('touchmove', e => {
        if (!this.touch2 || e.touches.length !== 2) return;
        e.preventDefault();
        const m = mid(e.touches), t = this.touch2;
        this.setZoom(t.z * dist(e.touches) / t.d, { clientX: m.x, clientY: m.y, wx: t.k.wx, wy: t.k.wy });
      }, { passive: false, capture: true });
      const end = e => { if (this.touch2 && e.touches.length < 2) { this.touch2 = null; this.justDragged = true; clearTimeout(this.jdTimer); this.jdTimer = setTimeout(() => { this.justDragged = false; }, 350); } };
      sc.addEventListener('touchend', end, { capture: true }); sc.addEventListener('touchcancel', end, { capture: true });
    }

    // ---- Positionen aus package.bluej ----
    targetIndex(name) {
      const props = this.app.project.props;
      for (const k of Object.keys(props)) { const m = /^target(\d+)\.name$/.exec(k); if (m && props[k] === name) return parseInt(m[1]); }
      return null;
    }
    allocTarget(name) {
      const props = this.app.project.props;
      let n = parseInt(props['package.numTargets'] || '0') || 0;
      let max = 0; for (const k of Object.keys(props)) { const m = /^target(\d+)\./.exec(k); if (m) max = Math.max(max, parseInt(m[1])); }
      n = Math.max(n, max) + 1;
      props['package.numTargets'] = String(n);
      props[`target${n}.name`] = name; props[`target${n}.type`] = 'ClassTarget'; props[`target${n}.showInterface`] = 'false';
      return n;
    }
    getPos(name) {
      const props = this.app.project.props; const i = this.targetIndex(name);
      if (i === null) return null;
      const x = parseInt(props[`target${i}.x`]), y = parseInt(props[`target${i}.y`]), w = parseInt(props[`target${i}.width`]), hh = parseInt(props[`target${i}.height`]);
      if (Number.isNaN(x) || Number.isNaN(y)) return null;
      return { x, y, w: Number.isNaN(w) ? 90 : Math.max(60, w), h: Number.isNaN(hh) ? 50 : Math.max(40, hh) };
    }
    setPos(name, pos) {
      const props = this.app.project.props; let i = this.targetIndex(name); if (i === null) i = this.allocTarget(name);
      props[`target${i}.x`] = String(Math.round(pos.x)); props[`target${i}.y`] = String(Math.round(pos.y)); props[`target${i}.width`] = String(Math.round(pos.w)); props[`target${i}.height`] = String(Math.round(pos.h));
      this.app.scheduleSave();
    }
    removeTarget(name) {
      const props = this.app.project.props; const i = this.targetIndex(name); if (i === null) return;
      for (const k of Object.keys(props)) if (k.startsWith(`target${i}.`)) delete props[k];
    }
    textWidth(text, font) { const c = this._mc || (this._mc = document.createElement('canvas').getContext('2d')); c.font = font || '600 13px system-ui, sans-serif'; return c.measureText(text).width; }

    // ---- Rendern ----
    render() {
      const app = this.app; const proj = app.project; const svg = this.svg;
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      if (!proj) return;
      const names = proj.classNames().sort();
      const metaOf = n => app.meta && app.meta[n];
      // Layout: fehlende Positionen im Raster vergeben
      const boxes = {};
      let col = 0, row = 0; const taken = [];
      for (const n of names) {
        let p = this.getPos(n);
        const label = n; const minW = Math.ceil(this.textWidth(label) + 28);
        if (!p) {
          for (;;) { const cand = { x: 40 + col * 150, y: 40 + row * 110, w: Math.max(90, minW), h: 50 }; col++; if (col > 5) { col = 0; row++; } if (!taken.some(t => Math.abs(t.x - cand.x) < 120 && Math.abs(t.y - cand.y) < 80)) { p = cand; break; } }
          this.setPos(n, p);
        }
        if (p.w < minW) p.w = minW;
        taken.push(p); boxes[n] = p;
      }
      const readmePos = { x: 10, y: 10, w: 36, h: 46 };
      // Größe des SVG
      let maxX = 400, maxY = 300;
      for (const p of Object.values(boxes)) { maxX = Math.max(maxX, p.x + p.w + 60); maxY = Math.max(maxY, p.y + p.h + 60); }
      this.contentW = maxX; this.contentH = maxY; this.applyZoom();
      // defs: Pfeilspitzen
      svg.appendChild(sv('defs', null,
        sv('marker', { id: 'bj-tri', viewBox: '0 0 12 12', refX: 11, refY: 6, markerWidth: 12, markerHeight: 12, orient: 'auto' }, sv('path', { d: 'M1,1 L11,6 L1,11 z', fill: '#fff', stroke: '#333', 'stroke-width': 1.2 })),
        sv('marker', { id: 'bj-open', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 9, markerHeight: 9, orient: 'auto' }, sv('path', { d: 'M1,1 L9,5 L1,9', fill: 'none', stroke: '#333', 'stroke-width': 1.2 }))));
      // Abhängigkeiten
      const edges = [];
      const superOfSrc = n => { const src = proj.files[n + '.java'] || ''; const m = /\b(?:class|interface|enum|record)\s+[\w$]+\s*(?:<[^>]*>)?[^{]*?\bextends\s+([\w$.]+)/.exec(src); return m ? m[1].split('.').pop() : null; };
      const implOfSrc = n => { const src = proj.files[n + '.java'] || ''; const m = /\bimplements\s+([^{]+)/.exec(src); return m ? m[1].split(',').map(x => x.trim().split('<')[0].split('.').pop()).filter(Boolean) : []; };
      for (const n of names) {
        const meta = metaOf(n);
        const sup = meta ? meta.superName : superOfSrc(n);
        if (sup && boxes[sup]) edges.push({ from: n, to: sup, kind: meta && meta.isInterface ? 'implements' : 'extends' });
        const ifs = meta ? meta.interfaces : implOfSrc(n);
        for (const i of ifs || []) if (boxes[i]) edges.push({ from: n, to: i, kind: 'implements' });
        if (meta && proj.props['package.showUses'] !== 'false') for (const u of meta.uses || []) if (boxes[u] && !edges.some(e => e.from === n && e.to === u)) edges.push({ from: n, to: u, kind: 'uses' });
      }
      const edgeLayer = sv('g', { class: 'bj-edges' }); svg.appendChild(edgeLayer);
      this.boxes = boxes; this.edgeEls = [];
      for (const e of edges) {
        // Gegenrichtung vorhanden (A benutzt B und B benutzt A): zwei getrennte Pfeile (direkt: parallel versetzt)
        const off = edges.some(o => o.from === e.to && o.to === e.from) ? 7 : 0;
        const el = sv('polyline', { class: 'bj-edge ' + e.kind, 'marker-end': e.kind === 'uses' ? 'url(#bj-open)' : 'url(#bj-tri)' });
        edgeLayer.appendChild(el); this.edgeEls.push({ el, from: e.from, to: e.to, kind: e.kind, off });
      }
      this.layoutEdges();
      // README
      const wsLinks = WG.worksheet ? WG.worksheet.links(app.project) : [];
      const rg = sv('g', { class: 'bj-readme' + (wsLinks.length ? ' has-ws' : ''), transform: `translate(${readmePos.x},${readmePos.y})`,
        onDblclick: ev => WG.worksheet ? WG.worksheet.openFromReadme(app, ev) : app.editReadme(),
        onContextmenu: ev => { ev.preventDefault(); WG.ui.showMenu([{ header: wsLinks.length ? 'Arbeitsblatt / README' : 'README' }, ...(WG.worksheet ? WG.worksheet.readmeMenuItems(app) : [{ label: 'README bearbeiten…', action: () => app.editReadme() }])], ev.clientX, ev.clientY); } },
        sv('path', { d: 'M2,2 h24 l8,8 v34 h-32 z', fill: '#fff', stroke: '#555' }), sv('path', { d: 'M26,2 v8 h8', fill: 'none', stroke: '#555' }),
        ...[16, 22, 28, 34].map(y => sv('line', { x1: 7, y1: y, x2: 27, y2: y, stroke: '#888' })),
        ...(wsLinks.length ? [sv('circle', { cx: 30, cy: 40, r: 7, class: 'bj-ws-dot' }), sv('text', { x: 30, y: 43.5, 'text-anchor': 'middle', class: 'bj-ws-dot-t' }, 'A')] : []));
      rg.appendChild(sv('title', null, wsLinks.length ? 'Arbeitsblatt: ' + wsLinks.map(l => l.target).join(', ') + ' (Doppelklick öffnet, Rechtsklick: weitere Möglichkeiten)' : 'README (Doppelklick zum Bearbeiten, Rechtsklick: Arbeitsblatt verknüpfen)'));
      svg.appendChild(rg);
      // Klassen
      for (const n of names) {
        const p = boxes[n]; const meta = metaOf(n);
        const uncompiled = app.dirty.has(n + '.java') || !app.compiled;
        const cls = ['bj-class'];
        if (meta) { if (meta.isInterface) cls.push('interface'); else if (meta.isEnum) cls.push('enum'); else if (meta.isTest) cls.push('test'); else if (meta.isAbstract) cls.push('abstract'); if (meta.isRecord) cls.push('record'); }
        if (uncompiled) cls.push('uncompiled');
        const stereo = meta ? (meta.isInterface ? '«interface»' : meta.isEnum ? '«enum»' : meta.isRecord ? '«record»' : meta.isAbstract ? '«abstract»' : meta.isTest ? '«unit test»' : '') : '';
        const g = sv('g', { class: cls.join(' '), transform: `translate(${p.x},${p.y})`, 'data-class': n });
        g.appendChild(sv('rect', { x: 0, y: 0, width: p.w, height: p.h, rx: 2 }));
        if (uncompiled) g.appendChild(sv('rect', { x: 0, y: 0, width: p.w, height: p.h, rx: 2, fill: 'url(#bj-stripes)', class: 'bj-stripes' }));
        // Trennlinie unter dem Kopf (Stereotyp + Name); bei Stereotyp ist der Kopf höher – Linie darf den Namen nicht schneiden
        const sepY = Math.min(p.h - 6, Math.max(p.h - 22, stereo ? 35 : 28));
        g.appendChild(sv('line', { x1: 0, y1: sepY, x2: p.w, y2: sepY, class: 'bj-class-sep' }));
        if (stereo) g.appendChild(sv('text', { x: p.w / 2, y: 13, class: 'bj-stereo', 'text-anchor': 'middle' }, stereo));
        g.appendChild(sv('text', { x: p.w / 2, y: stereo ? 28 : 21, class: 'bj-class-name', 'text-anchor': 'middle' }, n));
        g.appendChild(sv('title', null, `Klasse ${n}${meta && meta.isAbstract ? ' (abstrakt)' : ''} – Klick: Menü, Doppelklick: Editor, Ziehen: Verschieben`));
        let clickTimer = null;
        g.addEventListener('pointerdown', ev => { if (ev.button !== 0 || !ev.isPrimary || this.touch2) return; ev.preventDefault(); const pt = this.svgPoint(ev); this.drag = { id: ev.pointerId, name: n, g, p, dx: pt.x - p.x, dy: pt.y - p.y, moved: false, start: pt }; });
        g.addEventListener('click', ev => { ev.stopPropagation(); if (this.justDragged) { this.justDragged = false; return; } const x = ev.clientX, y = ev.clientY; clearTimeout(clickTimer); clickTimer = setTimeout(() => app.classMenu(n, x, y), 230); });
        g.addEventListener('dblclick', ev => { ev.stopPropagation(); clearTimeout(clickTimer); WG.ui.closeMenu(); app.openEditor(n + '.java'); });
        g.addEventListener('contextmenu', ev => { ev.preventDefault(); ev.stopPropagation(); clearTimeout(clickTimer); app.classMenu(n, ev.clientX, ev.clientY); });
        svg.appendChild(g);
      }
      // Streifenmuster für nicht kompilierte Klassen
      svg.querySelector('defs').appendChild(sv('pattern', { id: 'bj-stripes', width: 10, height: 10, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, sv('rect', { width: 5, height: 10, fill: 'rgba(90,90,90,.18)' })));
      if (!names.length) svg.appendChild(sv('text', { x: 60, y: 90, class: 'bj-empty' }, 'Noch keine Klassen – „Neue Klasse…“ oben links oder Doppelklick auf die Fläche.'));
    }
    /** Linie von Box a zu Box b (Mitte zu Mitte, an den Rändern abgeschnitten). off ≠ 0: um off Pixel nach rechts
     *  (in Pfeilrichtung gesehen) versetzt – für zwei Pfeile in Gegenrichtung zwischen denselben Klassen. */
    connect(a, b, off) {
      const ax = a.x + a.w / 2, ay = a.y + a.h / 2, bx = b.x + b.w / 2, by = b.y + b.h / 2;
      const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
      if (!len) return [ax, ay, bx, by];
      const nx = off ? -dy / len * off : 0, ny = off ? dx / len * off : 0; // Normale (Gegenrichtung liegt so auf der anderen Seite)
      // Austrittspunkt eines Strahls ab (px,py) in Richtung (ux,uy) aus der Box
      const exit = (box, px, py, ux, uy) => {
        let t = Infinity;
        if (ux > 0) t = Math.min(t, (box.x + box.w - px) / ux); else if (ux < 0) t = Math.min(t, (box.x - px) / ux);
        if (uy > 0) t = Math.min(t, (box.y + box.h - py) / uy); else if (uy < 0) t = Math.min(t, (box.y - py) / uy);
        return [px + ux * Math.max(0, t), py + uy * Math.max(0, t)];
      };
      const [x1, y1] = exit(a, ax + nx, ay + ny, dx, dy);
      const [x2, y2] = exit(b, bx + nx, by + ny, -dx, -dy);
      return [x1, y1, x2, y2];
    }
    svgPoint(ev) { const p = this.pointAt(ev.clientX, ev.clientY); return { x: p.wx, y: p.wy }; } // Diagramm-Koordinaten (zoomunabhängig)
    onMove(ev) {
      if (!this.drag || ev.pointerId !== this.drag.id) return;
      const pt = this.svgPoint(ev);
      if (!this.drag.moved && Math.abs(pt.x - this.drag.start.x) + Math.abs(pt.y - this.drag.start.y) < 4) return;
      this.drag.moved = true;
      const p = this.drag.p; p.x = Math.max(0, pt.x - this.drag.dx); p.y = Math.max(0, pt.y - this.drag.dy);
      this.drag.g.setAttribute('transform', `translate(${p.x},${p.y})`);
      this.updateEdgesFor(this.drag.name);
    }
    onUp(ev) {
      if (!this.drag || ev.pointerId !== this.drag.id) return;
      const d = this.drag; this.drag = null;
      if (d.moved) { this.justDragged = true; clearTimeout(this.jdTimer); this.jdTimer = setTimeout(() => { this.justDragged = false; }, 350); this.setPos(d.name, d.p); this.render(); }
    }
    updateEdgesFor() { this.layoutEdges(); } // Anschlusspunkte hängen voneinander ab → alle neu

    /** Pfeildarstellung: 'bluej' (Standard, wie BlueJ: „benutzt“-Pfeile rechtwinklig, Vererbung gerade) oder 'direkt' (schräg) */
    get arrowStyle() { try { return localStorage.getItem('wg.bj.arrows') === 'direkt' ? 'direkt' : 'bluej'; } catch (e) { return 'bluej'; } }
    setArrowStyle(v) { try { localStorage.setItem('wg.bj.arrows', v); } catch (e) { } this.layoutEdges(); }

    layoutEdges() {
      const B = this.boxes || {}, list = this.edgeEls || [], direct = this.arrowStyle === 'direkt';
      const route = new Map(), slots = new Map();
      // Anschluss an einer Kastenseite anmelden; die Punkte einer Seite werden später gleichmäßig verteilt
      const slot = (name, side, sortKey) => {
        const box = B[name], key = name + ':' + side, o = { box, side, sortKey, pos: 0 };
        if (!slots.has(key)) slots.set(key, []); slots.get(key).push(o); return o;
      };
      for (const e of list) {
        const a = B[e.from], b = B[e.to]; if (!a || !b) continue;
        if (direct || e.kind !== 'uses') { const [x1, y1, x2, y2] = this.connect(a, b, direct ? e.off : 0); route.set(e, () => [[x1, y1], [x2, y2]]); continue; }
        const acx = a.x + a.w / 2, acy = a.y + a.h / 2, bcx = b.x + b.w / 2, bcy = b.y + b.h / 2;
        const gapY = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h)), gapX = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w));
        const up = bcy < acy, left = acx < bcx; // Ziel liegt oben? Quelle liegt links vom Ziel?
        if (gapY > 20) {
          // Winkel: senkrecht aus der Ober-/Unterseite der Quelle, waagerecht in die Seite des Ziels (wie BlueJ)
          const lo = a.x + 8, hi = a.x + a.w - 8, lim = left ? b.x - 24 : b.x + b.w + 24;
          if (left ? lo <= lim : hi >= lim) {
            const s1 = slot(e.from, up ? 'top' : 'bottom', bcx), s2 = slot(e.to, left ? 'left' : 'right', acy);
            route.set(e, () => { const ex = left ? Math.min(s1.pos, lim) : Math.max(s1.pos, lim), ay = up ? a.y : a.y + a.h, bx = left ? b.x : b.x + b.w;
              return [[ex, ay], [ex, s2.pos], [bx, s2.pos]]; });
            continue;
          }
          // Kästen übereinander: senkrecht – waagerecht – senkrecht
          const s1 = slot(e.from, up ? 'top' : 'bottom', bcx), s2 = slot(e.to, up ? 'bottom' : 'top', acx);
          route.set(e, () => { const ay = up ? a.y : a.y + a.h, by = up ? b.y + b.h : b.y, my = (ay + by) / 2; return [[s1.pos, ay], [s1.pos, my], [s2.pos, my], [s2.pos, by]]; });
          continue;
        }
        if (gapX > 20) {
          // nebeneinander: waagerecht – senkrecht – waagerecht
          const s1 = slot(e.from, left ? 'right' : 'left', bcy), s2 = slot(e.to, left ? 'left' : 'right', acy);
          route.set(e, () => { const ax = left ? a.x + a.w : a.x, bx = left ? b.x : b.x + b.w, mx = (ax + bx) / 2; return [[ax, s1.pos], [mx, s1.pos], [mx, s2.pos], [bx, s2.pos]]; });
          continue;
        }
        const [x1, y1, x2, y2] = this.connect(a, b, e.off); route.set(e, () => [[x1, y1], [x2, y2]]); // Kästen überlappen
      }
      for (const arr of slots.values()) {
        arr.sort((p, q) => p.sortKey - q.sortKey);
        const { box, side } = arr[0], vert = side === 'left' || side === 'right';
        const start = vert ? box.y : box.x, len = vert ? box.h : box.w;
        arr.forEach((o, i) => { o.pos = Math.round(start + len * (i + 1) / (arr.length + 1)); });
      }
      for (const e of list) { const f = route.get(e); if (f) e.el.setAttribute('points', f().map(p => p.join(',')).join(' ')); }
    }
  }
  WG.ClassDiagram = ClassDiagram;
})();
