/* W9K Worlds – Klassenbaum, Klassen-/Objektmenü, Bilddialoge, Vorlagen, Steuerungsmenü */
(function () {
  'use strict';
  const { h } = WG.ui;
  const ui = WG.ui, rt = WG.rt, gf = WG.gf;
  const P = WG.App.prototype;

  // ------------------------------------------------------------ class diagram
  P.renderDiagram = function () {
    const d = this.diagram; d.innerHTML = '';
    const proj = this.project; if (!proj) return;
    const names = proj.classNames().sort();
    // superclass from meta (compiled) or from source heuristics
    const superOf = n => { if (this.meta && this.meta[n]) return this.meta[n].superName || 'Object'; const src = proj.files[n + '.java'] || ''; const m = /class\s+[\w$]+\s*(?:<[^>]*>)?\s+extends\s+([\w$.]+)/.exec(src); return m ? m[1].replace(/^greenfoot\./, '') : (/\binterface\s+[\w$]+/.test(src) ? '$interface' : 'Object'); };
    const children = {};
    for (const n of names) { const s = superOf(n); (children[s] = children[s] || []).push(n); }
    const makeNode = (name, isLib, depth) => {
      const meta = this.meta && this.meta[name];
      const kind = isLib ? name.toLowerCase() : (meta ? meta.kind : (this.isSub(name, 'World', superOf) ? 'world' : this.isSub(name, 'Actor', superOf) ? 'actor' : 'other'));
      const imgFile = !isLib && proj.classImage(name);
      const imgEntry = imgFile && gf.images.get(imgFile);
      const box = h('div', { class: `wg-class ${kind}${isLib ? ' lib' : ''}${!isLib && (this.dirty.has(name + '.java') || !this.compiled) ? ' uncompiled' : ''}${meta && meta.isAbstract ? ' abstract' : ''}`, 'data-class': name, title: isLib ? 'Greenfoot-Bibliotheksklasse ' + name : `Klasse ${name}${meta && meta.isAbstract ? ' (abstrakt)' : ''} – Klick für Menü, Doppelklick öffnet den Editor` },
        imgEntry ? h('img', { src: imgEntry.src, class: 'wg-class-img', alt: '' }) : (imgFile ? h('span', { class: 'wg-class-img' }) : null),
        h('span', { class: 'wg-class-name' }, name));
      let clickTimer = null;
      const openMenu = e => { if (isLib) this.libClassMenu(name, e.clientX, e.clientY); else this.classMenu(name, e.clientX, e.clientY); };
      box.addEventListener('click', e => { e.stopPropagation(); const x = e.clientX, y = e.clientY; clearTimeout(clickTimer); clickTimer = setTimeout(() => openMenu({ clientX: x, clientY: y }), isLib ? 0 : 230); });
      box.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); clearTimeout(clickTimer); openMenu(e); });
      if (!isLib) box.addEventListener('dblclick', e => { e.stopPropagation(); clearTimeout(clickTimer); ui.closeMenu(); this.openEditor(name + '.java'); });
      const wrap = h('div', { class: 'wg-classnode', style: { marginLeft: (depth ? 18 : 0) + 'px' } }, box);
      const kids = (children[name] || []).sort();
      if (kids.length) wrap.appendChild(h('div', { class: 'wg-children' }, kids.map(k => makeNode(k, false, depth + 1))));
      return wrap;
    };
    d.appendChild(h('div', { class: 'wg-diagram-section' }, h('div', { class: 'wg-diagram-title' }, 'Welt-Klassen'), makeNode('World', true, 0)));
    d.appendChild(h('div', { class: 'wg-diagram-section' }, h('div', { class: 'wg-diagram-title' }, 'Akteur-Klassen'), makeNode('Actor', true, 0)));
    const others = names.filter(n => !this.isSub(n, 'World', superOf) && !this.isSub(n, 'Actor', superOf));
    const roots = others.filter(n => !others.includes(superOf(n)));
    if (others.length) d.appendChild(h('div', { class: 'wg-diagram-section' }, h('div', { class: 'wg-diagram-title' }, 'Weitere Klassen'), roots.map(n => makeNode(n, false, 0))));
    d.appendChild(h('div', { class: 'wg-diagram-hint' }, 'Klick auf eine Klasse öffnet das Menü (new, Editor, Bild …). Objekte in der Welt: Rechtsklick für Methoden (Touch: Antippen bzw. lange drücken). Mehrere Objekte schnell setzen: Shift gedrückt halten und klicken/ziehen oder „🖊 Stempel“ unten einschalten.'));
  };
  P.isSub = function (name, base, superOf) { let n = name, guard = 0; while (n && guard++ < 50) { if (n === base) return true; if (!this.project.files[n + '.java']) return false; n = superOf(n); } return false; };

  P.libClassMenu = function (name, x, y) {
    ui.showMenu([
      { header: 'greenfoot.' + name },
      { label: `Neue Unterklasse von ${name}…`, action: () => this.newClassDialog(name) },
      '-',
      { label: 'API-Dokumentation anzeigen', action: () => this.showApiDoc(name, ['Greenfoot', 'Actor', 'World', 'GreenfootImage', 'Color', 'Font', 'MouseInfo', 'GreenfootSound', 'UserInfo'], 'greenfoot.', 'Greenfoot-API') },
    ], x, y);
  };
  P.classMenu = function (name, x, y) {
    const meta = this.meta && this.meta[name];
    const items = [{ header: name + (meta ? (meta.isAbstract ? ' (abstrakt)' : '') : ' (nicht kompiliert)') }];
    if (meta && !meta.isAbstract && meta.kind !== 'interface' && !meta.isEnum) {
      for (const c of meta.ctors.filter(c => c.access !== 'private')) {
        const sig = `new ${name}(${c.params.map((p, i) => p + (c.paramNames[i] ? ' ' + c.paramNames[i] : '')).join(', ')})`;
        items.push({ label: sig, action: () => this.newInstance(meta, c) });
      }
      if (meta.kind === 'actor') items.push({ label: 'Mehrfach platzieren (Stempel)…', hint: 'Shift+Klick', action: () => this.startStamp(meta) });
      items.push('-');
    }
    const st = this.staticMethodItems(name, meta); if (st.length) { items.push(...st, '-'); }
    items.push(...this.classMenuCommonItems(name, meta));
    ui.showMenu(items, x, y);
  };
  P.classMenuExtraItems = function (name) { return [{ label: 'Bild festlegen…', action: () => this.setImageDialog(name) }]; };

  // ------------------------------------------------------------ instances
  P.newInstance = async function (meta, ctor) {
    if (!this.classes) return;
    if (meta.kind === 'world') { let args = []; if (ctor.params.length) { args = await this.askParams(`new ${meta.name}(…)`, ctor.params, ctor.paramNames); if (!args) return; } this.instantiateWorld(meta, ctor.index, args); return; }
    const obj = await this.construct(meta, ctor); if (!obj) return;
    if (meta.kind === 'actor') { if (!this.sim.world) { ui.alert('Keine Welt', 'Es gibt gerade keine Welt, in die das Objekt gesetzt werden könnte.'); return; } this.rememberCreated(meta, ctor.index, obj.$ctorRawArgs); this.startPlacing(obj, meta); }
    else this.inspect(obj, meta, `${meta.name}-Objekt`);
  };

  /** Stempel-Modus für eine Klasse starten (Konstruktor wählen/Parameter abfragen, ohne sofort ein Objekt zu erzeugen) */
  P.startStamp = async function (meta) {
    if (!this.sim.world) { ui.alert('Keine Welt', 'Es gibt gerade keine Welt, in die Objekte gesetzt werden könnten.'); return; }
    const ctors = meta.ctors.filter(c => c.access !== 'private'); if (!ctors.length) return;
    let ctor = ctors.find(c => !c.params.length) || ctors[0];
    if (ctors.length > 1 && !ctors.find(c => !c.params.length)) ctor = ctors[0];
    let args = [];
    if (ctor.params.length) { args = await this.askParams(`Stempel: new ${meta.simpleName}(…)`, ctor.params, ctor.paramNames); if (!args) return; }
    this.rememberCreated(meta, ctor.index, args); this.setStampMode(true);
  };

  // ------------------------------------------------------------ object menu (right click in world)
  P.objectMenu = function (actor, world, x, y) {
    const target = actor || world;
    const meta = target.constructor.$meta;
    const items = [{ header: (actor ? 'Objekt ' : 'Welt ') + target.constructor.$javaName }, ...this.methodMenuItems(target, meta), '-'];
    items.push({ label: 'Inspizieren', action: () => this.inspect(target, meta, (actor ? 'Objekt ' : 'Welt ') + target.constructor.$javaName) });
    if (actor) items.push({ label: 'Entfernen', action: () => { world.removeObject(actor); this.worldChanged = true; this.updateControls(); this.repaint(); } });
    if (actor && actor.constructor.$meta && !actor.constructor.$meta.name.includes('.')) items.push({ label: `Mehrfach platzieren: ${actor.constructor.$javaName} (Stempel)`, action: () => { const m = actor.constructor.$meta; this.rememberCreated(m, 0, actor.$ctorRawArgs || []); if (!actor.$ctorRawArgs && m.ctors[0] && m.ctors[0].params.length) this.startStamp(m); else this.setStampMode(true); } });
    if (!actor && this.lastCreated) items.push({ label: (this.stampMode ? '✓ ' : '') + `Stempel: ${this.lastCreated.meta.simpleName}`, action: () => this.setStampMode(!this.stampMode) });
    ui.showMenu(items, x, y);
  };
  // ------------------------------------------------------------ class management
  const TEMPLATES = {
    actor: (name, sup) => `import greenfoot.*;  // (World, Actor, GreenfootImage, Greenfoot and MouseInfo)

/**
 * Beschreibe hier die Klasse ${name}.
 *
 * @author (dein Name)
 * @version (eine Versionsnummer oder ein Datum)
 */
public class ${name} extends ${sup}
{
    /**
     * Act - tu, was auch immer ${name} tun will. Diese Methode wird aufgerufen,
     * sobald der 'Act'- oder 'Run'-Button in der Umgebung angeklickt wird.
     */
    public void act()
    {
        // Füge deinen Programmcode hier ein
    }
}
`,
    world: (name, sup) => `import greenfoot.*;  // (World, Actor, GreenfootImage, Greenfoot and MouseInfo)

/**
 * Beschreibe hier die Klasse ${name}.
 *
 * @author (dein Name)
 * @version (eine Versionsnummer oder ein Datum)
 */
public class ${name} extends ${sup}
{

    /**
     * Konstruktor für Objekte der Klasse ${name}.
     *
     */
    public ${name}()
    {
        // Erzeuge eine neue Welt mit 600x400 Zellen und einer Zellengröße von 1x1 Pixeln.
        super(600, 400, 1);
        prepare();
    }

    /**
     * Bereite die Welt für den Programmstart vor.
     * Das heißt: Erzeuge die Anfangs-Objekte und füge sie der Welt hinzu.
     */
    private void prepare()
    {
    }
}
`,
    other: (name, sup) => `/**
 * Beschreibe hier die Klasse ${name}.
 *
 * @author (dein Name)
 * @version (eine Versionsnummer oder ein Datum)
 */
public class ${name}${sup && sup !== 'Object' ? ' extends ' + sup : ''}
{
    // Attribute

    /**
     * Konstruktor für Objekte der Klasse ${name}
     */
    public ${name}()
    {
    }
}
`,
  };
  WG.TEMPLATES = TEMPLATES;
  P.newClassDialog = async function (superName) {
    const names = this.project.classNames();
    const supers = ['Actor', 'World', ...names, 'Object'];
    const nameInp = h('input', { type: 'text', class: 'wg-input', placeholder: 'z. B. Wombat' });
    const supSel = h('select', { class: 'wg-input' }, supers.map(s => h('option', { value: s, selected: s === (superName || 'Actor') }, s)));
    const err = h('div', { class: 'wg-error-text' });
    let chosenImage = null;
    const imgBtn = h('button', { class: 'wg-btn', onClick: async () => { const r = await this.pickImageDialog(); if (r) { chosenImage = r; imgBtn.textContent = 'Bild: ' + r.name; } } }, 'Bild wählen…');
    const r = await ui.dialog({
      title: 'Neue Klasse', width: '440px',
      body: h('div', null, h('label', { class: 'wg-label' }, 'Name der neuen Klasse'), nameInp, h('label', { class: 'wg-label' }, 'Oberklasse'), supSel, h('label', { class: 'wg-label' }, 'Klassenbild (optional)'), imgBtn, err),
      buttons: [{ label: 'Abbrechen', cancel: true }, { label: 'Anlegen', primary: true, action: () => { const n = nameInp.value.trim(); const m = this.validClassName(n); if (m) { err.textContent = m; return false; } return { name: n, sup: supSel.value }; } }],
    });
    if (!r) return;
    const superOf = n => { const src = this.project.files[n + '.java'] || ''; const m = /extends\s+([\w$.]+)/.exec(src); return m ? m[1].replace(/^greenfoot\./, '') : 'Object'; };
    const kind = this.isSub(r.sup, 'World', superOf) || r.sup === 'World' ? 'world' : (this.isSub(r.sup, 'Actor', superOf) || r.sup === 'Actor' ? 'actor' : 'other');
    if (chosenImage) { await this.applyImageChoice(r.name, chosenImage); }
    await this.addClassFile(r.name, TEMPLATES[kind](r.name, r.sup), r.sup);
  };
  // ------------------------------------------------------------ images
  P.pickImageDialog = function () {
    return new Promise(resolve => {
      const proj = this.project;
      let selected = null;
      const grid = h('div', { class: 'wg-imggrid' });
      const catSel = h('select', { class: 'wg-input', onChange: () => fill() }, h('option', { value: '__project' }, 'Bilder dieses Szenarios'), Object.keys(WG.IMAGELIB).map(c => h('option', { value: c }, 'Bibliothek: ' + c)));
      const fill = () => {
        grid.innerHTML = ''; selected = null;
        const cat = catSel.value;
        const entries = cat === '__project' ? Object.entries(proj.images) : Object.entries(WG.IMAGELIB[cat]);
        if (!entries.length) grid.appendChild(h('div', { class: 'wg-msg' }, 'Keine Bilder vorhanden.'));
        for (const [n, url] of entries) {
          const cell = h('div', { class: 'wg-imgcell', title: n, onClick: () => { grid.querySelectorAll('.wg-imgcell').forEach(c => c.classList.remove('sel')); cell.classList.add('sel'); selected = { name: n, url, fromLib: cat !== '__project' }; }, onDblclick: () => { selected = { name: n, url, fromLib: cat !== '__project' }; ok(); } }, h('img', { src: url, alt: n }), h('div', { class: 'wg-imgname' }, n));
          grid.appendChild(cell);
        }
      };
      fill();
      let closeFn = null;
      const ok = () => { if (closeFn) closeFn(selected); };
      ui.dialog({
        title: 'Bild auswählen', width: '640px',
        body: h('div', null, h('div', { class: 'wg-row' }, catSel, h('button', { class: 'wg-btn', onClick: async () => { const files = await ui.pickFile('image/*', true); for (const f of files) proj.images[f.name] = await ui.readAsDataURL(f); if (files.length) { catSel.value = '__project'; fill(); this.scheduleSave(); } } }, 'Datei hochladen…')), grid),
        buttons: [{ label: 'Abbrechen', cancel: true }, { label: 'Kein Bild', action: () => ({ name: null }) }, { label: 'Übernehmen', primary: true, action: () => { if (!selected) return false; return selected; } }],
      }).then(r => resolve(r));
      closeFn = v => { const ov = document.querySelector('.wg-overlay'); if (ov) ov.remove(); resolve(v); };
    });
  };
  P.applyImageChoice = async function (cls, choice) {
    if (!choice) return;
    if (choice.name === null) { this.project.setClassImage(cls, null); }
    else {
      if (choice.fromLib && !this.project.images[choice.name]) this.project.images[choice.name] = choice.url;
      this.project.setClassImage(cls, choice.name);
    }
    await this.saveProject();
  };
  P.setImageDialog = async function (cls) {
    const r = await this.pickImageDialog();
    if (!r) return;
    await this.applyImageChoice(cls, r);
    this.renderDiagram();
    await this.compile(true);
  };

  // ------------------------------------------------------------ menus
  P.controlMenu = function (anchor) {
    const ws = this.worldClasses();
    ui.showMenu([
      { label: 'Act', action: () => this.sim.act(), disabled: !this.sim.world || this.sim.running },
      { label: this.sim.running ? 'Pause' : 'Run', action: () => this.toggleRun(), disabled: !this.sim.world },
      { label: 'Reset', action: () => this.resetWorld(), disabled: !this.classes },
      { label: 'Welt speichern (prepare() erzeugen)', action: () => this.saveWorld(), disabled: !this.sim.world || this.sim.running },
      '-',
      { label: (this.coords ? '✓ ' : '') + 'Koordinaten anzeigen', action: () => this.setCoords(!this.coords), disabled: !this.coordsAvailable(this.sim.world), hint: this.coordsAvailable(this.sim.world) ? '' : 'ab Zellgröße ' + WG.GF_COORDS_MIN_CELL },
      { label: (this.project && this.project.props['webgreenfoot.coordinates'] === 'true' ? '✓ ' : '') + 'Koordinaten beim Öffnen anzeigen (im Szenario speichern)', action: () => this.setCoordsDefault(!(this.project && this.project.props['webgreenfoot.coordinates'] === 'true')), disabled: !this.project },
      '-',
      { label: ((this.zoom || 'auto') === 'auto' ? '✓ ' : '') + 'Welt einpassen (automatisch verkleinern)', action: () => this.setZoom('auto') },
      { label: 'Welt vergrößern', hint: 'Strg + Rad', action: () => this.zoomStep(1) },
      { label: 'Welt verkleinern', hint: 'Strg + Rad', action: () => this.zoomStep(-1) },
      { label: 'Welt 100 %', action: () => this.setZoom(1) },
      '-',
      { label: 'Welt-Klasse für Reset', sub: ws.length ? ws.map(w => ({ label: w.name + (w.name === this.worldClassName ? ' ✓' : ''), action: () => { this.project.props['world.lastInstantiated'] = w.name; this.resetWorld(); } })) : [{ label: '(keine)', disabled: true }] },
    ], 0, 0, anchor);
  };
  P.mediaDialog = async function () {
    const proj = this.project;
    const body = h('div', null);
    const render = () => {
      body.innerHTML = '';
      body.appendChild(h('h4', null, 'Bilder (images/)'));
      const g = h('div', { class: 'wg-imggrid small' });
      for (const [n, url] of Object.entries(proj.images)) g.appendChild(h('div', { class: 'wg-imgcell' }, h('img', { src: url }), h('div', { class: 'wg-imgname' }, n), h('button', { class: 'wg-btn small danger', title: 'Entfernen', onClick: async () => { if (await ui.confirm('Bild entfernen', `"${n}" aus dem Szenario entfernen?`, 'Entfernen')) { delete proj.images[n]; for (const c of proj.classNames()) if (proj.classImage(c) === n) proj.setClassImage(c, null); render(); this.scheduleSave(); } } }, '×')));
      if (!Object.keys(proj.images).length) g.appendChild(h('div', { class: 'wg-msg' }, 'Keine Bilder.'));
      body.appendChild(g);
      body.appendChild(h('div', { class: 'wg-row' }, h('button', { class: 'wg-btn', onClick: async () => { const files = await ui.pickFile('image/*', true); for (const f of files) proj.images[f.name] = await ui.readAsDataURL(f); render(); this.scheduleSave(); } }, 'Bilder hochladen…'), h('button', { class: 'wg-btn', onClick: async () => { const r = await this.pickImageDialog(); if (r && r.name) { proj.images[r.name] = r.url; render(); this.scheduleSave(); } } }, 'Aus Bibliothek…')));
      body.appendChild(h('h4', null, 'Sounds (sounds/)'));
      const sl = h('div', { class: 'wg-list' });
      for (const [n, url] of Object.entries(proj.sounds)) sl.appendChild(h('div', { class: 'wg-list-row' }, h('span', { class: 'wg-list-name' }, n), h('button', { class: 'wg-btn small', onClick: () => { new Audio(url).play().catch(() => { }); } }, '▶'), h('button', { class: 'wg-btn small danger', onClick: () => { delete proj.sounds[n]; render(); this.scheduleSave(); } }, '×')));
      if (!Object.keys(proj.sounds).length) sl.appendChild(h('div', { class: 'wg-msg' }, 'Keine Sounds.'));
      body.appendChild(sl);
      body.appendChild(h('div', { class: 'wg-row' }, h('button', { class: 'wg-btn', onClick: async () => { const files = await ui.pickFile('audio/*', true); for (const f of files) proj.sounds[f.name] = await ui.readAsDataURL(f); render(); this.scheduleSave(); } }, 'Sounds hochladen…')));
    };
    render();
    await ui.dialog({ title: 'Bilder & Sounds', body, width: '680px', buttons: [{ label: 'Schließen', primary: true }] });
    await this.compile(true);
  };
})();
