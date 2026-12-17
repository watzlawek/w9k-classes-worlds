/* KI-Werkstatt – Oberfläche: Arbeitsfläche mit Bausteinen, Eigenschaften, Ergebnisse (W9K Classes).
 * Wird erst beim Öffnen nachgeladen (siehe ki-werkstatt.js). Bedienung mit Maus, Tastatur und Touch (iPad).
 */
(function () {
  'use strict';
  const { h } = WG.ui; const ui = WG.ui; const rt = WG.rt;
  const K = WG.kiw.kern, B = WG.kiw.bausteine, O = WG.kiw.orange, V = WG.kiw.verknuepfung;
  const DATEI = 'ki-werkstatt.json';
  const NODE_W = 184;
  const GR = Object.fromEntries(B.GRUPPEN.map(g => [g.id, g]));
  const pct = x => (x * 100).toFixed(1).replace('.', ',') + ' %';
  const zahl = (x, n) => (+x).toFixed(n === undefined ? 4 : n).replace('.', ',');
  const SVGNS = 'http://www.w3.org/2000/svg';
  const svg = (tag, attrs) => { const el = document.createElementNS(SVGNS, tag); for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, v); return el; };
  /** Bild { w, h, rgb } als Canvas; px = Anzeigegröße (pixelig vergrößert) */
  const bildCanvas = (b, px, titel) => {
    const c = h('canvas', { class: 'kiw-bild', width: b.w, height: b.h, title: titel || '' });
    const ctx = c.getContext('2d'), d = ctx.createImageData(b.w, b.h);
    for (let i = 0; i < b.w * b.h; i++) { d.data[i * 4] = b.rgb[i * 3]; d.data[i * 4 + 1] = b.rgb[i * 3 + 1]; d.data[i * 4 + 2] = b.rgb[i * 3 + 2]; d.data[i * 4 + 3] = 255; }
    ctx.putImageData(d, 0, 0); c.style.width = (px || 48) + 'px'; c.style.height = Math.round((px || 48) * b.h / b.w) + 'px';
    return c;
  };
  /** Bild mit Unterschrift (Galerie) */
  const kachel = (b, unter, px, titel) => h('figure', { class: 'kiw-kachel' }, bildCanvas(b, px, titel), unter ? h('figcaption', null, unter) : null);
  /** Gewichte als Bild: blau = positiv, rot = negativ, weiß = 0 (Werte je Pixel aufsummiert) */
  const gewichtsBild = (w, n, kan) => {
    const s = new Array(n * n).fill(0); for (let i = 0; i < n * n; i++) for (let k = 0; k < kan; k++) s[i] += w[i * kan + k];
    const max = Math.max(1e-9, ...s.map(Math.abs)), b = K.neuesBild(n, n);
    s.forEach((x, i) => { const t = Math.abs(x) / max, ziel = x >= 0 ? [30, 90, 200] : [200, 40, 40]; for (let k = 0; k < 3; k++) b.rgb[i * 3 + k] = Math.round(255 + (ziel[k] - 255) * t); });
    return b;
  };
  /** RGB-Gewichte als Farbbild: 128 + Gewicht (normiert) je Kanal – zeigt, welche Farben das Neuron „mag“ */
  const gewichtsFarbBild = (w, n) => { const max = Math.max(1e-9, ...w.map(Math.abs)), b = K.neuesBild(n, n); for (let i = 0; i < n * n * 3; i++) b.rgb[i] = Math.round(128 + 127 * w[i] / max); return b; };
  const PROJEKT_TITEL = { tokenisieren: 'Woerterbuch.tokenisiere', bow: 'Woerterbuch', netz: 'Netz + zielVektor', testen: 'Klassifikator.gibKlasse', bewerten: 'Bewertung' };

  class Werkstatt {
    constructor(app) {
      this.app = app; this.sel = null; this.selEdge = null; this.verbinde = null; this.erg = new Map(); this.laeuft = false; this.veraltet = true; this.selbsttest = null;
      this.javaKonflikt = null; this.javaGeschrieben = false; this.javaZuletzt = null; this.pollTimer = null; this.paletteArt = null;
      this.laden();
      this.bauen();
      this.onKey = e => this.taste(e);
    }

    // ------------------------------------------------------------ Speichern / Laden
    laden() {
      const t = this.app.project && this.app.project.texts && this.app.project.texts[DATEI];
      let pl = null; if (t) { try { pl = JSON.parse(t); } catch (e) { ui.toast('ki-werkstatt.json ist kein gültiges JSON – leere Pipeline geladen', 'error'); } }
      this.neu = !pl;
      // ohne Pipeline: im MensaBot-Java-Projekt (Klasse Datensatz) die passende Kette vorschlagen, sonst leer – Beispiele gibt es unter Projekt ▾ → Beispiele
      this.pl = B.normalisiere(pl || (this.app.meta && this.app.meta.Datensatz ? B.standardPipeline('klasse') : { nodes: [], edges: [] }));
      this.erg = new Map(); this.veraltet = true; this.sel = null; this.selEdge = null;
    }
    speichern() {
      const p = this.app.project; if (!p) return;
      const neuDatei = p.texts[DATEI] === undefined;
      p.texts[DATEI] = JSON.stringify(this.pl, null, 1) + '\n';
      this.app.scheduleSave();
      if (neuDatei) this.app.renderDiagram();
    }
    geaendert(neuRechnen) { this.speichern(); if (neuRechnen !== false) this.veraltet = true; this.javaSchreiben(); this.zeichne(); }
    ersetze(pl) { const alt = this.pl; this.pl = B.normalisiere(pl); for (const k of ['erlaubteBausteine', 'codeExport']) if (alt[k] !== undefined && this.pl[k] === undefined) this.pl[k] = alt[k]; this.sel = null; this.selEdge = null; this.erg = new Map(); this.zeichnePalette(); this.geaendert(); }

    // ------------------------------------------------------------ Aufbau
    bauen() {
      this.host = h('div', { class: 'kiw-host', role: 'region', 'aria-label': 'KI-Werkstatt' });
      this.statusEl = h('span', { class: 'kiw-status', role: 'status' }, '');
      this.btnRun = h('button', { class: 'wg-btn primary', title: 'Pipeline ausführen (Strg+Enter)', onClick: () => this.ausfuehren() }, '▶ Ausführen');
      this.btnStop = h('button', { class: 'wg-btn', title: 'Training abbrechen', style: { display: 'none' }, onClick: () => this.abbrechen() }, '■ Abbrechen');
      this.btnJava = h('button', { class: 'wg-btn', title: 'Pipeline als Java-Klasse ins Projekt schreiben', onClick: () => this.alsJava() }, '⤓ Als Java (Pipeline.java)');
      const bar = h('div', { class: 'kiw-bar' },
        h('span', { class: 'kiw-titel' }, '🧠 KI-Werkstatt'),
        (this.betaKnopf = h('button', { class: 'kiw-beta kiw-betaknopf', 'aria-pressed': 'true', onClick: () => this.betaZeigen(!this.betaSichtbar()) }, 'BETA')),
        this.btnRun, this.btnStop, this.btnJava,
        h('button', { class: 'wg-btn', title: 'Weitere Aktionen: Orange, Modell einfrieren, Rückweg aus Java', onClick: e => this.mehrMenu(e.currentTarget) }, 'Pipeline ▾'),
        this.statusEl, (this.javaEl = h('span', { class: 'kiw-java', style: { display: 'none' } })), h('span', { class: 'wg-spacer' }),
        h('button', { class: 'wg-btn', title: 'Zurück zum Klassendiagramm (Esc)', onClick: () => WG.kiw.schliessen(this.app) }, '✕ Schließen'));
      this.palette = h('div', { class: 'kiw-palette', role: 'toolbar', 'aria-label': 'Bausteine' });
      this.flaeche = h('div', { class: 'kiw-flaeche', tabindex: '0' });
      this.kanten = svg('svg', { class: 'kiw-kanten' });
      this.flaeche.appendChild(this.kanten);
      this.flaeche.addEventListener('pointerdown', e => { if (e.target === this.flaeche || e.target === this.kanten) { this.sel = null; this.selEdge = null; this.verbinde = null; this.zeichne(); } });
      this.eigen = h('div', { class: 'kiw-eigen' });
      this.ergebnis = h('div', { class: 'kiw-erg' });
      this.host.append(bar, h('div', { class: 'kiw-mitte' }, this.palette, h('div', { class: 'kiw-flaeche-scroll' }, this.flaeche), this.eigenGriff(), this.eigen), this.ergebnisGriff(), this.ergebnis);
      let ergH = null; try { ergH = parseInt(localStorage.getItem('wg.kiw.ergh'), 10); } catch (e) { }
      if (ergH > 0) { this.ergebnis.style.height = ergH + 'px'; this.ergebnis.classList.add('fest'); }
      this.betaZeigen(this.betaSichtbar(), true);
      this.zeichnePalette();
    }
    zeigen(parent) { parent.appendChild(this.host); document.addEventListener('keydown', this.onKey); this.javaHolen(); this.pollStart(); this.zeichne(); if (this.neu) this.status(this.pl.nodes.length ? 'Pipeline für die Klasse Datensatz vorbereitet – ▶ Ausführen startet sie.' : 'Leere Pipeline – Bausteine links antippen. Fertige Beispiele: Projekt ▾ → Beispiele.'); }
    verbergen() {
      document.removeEventListener('keydown', this.onKey); this.host.remove(); clearInterval(this.pollTimer); this.pollTimer = null;
      // geänderte Pipeline.java gleich übersetzen, damit „main“ sofort startet
      if (this.javaGeschrieben) { this.javaGeschrieben = false; this.app.compile(true); }
    }

    /** BETA-Hinweis oben rechts: die Werkstatt wird laufend aktualisiert – neue Fassung über Neuladen holen */
    betaHinweis() {
      if (this.betaEl) return this.betaEl;
      const neuLaden = async () => { try { this.speichern(); await this.app.saveProject(); } catch (e) { } location.reload(); };
      this.betaEl = h('div', { class: 'kiw-betahinweis', role: 'note' },
        h('button', { class: 'kiw-betazu', title: 'BETA-Hinweis ausblenden (über „BETA“ oben wieder einblenden)', 'aria-label': 'BETA-Hinweis ausblenden', onClick: () => this.betaZeigen(false) }, '✕'),
        h('b', null, 'BETA'), ' – die KI-Werkstatt wird laufend weiterentwickelt und kann noch Fehler haben. Es gibt stetig Updates: Laden Sie die Seite regelmäßig neu ',
        h('span', { class: 'wg-small' }, '(Bearbeiten → Erweiterungen… → „Jetzt neu laden“)'), '. Ihre Pipeline bleibt dabei gespeichert. ',
        h('button', { class: 'wg-btn', title: 'Projekt speichern und die Seite mit der neuesten Fassung neu laden', onClick: neuLaden }, '⟳ Jetzt neu laden'));
      this.betaZeigen(this.betaSichtbar(), true);
      return this.betaEl;
    }
    /** BETA-Hinweis sichtbar? Gemerkt im Browser (überlebt Neuladen) */
    betaSichtbar() { try { return localStorage.getItem('wg.kiw.betaZu') !== '1'; } catch (e) { return true; } }
    betaZeigen(an, ohneSpeichern) {
      if (!ohneSpeichern) try { if (an) localStorage.removeItem('wg.kiw.betaZu'); else localStorage.setItem('wg.kiw.betaZu', '1'); } catch (e) { }
      if (this.betaEl) this.betaEl.style.display = an ? '' : 'none';
      if (this.betaKnopf) { this.betaKnopf.classList.toggle('zu', !an); this.betaKnopf.setAttribute('aria-pressed', an ? 'true' : 'false'); this.betaKnopf.title = an ? 'BETA-Hinweis ausblenden' : 'BETA-Hinweis einblenden (Updates: Seite neu laden)'; }
    }

    /** Ziehleiste links an den Einstellungen (rechte Spalte) – Breite im Browser gemerkt, Doppelklick: Standard */
    eigenGriff() {
      const grip = h('div', { class: 'kiw-eigen-grip', role: 'separator', 'aria-orientation': 'vertical', tabindex: '0', title: 'Breite der Einstellungen ändern (Doppelklick: Standard)' });
      const maxB = () => Math.max(200, this.host.clientWidth - 360);
      const setze = (px, merken) => {
        if (px === null) { this.eigen.style.width = ''; try { localStorage.removeItem('wg.kiw.eigenb'); } catch (e) { } }
        else { px = Math.round(Math.min(maxB(), Math.max(180, px))); this.eigen.style.width = px + 'px'; if (merken) try { localStorage.setItem('wg.kiw.eigenb', String(px)); } catch (e) { } }
        this.zeichneKanten();
      };
      let drag = null;
      grip.addEventListener('pointerdown', e => { if (e.button !== undefined && e.button !== 0) return; drag = { id: e.pointerId, x: e.clientX, b: this.eigen.offsetWidth }; try { grip.setPointerCapture(e.pointerId); } catch (err) { } document.body.classList.add('resizing-col'); e.preventDefault(); });
      grip.addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.id) return; setze(drag.b + (drag.x - e.clientX), false); });
      const ende = e => { if (!drag || e.pointerId !== drag.id) return; drag = null; document.body.classList.remove('resizing-col'); setze(this.eigen.offsetWidth, true); };
      grip.addEventListener('pointerup', ende); grip.addEventListener('pointercancel', ende);
      grip.addEventListener('dblclick', () => setze(null));
      grip.addEventListener('keydown', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); setze(this.eigen.offsetWidth + (e.key === 'ArrowLeft' ? 20 : -20), true); } });
      let b = null; try { b = parseInt(localStorage.getItem('wg.kiw.eigenb'), 10); } catch (e) { }
      if (b > 0) this.eigen.style.width = b + 'px';
      return grip;
    }

    /** Ziehleiste zwischen Arbeitsfläche und Ausgaben – wie beim Terminal; Höhe im Browser gemerkt, Doppelklick: Standard */
    ergebnisGriff() {
      const grip = h('div', { class: 'kiw-erg-grip', role: 'separator', 'aria-orientation': 'horizontal', title: 'Höhe der Ausgaben ändern (Doppelklick: Standard)' });
      const maxH = () => Math.max(80, this.host.clientHeight - 140);
      const setze = (px, merken) => {
        if (px === null) { this.ergebnis.style.height = ''; this.ergebnis.classList.remove('fest'); try { localStorage.removeItem('wg.kiw.ergh'); } catch (e) { } }
        else { px = Math.round(Math.min(maxH(), Math.max(60, px))); this.ergebnis.style.height = px + 'px'; this.ergebnis.classList.add('fest'); if (merken) try { localStorage.setItem('wg.kiw.ergh', String(px)); } catch (e) { } }
        this.zeichneKanten();
      };
      let drag = null;
      grip.addEventListener('pointerdown', e => { if (e.button !== undefined && e.button !== 0) return; drag = { id: e.pointerId, y: e.clientY, h: this.ergebnis.offsetHeight }; try { grip.setPointerCapture(e.pointerId); } catch (err) { } document.body.classList.add('resizing-term'); e.preventDefault(); });
      grip.addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.id) return; setze(drag.h + (drag.y - e.clientY), false); });
      const ende = e => { if (!drag || e.pointerId !== drag.id) return; drag = null; document.body.classList.remove('resizing-term'); setze(this.ergebnis.offsetHeight, true); };
      grip.addEventListener('pointerup', ende); grip.addEventListener('pointercancel', ende);
      grip.addEventListener('dblclick', () => setze(null));
      grip.addEventListener('keydown', e => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); setze(this.ergebnis.offsetHeight + (e.key === 'ArrowUp' ? 20 : -20), true); } });
      grip.tabIndex = 0;
      this.ergGriffSetze = setze;
      return grip;
    }

    // ------------------------------------------------------------ Verknüpfung mit Pipeline.java (verknuepfung.js)
    /** Name der Klasse mit dem Bereich <KI-Werkstatt> … </KI-Werkstatt> oder null */
    javaDatei() { const f = this.app.project && this.app.project.files; if (!f) return null; for (const [n, src] of Object.entries(f)) if (n.endsWith('.java') && src.includes(V.AUF)) return n; return null; }
    /** Änderungen aus Pipeline.java übernehmen (Java → Werkstatt). Liefert false bei einem Fehler im Bereich. */
    javaHolen() {
      const d = this.javaDatei(); this.javaZuletzt = d ? this.app.project.files[d] : null;
      if (!d) { this.javaKonflikt = null; this.javaChip(); return true; }
      const f = V.finde(this.app.project.files[d]);
      const r = f.fehler ? { fehler: f.fehler, zeile: 0 } : V.lies(f, this.pl);
      if (r.fehler) { this.javaKonflikt = Object.assign({ datei: d }, r); this.javaChip(); return false; }
      this.javaKonflikt = null;
      if (!V.gleich(r.pl, this.pl)) {
        // nicht über geaendert(): sonst würde die Werkstatt den Bereich sofort neu schreiben (und Kommentare darin löschen)
        this.pl = r.pl; this.sel = null; this.selEdge = null; this.erg = new Map(); this.veraltet = true; this.speichern(); this.zeichnePalette(); this.zeichne();
        ui.toast('Änderung aus ' + d + ' übernommen', 'ok');
      }
      this.javaChip(); return true;
    }
    /** Pipeline in den Bereich von Pipeline.java schreiben (Werkstatt → Java) */
    javaSchreiben() {
      const d = this.javaDatei(); if (!d) { this.javaChip(); return; }
      if (this.javaKonflikt) { this.javaChip(); return; }   // Fehler im Java-Bereich: nichts überschreiben, was jemand gerade schreibt
      const alt = this.app.project.files[d], neu = V.ersetze(alt, this.pl);
      if (neu === null) { this.javaNichtKette = V.bereichZeilen(this.pl).probleme; this.javaChip(); return; }
      this.javaNichtKette = null;
      if (neu !== alt.replace(/\r\n/g, '\n')) {
        this.app.project.files[d] = neu; this.app.markDirty(d); this.javaZuletzt = neu; this.javaGeschrieben = true;
        if (this.app.editor && this.app.editor.reloadFile) try { this.app.editor.reloadFile(d); } catch (e) { }
        this.app.scheduleSave();
      }
      this.javaChip();
    }
    /** Solange die Werkstatt offen ist: Pipeline.java beobachten (z. B. Editor in der geteilten Ansicht) */
    pollStart() {
      clearInterval(this.pollTimer);
      this.pollTimer = setInterval(() => { if (this.laeuft || !this.host.isConnected) return; const d = this.javaDatei(); const t = d ? this.app.project.files[d] : null; if (t !== this.javaZuletzt) this.javaHolen(); }, 1200);
    }
    javaChip() {
      if (!this.javaEl) return;
      const d = this.javaDatei();
      this.javaEl.style.display = d ? '' : 'none'; if (!d) return;
      const k = this.javaKonflikt;
      this.javaEl.className = 'kiw-java' + (k ? ' konflikt' : this.javaNichtKette ? ' warn' : '');
      this.javaEl.textContent = k ? `☕ ${k.datei}${k.zeile ? ', Zeile ' + k.zeile : ''}: ${k.fehler}` : this.javaNichtKette ? `☕ ${d} bleibt unverändert: ${this.javaNichtKette[0]}` : `☕ verknüpft mit ${d}`;
      this.javaEl.title = k ? (k.text ? '„' + k.text + '“ – ' : '') + 'Solange der Bereich in ' + k.datei + ' einen Fehler hat, ändert die Werkstatt dort nichts. Fehler beheben oder Pipeline ▾ → „Pipeline.java aus der Werkstatt neu schreiben“.'
        : 'Änderungen an der Pipeline ändern die Zeilen zwischen <KI-Werkstatt> und </KI-Werkstatt> in ' + d + ' – und umgekehrt.';
    }
    async javaVerknuepfen() {
      const app = this.app;
      let pl = JSON.parse(JSON.stringify(this.pl));
      const k = V.kette(pl);
      if (k.probleme.length) { ui.alert('Mit Java verknüpfen', h('div', null, h('p', null, 'Verknüpfen geht nur mit einer einfachen Kette: Daten → (Annotieren) → Aufteilen → Tokenisieren → (Stoppwörter, Stemming, Bigramme) → Bag of Words → Trainieren (mit Neuronalem Netz oder k-nächsten Nachbarn) → Testen → Bewerten.'), h('ul', null, k.probleme.map(p => h('li', null, p))))); return; }
      const neueDateien = {};
      const csv = k.folge[0].typ === 'daten-csv' ? k.folge[0] : null;
      if (csv) {
        const r = await B.fuehreAus({ nodes: [csv], edges: [] }, {}); const x = r.erg.get(csv.id);
        if (x.fehler) { ui.alert('Mit Java verknüpfen', 'CSV: ' + x.fehler); return; }
        let name = 'Daten'; while (app.project.files[name + '.java']) name += '2';
        neueDateien[name] = V.datenKlasse(name, x.wert);
        Object.assign(csv, { typ: 'daten-klasse', p: Object.assign(B.std('daten-klasse'), { klasse: name }) });
        pl = B.normalisiere(pl);
      }
      let kip = null;
      if (!app.project.files['KIPipeline.java']) {
        const r = await fetch(WG.kiw.basis + 'java/KIPipeline.java' + WG.kiw.version);
        if (!r.ok) { ui.alert('Mit Java verknüpfen', 'KIPipeline.java wurde nicht gefunden.'); return; }
        kip = await r.text();
      }
      const name = await this.klassenName('Pipeline'); if (!name) return;
      neueDateien[name] = V.pipelineJava(pl, name);
      if (kip) neueDateien.KIPipeline = kip;
      const ok = await ui.confirm('Mit Java verknüpfen', h('div', null, h('p', null, 'Die Werkstatt legt diese Klassen an: ' + Object.keys(neueDateien).map(n => n + '.java').join(', ') + '.'),
        h('p', null, `In ${name}.java stehen die Bausteine als Zeilen p.baustein(…);. Ändern Sie dort etwas, übernimmt die Werkstatt es; ändern Sie die Pipeline, ändert die Werkstatt diese Zeilen.`),
        csv ? h('p', { class: 'wg-small' }, 'Die CSV-Daten werden in eine Java-Klasse übernommen; der Datenbaustein liest sie dann aus dieser Klasse.') : null), 'Verknüpfen');
      if (!ok) return;
      for (const [n, src] of Object.entries(neueDateien)) { app.project.files[n + '.java'] = src; app.dirty.add(n + '.java'); }
      this.pl = B.normalisiere(pl); this.speichern(); await app.saveProject(); app.renderDiagram();
      this.status('Projekt wird kompiliert …'); await app.compile(true); this.status('');
      this.javaHolen(); this.zeichnePalette(); this.zeichne();
      ui.toast(`Verknüpft mit ${name}.java – Rechtsklick auf ${name} → main startet die Pipeline in Java`, 'ok');
    }
    status(t, cls) { this.statusEl.textContent = t || ''; this.statusEl.className = 'kiw-status ' + (cls || ''); }

    erlaubt(typ) { const e = this.pl.erlaubteBausteine; return !Array.isArray(e) || e.includes(typ); }
    /** Palette „Text | Bilder | alle“: ohne Wahl richtet sie sich nach den Bausteinen der Pipeline */
    paletteModus() {
      if (this.paletteArt) return this.paletteArt;
      const bild = this.pl.nodes.some(n => B.BAUSTEINE[n.typ].kette === 'bild'), text = this.pl.nodes.some(n => B.BAUSTEINE[n.typ].kette === 'text');
      return bild && !text ? 'bild' : text && !bild ? 'text' : 'alle';
    }
    zeichnePalette() {
      this.palette.innerHTML = '';
      const modus = this.paletteModus();
      const hatBild = Object.keys(B.BAUSTEINE).some(t => B.BAUSTEINE[t].kette === 'bild' && this.erlaubt(t)), hatText = Object.keys(B.BAUSTEINE).some(t => B.BAUSTEINE[t].kette === 'text' && this.erlaubt(t));
      if (hatBild && hatText) this.palette.appendChild(h('div', { class: 'kiw-pumschalter', role: 'group', 'aria-label': 'Bausteine für' },
        [['text', 'Text'], ['bild', 'Bilder'], ['alle', 'alle']].map(([m, l]) => h('button', { class: 'kiw-pum' + (modus === m ? ' aktiv' : ''), 'aria-pressed': String(modus === m), title: m === 'alle' ? 'Alle Bausteine zeigen' : 'Nur Bausteine für ' + l + ' (und gemeinsame) zeigen', onClick: () => { this.paletteArt = m; this.zeichnePalette(); } }, l))));
      for (const g of B.GRUPPEN) {
        if (g.versteckt) continue;
        const typen = Object.keys(B.BAUSTEINE).filter(t => B.BAUSTEINE[t].gruppe === g.id && this.erlaubt(t) && (modus === 'alle' || !B.BAUSTEINE[t].kette || B.BAUSTEINE[t].kette === modus));
        if (!typen.length) continue;
        this.palette.appendChild(h('div', { class: 'kiw-pgruppe', style: { borderLeftColor: g.farbe } }, h('div', { class: 'kiw-pgtitel' }, g.titel),
          typen.map(t => h('button', { class: 'kiw-pbtn', title: B.BAUSTEINE[t].info, onClick: () => this.hinzufuegen(t) }, '+ ' + B.BAUSTEINE[t].titel))));
      }
      this.btnJava.style.display = this.pl.codeExport === false ? 'none' : '';
    }

    // ------------------------------------------------------------ Bearbeiten
    hinzufuegen(typ) {
      let id = typ.replace(/[^a-z]/g, '').slice(0, 3), i = 1; while (this.pl.nodes.some(n => n.id === id + i)) i++; id = id + i;
      const maxY = this.pl.nodes.reduce((m, n) => Math.max(m, n.y), -150);
      const sc = this.flaeche.parentElement;
      const x = 20 + Math.round((sc ? sc.scrollLeft : 0) / 10) * 10;
      this.pl.nodes.push({ id, typ, x, y: maxY + 170, p: B.std(typ) });
      this.sel = id; this.selEdge = null; this.geaendert();
      const el = this.flaeche.querySelector(`[data-id="${id}"]`); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    loescheKnoten(id) { this.pl.nodes = this.pl.nodes.filter(n => n.id !== id); this.pl.edges = this.pl.edges.filter(e => e.von !== id && e.nach !== id); this.erg.delete(id); if (this.sel === id) this.sel = null; this.geaendert(); }
    loescheKante(i) { this.pl.edges.splice(i, 1); this.selEdge = null; this.geaendert(); }
    verbindeVon(id) { this.verbinde = this.verbinde === id ? null : id; this.selEdge = null; this.zeichne(); if (this.verbinde) this.status('Jetzt einen passenden Eingang (hervorgehoben) antippen – Esc bricht ab.'); else this.status(''); }
    verbindeNach(id, port) {
      const von = this.verbinde; if (!von) return;
      const grund = B.pruefeVerbindung(this.pl, von, id, port);
      // abgelehnt: Verbindungsmodus beenden (sonst schaltet das nächste Antippen des Ausgangs ihn nur aus) und Grund stehen lassen
      if (grund) { ui.toast(grund, 'error'); this.verbinde = null; this.zeichne(); this.status('✗ ' + grund, 'fehler'); return; }
      this.pl.edges = this.pl.edges.filter(e => !(e.nach === id && e.port === port));
      this.pl.edges.push({ von, nach: id, port });
      this.verbinde = null; this.status(''); this.geaendert();
    }
    taste(e) {
      if (!this.host.isConnected) return;
      const t = e.target; const inForm = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || (t.closest && t.closest('.CodeMirror')));
      if (document.querySelector('.wg-overlay')) return;
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); this.ausfuehren(); return; }
      if (inForm) return;
      if (e.key === 'Escape') { if (this.verbinde) { this.verbinde = null; this.status(''); this.zeichne(); } else WG.kiw.schliessen(this.app); e.preventDefault(); }
      else if (e.key === 'Delete' || e.key === 'Backspace') { if (this.selEdge !== null) { this.loescheKante(this.selEdge); e.preventDefault(); } else if (this.sel) { this.loescheKnoten(this.sel); e.preventDefault(); } }
    }

    // ------------------------------------------------------------ Selbsttest (für „eigene Methode“)
    selbsttestFuer(n) {
      if (!B.nutztProjekt(n) || !this.selbsttest) return null;
      const tests = B.PROJEKT[n.typ].tests;
      const zeilen = this.selbsttest.filter(z => tests.includes(z.aufgabe));
      return { fehler: zeilen.filter(z => !z.ok), ok: zeilen.filter(z => z.ok), tests };
    }
    fuehreSelbsttestAus() {
      this.selbsttest = null;
      const app = this.app, C = app.classes && app.classes.Selbsttest;
      if (!C || typeof C.main !== 'function') return;
      const out = [], alt = rt.$out;
      rt.$out = s => out.push(String(s));
      try { rt.$resetHang && rt.$resetHang(); let r = C.main(rt.$arr('String', [])); if (rt.$isGen && rt.$isGen(r)) { let s, n = 0; do { s = r.next(); } while (!s.done && ++n < 1e6); } }
      catch (e) { out.push('\nFEHLER  ?  Selbsttest bricht ab: ' + (e && e.message || e)); }
      finally { try { rt.$flushOut && rt.$flushOut(); } catch (e) { } rt.$out = alt; }
      this.selbsttest = out.join('').split('\n').map(z => /^(OK|FEHLER)\s+([A-Z]\d?)\s+(.*)$/.exec(z.trim())).filter(Boolean).map(m => ({ ok: m[1] === 'OK', aufgabe: m[2], text: m[3] }));
    }

    // ------------------------------------------------------------ Zeichnen
    zeichne() {
      for (const el of [...this.flaeche.querySelectorAll('.kiw-node')]) el.remove();
      let maxX = 600, maxY = 300;
      for (const n of this.pl.nodes) { const el = this.knoten(n); this.flaeche.appendChild(el); maxX = Math.max(maxX, n.x + NODE_W + 80); maxY = Math.max(maxY, n.y + 220); }
      this.flaeche.style.width = maxX + 'px'; this.flaeche.style.height = maxY + 'px';
      this.zeichneKanten();
      this.zeichneEigen();
      this.zeichneErgebnis();
      this.btnRun.disabled = this.laeuft; this.btnStop.style.display = this.laeuft ? '' : 'none';
    }
    knoten(n) {
      const def = B.BAUSTEINE[n.typ], g = GR[def.gruppe], r = this.erg.get(n.id);
      const st = this.laeuft && this.aktiv === n.id ? 'laeuft' : r ? (r.fehler ? 'fehler' : 'ok') : '';
      const stText = { laeuft: '… läuft', fehler: '✗ Fehler', ok: '✓ fertig' }[st] || '';
      const sTest = this.selbsttestFuer(n);
      const ports = def.ein.map((typ, i) => {
        const belegt = this.pl.edges.some(e => e.nach === n.id && e.port === i);
        const passt = this.verbinde && !B.pruefeVerbindung(this.pl, this.verbinde, n.id, i);
        const opt = def.einOptional && def.einOptional[i];
        return h('button', { class: 'kiw-port ein' + (belegt ? ' belegt' : '') + (passt ? ' passt' : ''), 'data-port': i, title: `Eingang: ${typ} – ${B.TYPEN[typ]}${opt ? ' (optional)' : ''}`, 'aria-label': `Eingang ${typ} von ${def.titel}`,
          onClick: ev => { ev.stopPropagation(); if (this.verbinde) this.verbindeNach(n.id, i); else { const k = this.pl.edges.findIndex(e => e.nach === n.id && e.port === i); if (k >= 0) { this.selEdge = k; this.sel = null; this.zeichne(); } } } },
          h('span', { class: 'kiw-dot' }), h('span', { class: 'kiw-plabel' }, typ + (opt ? '?' : '')));
      });
      const aus = def.aus ? h('button', { class: 'kiw-port aus' + (this.verbinde === n.id ? ' aktiv' : ''), title: `Ausgang: ${def.aus} – ${B.TYPEN[def.aus]}. Antippen, dann einen Eingang antippen.`, 'aria-label': `Ausgang ${def.aus} von ${def.titel} verbinden`,
        onClick: ev => { ev.stopPropagation(); this.verbindeVon(n.id); } }, h('span', { class: 'kiw-plabel' }, def.aus), h('span', { class: 'kiw-dot' })) : null;
      const kopf = h('div', { class: 'kiw-nkopf', style: { background: g.farbe } }, h('span', null, n.typ === 'platzhalter' ? (n.p.name || def.titel) : def.titel), h('span', { class: 'kiw-nst' }, stText));
      const eigenTag = B.nutztProjekt(n) ? h('div', { class: 'kiw-eigentag' + (sTest && sTest.fehler.length ? ' rot' : ''), title: sTest && sTest.fehler.length ? 'Selbsttest: ' + sTest.fehler.map(z => z.aufgabe + ' ' + z.text).join('\n') : 'Rechnet mit der Methode aus dem Projekt' },
        sTest && sTest.fehler.length ? `⚠ eigene Methode – Selbsttest ${sTest.tests.join('/')}: ${sTest.fehler.length} Fehler` : `★ eigene Methode: ${PROJEKT_TITEL[n.typ]}`) : null;
      const el = h('div', { class: 'kiw-node' + (this.sel === n.id ? ' sel' : '') + (st ? ' ' + st : '') + (sTest && sTest.fehler.length ? ' selbsttest' : '') + (n.typ === 'platzhalter' ? ' platz' : ''), 'data-id': n.id, style: { left: n.x + 'px', top: n.y + 'px', width: NODE_W + 'px' } },
        kopf, eigenTag, h('div', { class: 'kiw-nkoerper' }, h('div', { class: 'kiw-ports' }, h('div', { class: 'kiw-eins' }, ports), aus), h('div', { class: 'kiw-nsum' }, this.zusammenfassung(n))));
      this.ziehbar(el, kopf, n);
      el.addEventListener('click', ev => { if (ev.target.closest('.kiw-port')) return; if (this.verbinde && this.verbinde !== n.id) { const i = B.BAUSTEINE[n.typ].ein.findIndex((_, k) => !B.pruefeVerbindung(this.pl, this.verbinde, n.id, k)); if (i >= 0) { this.verbindeNach(n.id, i); return; } } this.sel = n.id; this.selEdge = null; this.zeichne(); });
      return el;
    }
    zusammenfassung(n) {
      const p = n.p, r = this.erg.get(n.id), w = r && r.wert;
      switch (n.typ) {
        case 'daten-klasse': return `${p.klasse}.${p.trT}() …`;
        case 'daten-csv': return `${Math.max(0, K.parseCSV(p.csv).length - 1)} Zeilen`;
        case 'annotieren': return `${(p.zeilen || []).filter(z => z.text.trim()).length} eigene Sätze`;
        case 'aufteilen': return p.modus === 'spalte' ? 'nach Spalte „Teil“' : `zufällig, ${Math.round(p.anteil * 100)} % Test${p.geschichtet ? ', geschichtet' : ''}`;
        case 'stoppwoerter': return `${String(p.liste).split(/[\s,;]+/).filter(Boolean).length} Wörter`;
        case 'bigramme': return p.einzeln ? 'Wortpaare + Einzelwörter' : 'nur Wortpaare';
        case 'bow': return (p.modus === 'binaer' ? 'binär' : 'Häufigkeit') + (w ? ` · ${w.woerterbuch.gibGroesse()} Wörter` : '');
        case 'netz': return `${p.verdeckt} Neuronen · LR ${String(p.lernrate).replace('.', ',')} · ${p.durchlaeufe}×`;
        case 'baum': return `Tiefe ≤ ${p.maxTiefe}`;
        case 'knn': return `k = ${p.k}, ${p.abstand === 'kosinus' ? 'Kosinus' : 'euklidisch'}`;
        case 'testen': return w ? `${w.test.filter(x => x.erwartet === x.vorhergesagt).length} von ${w.test.length} richtig` : 'Testdaten klassifizieren';
        case 'bewerten': return w ? 'Genauigkeit ' + pct(w.bewertung.genauigkeit()) : 'Konfusionsmatrix';
        case 'trainieren': return w ? (w.art === 'netz' ? 'Fehler ' + zahl(w.mittel) : w.beschreibung) : 'Modell anpassen';
        case 'platzhalter': return 'aus Orange, ohne Wirkung';
        case 'daten-bilder': return w ? `${w.namen.length} Bilder, ${new Set(w.labels).size} Klassen` : { name: 'Label aus Dateiname', ordner: 'Label aus Ordnername', csv: 'Label aus Tabelle' }[p.quelle] || '';
        case 'aufteilen-bild': return p.modus === 'spalte' ? 'nach Ordner training/test' : `zufällig, ${Math.round(p.anteil * 100)} % Test${p.geschichtet ? ', geschichtet' : ''}`;
        case 'bilder-veraendern': return `${{ drehen: 'drehen ±' + String(p.staerke).replace('.', ',') + '°', rauschen: 'Rauschen ' + String(p.staerke).replace('.', ','), verdecken: 'verdecken ' + Math.round(p.staerke * 100) + ' %', helligkeit: 'Helligkeit ±' + Math.round(p.staerke * 100) + ' %', spiegeln: 'spiegeln', verschieben: 'verschieben ' + Math.round(p.staerke * 100) + ' %' }[p.art] || p.art} · ${{ test: 'Test', training: 'Training', beide: 'beide' }[p.auf]}${p.modus === 'hinzufuegen' ? ' · +' + p.kopien + ' Kopie' + (p.kopien > 1 ? 'n' : '') : ''}`;
        case 'pixel-merkmale': return `${p.groesse} × ${p.groesse} · ${p.farbe === 'grau' ? 'grau' : 'Farbe'}${p.normierung === 'binaer' ? ' · s/w' : p.normierung === 'invertiert' ? ' · dunkel = 1' : ''}` + (w ? ` · ${w.woerterbuch.gibGroesse()} Zahlen` : '');
        default: return '';
      }
    }
    ziehbar(el, griff, n) {
      griff.style.touchAction = 'none';
      griff.addEventListener('pointerdown', e => {
        if (e.button !== undefined && e.button !== 0) return;
        const sx = e.clientX, sy = e.clientY, ox = n.x, oy = n.y; let bewegt = false;
        griff.setPointerCapture(e.pointerId);
        const mv = ev => { const dx = ev.clientX - sx, dy = ev.clientY - sy; if (!bewegt && Math.hypot(dx, dy) < 5) return; bewegt = true; n.x = Math.max(0, Math.round((ox + dx) / 10) * 10); n.y = Math.max(0, Math.round((oy + dy) / 10) * 10); el.style.left = n.x + 'px'; el.style.top = n.y + 'px'; this.zeichneKanten(); };
        const up = () => { griff.removeEventListener('pointermove', mv); griff.removeEventListener('pointerup', up); griff.removeEventListener('pointercancel', up); if (bewegt) { this.speichern(); this.zeichne(); } };
        griff.addEventListener('pointermove', mv); griff.addEventListener('pointerup', up); griff.addEventListener('pointercancel', up);
      });
    }
    portPos(id, art, port) {
      const el = this.flaeche.querySelector(`.kiw-node[data-id="${id}"]`); if (!el) return null;
      const p = art === 'aus' ? el.querySelector('.kiw-port.aus .kiw-dot') : el.querySelector(`.kiw-port.ein[data-port="${port}"] .kiw-dot`);
      if (!p) return null;
      const fr = this.flaeche.getBoundingClientRect(), r = p.getBoundingClientRect();
      return { x: r.left - fr.left + r.width / 2, y: r.top - fr.top + r.height / 2 };
    }
    zeichneKanten() {
      const s = this.kanten; while (s.firstChild) s.removeChild(s.firstChild);
      s.setAttribute('width', this.flaeche.style.width); s.setAttribute('height', this.flaeche.style.height);
      this.pl.edges.forEach((e, i) => {
        const a = this.portPos(e.von, 'aus'), b = this.portPos(e.nach, 'ein', e.port); if (!a || !b) return;
        const dx = Math.max(40, Math.abs(b.x - a.x) / 2);
        const d = `M${a.x},${a.y} C${a.x + dx},${a.y} ${b.x - dx},${b.y} ${b.x},${b.y}`;
        const hit = svg('path', { d, class: 'kiw-kante-hit' });
        hit.addEventListener('click', ev => { ev.stopPropagation(); this.selEdge = i; this.sel = null; this.zeichne(); });
        s.appendChild(svg('path', { d, class: 'kiw-kante' + (this.selEdge === i ? ' sel' : '') }));
        s.appendChild(hit);
      });
    }

    // ------------------------------------------------------------ Eigenschaften
    zeichneEigen() {
      const E = this.eigen; E.innerHTML = '';
      E.append(this.betaHinweis());
      if (this.selEdge !== null && this.pl.edges[this.selEdge]) {
        const e = this.pl.edges[this.selEdge], q = this.pl.nodes.find(n => n.id === e.von), z = this.pl.nodes.find(n => n.id === e.nach);
        E.append(h('h3', null, 'Verbindung'), h('p', null, `${B.BAUSTEINE[q.typ].titel} → ${B.BAUSTEINE[z.typ].titel}`), h('p', { class: 'wg-small' }, `Typ: ${B.BAUSTEINE[q.typ].aus} (${B.TYPEN[B.BAUSTEINE[q.typ].aus]})`),
          h('button', { class: 'wg-btn', onClick: () => this.loescheKante(this.selEdge) }, 'Verbindung löschen'));
        return;
      }
      const n = this.pl.nodes.find(x => x.id === this.sel);
      if (!n) {
        const hin = B.hinweise(this.pl, this.erg);
        E.append(h('h3', null, 'So geht’s'),
          h('ol', { class: 'kiw-hilfe' }, h('li', null, 'Bausteine links antippen, um sie hinzuzufügen.'), h('li', null, 'Ausgang (rechts) antippen, dann einen hervorgehobenen Eingang (links) – schon sind beide verbunden.'), h('li', null, 'Baustein antippen: Einstellungen erscheinen hier – auch „Rechnet mit: eigener Methode“.'), h('li', null, '▶ Ausführen rechnet die Pipeline; Ergebnisse unten.'), h('li', null, '⤓ Als Java schreibt die Pipeline als Klasse ins Projekt; „Pipeline ▾“: Orange, Modell einfrieren, Rückweg.')),
          ...(hin.length ? [h('div', { class: 'kiw-hinweise' }, h('b', null, 'Hinweise'), hin.map(x => h('div', null, x.text)))] : []));
        return;
      }
      const def = B.BAUSTEINE[n.typ];
      E.append(h('h3', null, n.typ === 'platzhalter' ? (n.p.name || def.titel) : def.titel), h('p', { class: 'wg-small' }, def.info));
      for (const p of def.param) {
        if (p.nur && Object.entries(p.nur).some(([k, v]) => n.p[k] !== v)) continue;
        const set = v => { n.p[p.key] = v; if (n.typ === 'bilder-veraendern' && p.key === 'art' && B.STAERKE_STD[v] !== undefined) n.p.staerke = B.STAERKE_STD[v]; this.geaendert(); };
        let inp;
        if (p.typ === 'annotation') { E.append(this.annotationsEditor(n)); continue; }
        if (p.typ === 'select') inp = h('select', { class: 'wg-input', onChange: e => set(e.target.value) }, p.werte.map(([v, l]) => h('option', { value: v, selected: n.p[p.key] === v }, l)));
        else if (p.typ === 'bool') inp = h('input', { type: 'checkbox', checked: !!n.p[p.key], onChange: e => set(e.target.checked) });
        else if (p.typ === 'textarea') { inp = h('textarea', { class: 'wg-input kiw-csv', rows: p.key === 'liste' ? 5 : 10, spellcheck: 'false' }); inp.value = n.p[p.key]; inp.addEventListener('change', e => set(e.target.value)); }
        else if (p.typ === 'zahl' || p.typ === 'ganz') inp = h('input', { type: 'number', class: 'wg-input', value: n.p[p.key], step: p.typ === 'ganz' ? 1 : (p.schritt || 'any'), min: p.min, max: p.max, onChange: e => { const v = p.typ === 'ganz' ? parseInt(e.target.value, 10) : parseFloat(String(e.target.value).replace(',', '.')); if (Number.isFinite(v)) set(v); else e.target.value = n.p[p.key]; } });
        else inp = h('input', { type: 'text', class: 'wg-input', value: n.p[p.key], onChange: e => set(e.target.value.trim()) });
        E.append(p.typ === 'bool' ? h('label', { class: 'kiw-feld kiw-check' }, inp, ' ' + p.label) : h('label', { class: 'kiw-feld' }, h('span', null, p.label), inp));
      }
      if (B.nutztProjekt(n)) {
        const f = B.projektPruefen(n, this.app.meta), sT = this.selbsttestFuer(n);
        E.append(h('div', { class: 'kiw-projektinfo' + (f || (sT && sT.fehler.length) ? ' rot' : '') },
          f ? '✗ ' + f : `Rechnet mit den Methoden aus dem Projekt (Selbsttest-Aufgaben ${B.PROJEKT[n.typ].tests.join(', ')}).`,
          sT ? h('div', null, sT.fehler.length ? `Selbsttest: ${sT.fehler.length} von ${sT.fehler.length + sT.ok.length} Prüfungen fehlgeschlagen:` : `Selbsttest: alle ${sT.ok.length} Prüfungen bestanden.`, sT.fehler.length ? h('ul', null, sT.fehler.slice(0, 8).map(z => h('li', null, z.aufgabe + ' – ' + z.text))) : null) : null));
      }
      if (n.typ === 'daten-csv') E.append(h('button', { class: 'wg-btn', onClick: async () => { const f = await ui.pickFile('.csv,.txt,text/csv'); if (f && f[0]) { n.p.csv = await f[0].text(); this.geaendert(); } } }, 'CSV-Datei laden…'));
      E.append(h('div', { class: 'kiw-sep' }), h('button', { class: 'wg-btn danger', onClick: () => this.loescheKnoten(n.id) }, 'Baustein löschen'));
    }
    annotationsEditor(n) {
      const z = n.p.zeilen = n.p.zeilen || [];
      const klassen = ['positiv', 'neutral', 'negativ'];
      const box = h('div', { class: 'kiw-anno' });
      const neu = () => { z.push({ text: '', label: '', teil: 'test' }); this.geaendert(); setTimeout(() => { const t = this.eigen.querySelectorAll('.kiw-anno textarea'); if (t.length) t[t.length - 1].focus(); }, 0); };
      z.forEach((r, i) => {
        const txt = h('textarea', { class: 'wg-input', rows: 2, placeholder: 'Rückmeldung, z. B. „Die Soße war echt nicht übel.“', 'aria-label': 'Satz ' + (i + 1) }); txt.value = r.text;
        txt.addEventListener('change', e => { r.text = e.target.value; this.geaendert(); });
        box.append(h('div', { class: 'kiw-anno-zeile' + (r.text.trim() && !r.label ? ' offen' : '') }, txt,
          h('div', { class: 'kiw-anno-wahl' },
            h('select', { class: 'wg-input', 'aria-label': 'Label', onChange: e => { r.label = e.target.value; this.geaendert(); } }, h('option', { value: '', selected: !r.label }, '– Label –'), klassen.map(k => h('option', { value: k, selected: r.label === k }, k))),
            h('select', { class: 'wg-input', 'aria-label': 'Teil', onChange: e => { r.teil = e.target.value; this.geaendert(); } }, ['test', 'training'].map(k => h('option', { value: k, selected: r.teil === k }, k))),
            h('button', { class: 'wg-btn', title: 'Satz entfernen', onClick: () => { z.splice(i, 1); this.geaendert(); } }, '✕'))));
      });
      box.append(h('button', { class: 'wg-btn', onClick: neu }, '+ Satz hinzufügen'),
        h('p', { class: 'wg-small' }, 'Tipp: Zu zweit getrennt annotieren und vergleichen – wo seid ihr euch uneinig? Eigene Sätze im Teil „test“ prüfen, wie gut das Modell mit neuen Formulierungen klarkommt.'));
      return box;
    }

    // ------------------------------------------------------------ Ausführen
    ladeArray(klasse, methode) {
      const app = this.app, meta = app.meta && app.meta[klasse];
      if (!meta || !app.classes || !app.classes[klasse]) throw new Error(`Klasse ${klasse} ist nicht kompiliert (Projekt kompilieren)`);
      const m = (meta.methods || []).find(x => x.name === methode && x.isStatic && x.params.length === 0);
      if (!m) throw new Error(`${klasse} hat keine statische Methode ${methode}()`);
      return this.ablauf(() => app.classes[klasse][m.jsName](), `${klasse}.${methode}()`);
    }
    /** Ruft übersetzten Java-Code synchron auf (Generatoren werden bis zum Ende ausgeführt) und übersetzt Java-Ausnahmen */
    ablauf(fn, wo) {
      try {
        rt.$resetHang && rt.$resetHang();
        let r = fn();
        if (rt.$isGen && rt.$isGen(r)) { let s, n = 0; do { s = r.next(); if (++n > 5e6) throw new Error(`${wo} endet nicht`); if (!s.done && s.value && (s.value.ask !== undefined || s.value.sleep !== undefined)) throw new Error(`${wo} wartet auf Eingaben oder schläft – nicht erlaubt`); } while (!s.done); r = s.value; }
        return r;
      } catch (e) {
        if (e && e.message && /endet nicht|nicht erlaubt/.test(e.message)) throw e;
        const je = rt.$wrap ? rt.$wrap(e) : e;
        const name = je && je.constructor && (je.constructor.$javaName || je.constructor.name) || 'Fehler';
        const msg = je && typeof je.getMessage === 'function' ? je.getMessage() : (e && e.message) || String(e);
        const err = new Error(`${wo}: ${name}${msg ? ' – ' + msg : ''}`); err.$javaText = err.message; throw err;
      }
    }
    projektCtx() {
      const app = this.app;
      const meta = () => app.meta || {};
      const konv = (types, args) => args.map((a, i) => { const t = types[i] || ''; if (/\[\]$/.test(t) && Array.isArray(a) && !a.$elemType) return rt.$arr(t.slice(0, -2), a.slice()); return a; });
      const methode = (k, name, n, statisch) => { const c = meta()[k]; const m = c && (c.methods || []).find(x => x.name === name && x.params.length === n && (statisch === undefined || !!x.isStatic === statisch)); if (!m) throw new Error(`${k}.${name}(…) fehlt`); return m; };
      return {
        meta,
        arr: (t, a) => rt.$arr(t, a.slice()),
        statisch: (k, name, args) => { const m = methode(k, name, args.length, true); return this.ablauf(() => app.classes[k][m.jsName](...konv(m.params, args)), `${k}.${name}`); },
        neu: (k, args) => { const c = meta()[k]; const ctor = (c.ctors || []).find(x => x.params.length === args.length) || { index: 0, params: [] }; return this.ablauf(() => new app.classes[k](ctor.index, ...konv(ctor.params, args)), `new ${k}`); },
        rufe: (obj, k, name, args) => { const m = methode(k, name, args.length, false); return this.ablauf(() => obj[m.jsName](...konv(m.params, args)), `${k}.${name}`); },
      };
    }
    /** Alle Bilder des Projekts: direkt im Projektordner (project.images) und in Unterordnern (project.assets) */
    projektBilder() {
      const p = this.app.project || {}, re = WG.Project.IMG_RE, out = [];
      for (const [n, u] of Object.entries(p.images || {})) if (re.test(n)) out.push({ pfad: (p.kind === 'greenfoot' ? 'images/' : '') + n, dataURL: u });
      for (const [n, u] of Object.entries(p.assets || {})) if (re.test(n)) out.push({ pfad: n, dataURL: u });
      return out;
    }
    /** Bild in Originalgröße dekodieren (ohne Skalierung und möglichst ohne Farbprofil-Umrechnung) → { w, h, rgba } */
    async dekodiere(url) {
      const blob = WG.Project.dataUrlToBlob ? WG.Project.dataUrlToBlob(url) : await (await fetch(url)).blob();
      let quelle = null, w, hh;
      try { quelle = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); w = quelle.width; hh = quelle.height; }
      catch (e) {
        quelle = new Image(); const u = URL.createObjectURL(blob);
        try { await new Promise((res, rej) => { quelle.onload = res; quelle.onerror = () => rej(new Error('Bildformat nicht lesbar')); quelle.src = u; }); } finally { URL.revokeObjectURL(u); }
        w = quelle.naturalWidth; hh = quelle.naturalHeight;
      }
      if (!w || !hh) throw new Error('leeres Bild');
      if (!this.dekCanvas) this.dekCanvas = document.createElement('canvas');
      const c = this.dekCanvas; c.width = w; c.height = hh;
      const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.clearRect(0, 0, w, hh); ctx.drawImage(quelle, 0, 0);
      if (quelle.close) quelle.close();
      return { w, h: hh, rgba: ctx.getImageData(0, 0, w, hh).data };
    }
    trainiereImWorker(auftrag, onF) {
      return new Promise((res, rej) => {
        let w; try { w = new Worker(WG.kiw.basis + 'worker.js' + WG.kiw.version); } catch (e) { rej(new Error('Web Worker nicht verfügbar')); return; }
        this.worker = { w, rej };
        w.onmessage = e => { if (e.data.fortschritt !== undefined) onF(e.data.fortschritt); else if (e.data.fertig) { this.worker = null; w.terminate(); res(e.data); } };
        w.onerror = e => { this.worker = null; w.terminate(); rej(new Error('Worker: ' + (e.message || 'Fehler'))); };
        w.postMessage(auftrag);
      });
    }
    abbrechen() { this.abbruch = true; if (this.worker) { this.worker.w.terminate(); const r = this.worker.rej; this.worker = null; r(new Error('abgebrochen')); } this.status('wird abgebrochen …'); }
    async ausfuehren() {
      if (this.laeuft) return;
      this.javaHolen();
      this.laeuft = true; this.abbruch = false; this.erg = new Map(); this.zeichne();
      if (this.app.project && this.app.project.texts[DATEI] === undefined) this.speichern();
      this.status('Pipeline läuft …');
      try {
        const braucht = this.pl.nodes.some(n => n.typ === 'daten-klasse' || B.nutztProjekt(n));
        if (braucht && this.app.dirty && this.app.dirty.size) { this.status('Projekt wird kompiliert …'); await this.app.compile(true); }
        if (this.pl.nodes.some(n => B.nutztProjekt(n))) this.fuehreSelbsttestAus(); else this.selbsttest = null;
        const t0 = performance.now(); let worker = typeof Worker === 'function' && !this.ohneWorker;
        const res = await B.fuehreAus(this.pl, {
          ladeArray: (k, m) => this.ladeArray(k, m),
          projekt: this.projektCtx(),
          trainiereNetz: worker ? (a, f) => this.trainiereImWorker(a, f) : undefined,
          abbruch: () => this.abbruch,
          onStart: id => { this.aktiv = id; this.zeichne(); },
          onFertig: (id, r) => { this.erg.set(id, r); },
          onFortschritt: (id, f) => { const nd = this.pl.nodes.find(x => x.id === id); this.status(`${nd && nd.typ === 'trainieren' ? 'Training' : nd ? B.BAUSTEINE[nd.typ].titel : ''} … ${Math.round(f * 100)} %`); },
          ladeBilder: async () => this.projektBilder(),
          dekodiere: url => this.dekodiere(url),
        });
        this.erg = res.erg; this.aktiv = null; this.veraltet = false;
        const fehler = [...res.erg.entries()].filter(([, r]) => r.fehler && !r.folge);
        if (this.abbruch) this.status('Abgebrochen', 'fehler');
        else if (fehler.length) { this.status(`${fehler.length} Baustein${fehler.length > 1 ? 'e' : ''} mit Fehler – Baustein antippen für Details`, 'fehler'); if (!this.sel) this.sel = fehler[0][0]; }
        else this.status(`Fertig in ${Math.round(performance.now() - t0)} ms`, 'ok');
      } catch (e) { this.status('Fehler: ' + e.message, 'fehler'); }
      this.laeuft = false; this.aktiv = null; this.zeichne();
    }

    // ------------------------------------------------------------ Ergebnisse
    zeichneErgebnis() {
      const E = this.ergebnis; E.innerHTML = '';
      let id = this.sel;
      if (!id || !this.erg.has(id)) { const q = this.pl.nodes.find(n => n.typ === 'bewerten' && this.erg.get(n.id) && this.erg.get(n.id).wert) || this.pl.nodes.find(n => n.typ === 'testen' && this.erg.get(n.id) && this.erg.get(n.id).wert); id = q ? q.id : id; }
      const n = this.pl.nodes.find(x => x.id === id), r = id && this.erg.get(id);
      if (!n || !r) { E.append(h('div', { class: 'kiw-leer' }, this.erg.size ? 'Baustein antippen, um sein Ergebnis zu sehen.' : 'Noch keine Ergebnisse – ▶ Ausführen.')); return; }
      E.append(h('div', { class: 'kiw-ekopf' }, h('b', null, 'Ergebnis: ' + B.BAUSTEINE[n.typ].titel), r.wert && r.wert.projekt ? h('span', { class: 'kiw-eigentag-inline' }, ' ★ mit eigener Methode') : null, this.veraltet ? h('span', { class: 'kiw-veraltet' }, ' (veraltet – Einstellungen geändert, neu ausführen)') : null));
      if (r.fehler) { E.append(h('div', { class: 'kiw-fehlerbox' }, '✗ ' + r.fehler)); return; }
      const v = r.wert, art = B.BAUSTEINE[n.typ].aus;
      const tab = (kopf, zeilen) => h('table', { class: 'kiw-tab' }, h('tr', null, kopf.map(k => h('th', null, k))), zeilen.map(z => h('tr', z.attrs || null, (z.zellen || z).map(c => h('td', null, c)))));
      if (this.bildErgebnis(E, n, v, art, tab)) return;
      if (art === 'Textdaten') {
        E.append(h('p', null, `${v.texte.length} Sätze` + (v.eigene ? ` (davon ${v.eigene} eigene)` : '') + (v.teil ? ` · Spalte „Teil“: ${v.teil.filter(t => t === 'training').length} training, ${v.teil.filter(t => t === 'test').length} test` : ' · ohne Spalte „Teil“')),
          tab(['Nr.', 'Text', 'Label', 'Teil'], v.texte.slice(0, 300).map((t, i) => [String(i + 1), t, v.labels[i], v.teil ? v.teil[i] || '–' : '–'])));
      } else if (art === 'GeteilteDaten') {
        const cnt = (s, k) => s.labels.filter(l => l === k).length;
        E.append(h('p', null, `${v.training.texte.length} Trainings- und ${v.test.texte.length} Testsätze`), tab(['Klasse', 'Training', 'Test'], v.klassen.map(k => [k, String(cnt(v.training, k)), String(cnt(v.test, k))])));
      } else if (art === 'Tokens') {
        E.append(h('p', null, 'Erste Trainingssätze nach diesem Schritt:'), tab(['Text', 'Wörter'], v.training.texte.slice(0, 12).map((t, i) => [t, h('span', null, v.training.tokens[i].map(w => h('span', { class: 'kiw-chip' }, w)))])));
      } else if (art === 'Merkmale') {
        const wb = v.woerterbuch, x0 = v.training.x[0];
        E.append(h('p', null, `Wörterbuch aus den Trainingsdaten: ${wb.gibGroesse()} Wörter → jeder Satz wird ein Vektor mit ${wb.gibGroesse()} Stellen.`),
          h('p', null, 'Beispiel: „' + v.training.texte[0] + '“ → ' + x0.map((x, i) => x ? `${i} (${wb.woerter[i]}${x !== 1 ? ' ×' + x : ''})` : null).filter(Boolean).join(', ')),
          h('div', { class: 'kiw-woerter' }, wb.woerter.map((w, i) => h('span', { class: 'kiw-chip' }, h('small', null, i + ' '), w))));
      } else if (art === 'Modell') {
        E.append(h('p', null, v.art === 'netz' ? `Netz mit ${v.verdeckt} verdeckten Neuronen, Lernrate ${String(v.lernrate).replace('.', ',')}, ${v.durchlaeufe} Durchläufe, Startwert ${v.startwert}. Die Zahl der Eingaben ergibt sich erst aus dem Wörterbuch bzw. der Bildgröße.` : v.art === 'baum' ? `Entscheidungsbaum, höchstens ${v.maxTiefe} Fragen tief, mindestens ${v.minBlatt} Beispiele je Blatt.` : `k-nächste Nachbarn mit k = ${v.k}, Abstand ${v.abstand === 'kosinus' ? 'Kosinus' : 'euklidisch'}.`));
      } else if (art === 'TrainiertesModell') {
        if (v.art === 'netz') E.append(h('p', null, `${v.parameter} Gewichte und Bias gelernt (${v.merkmale.woerterbuch.gibGroesse()} → ${v.cfg.verdeckt} → ${v.merkmale.klassen.length}). Fehler im letzten Durchlauf: ${zahl(v.mittel, 6)}`), this.kurve(v.kurve));
        else if (v.art === 'baum') E.append(h('p', null, 'Entscheidungsbaum: ' + v.beschreibung + '. Jede Frage lautet „Kommt das Wort vor?“.'), this.baumAnsicht(v.baum, v.merkmale.woerterbuch, v.merkmale.klassen));
        else E.append(h('p', null, 'k-nächste Nachbarn ' + v.beschreibung + '. Es wird nichts „gelernt“ – beim Testen werden die ähnlichsten Trainingssätze gesucht.'), this.nachbarAnsicht(v));
      } else if (art === 'Vorhersagen') {
        const richtig = v.test.filter(x => x.erwartet === x.vorhergesagt).length, acc = richtig / v.test.length;
        const accTr = v.trainingGesamt ? v.trainingRichtig / v.trainingGesamt : null;
        E.append(h('p', null, `Testdaten: ${richtig} von ${v.test.length} richtig (${pct(acc)})` + (accTr !== null ? ` · Trainingsdaten: ${v.trainingRichtig} von ${v.trainingGesamt} (${pct(accTr)})${v.trainingOhneSelbst ? ', jeder Satz ohne sich selbst als Nachbarn' : ''}` : '')));
        const hin = this.anpassungsHinweis(accTr, acc); if (hin) E.append(h('div', { class: 'kiw-tipp' }, hin));
        const falsch = v.test.filter(x => x.erwartet !== x.vorhergesagt);
        if (falsch.length) E.append(h('p', null, h('b', null, `Fehlertabelle (${falsch.length}):`), ' Wörter, die nicht im Wörterbuch stehen, sieht das Modell nicht.'),
          tab(['Testsatz', 'erwartet', 'vorhergesagt', 'unbekannte Wörter'], falsch.map(x => ({ attrs: { class: 'falsch' }, zellen: [x.text, v.klassen[x.erwartet] || '?', v.klassen[x.vorhergesagt], x.tokens.filter(w => v.woerterbuch.gibIndex(w) < 0).join(', ') || '–'] }))));
        E.append(h('p', null, h('b', null, 'Alle Testsätze')), tab(['', 'Testsatz', 'erwartet', 'vorhergesagt', ...v.klassen.map(k => 'Ausgabe ' + k)], v.test.map(x => ({ attrs: x.erwartet === x.vorhergesagt ? null : { class: 'falsch' }, zellen: [x.erwartet === x.vorhergesagt ? 'richtig' : 'falsch', x.text, v.klassen[x.erwartet] || '?', v.klassen[x.vorhergesagt], ...x.ausgabe.map(a => zahl(a, 3))] }))));
      } else if (art === 'Bewertung') {
        const b = v.bewertung, k = v.klassen;
        const mat = h('table', { class: 'kiw-tab kiw-matrix' }, h('tr', null, h('th', null, 'erwartet ↓ / vorhergesagt →'), k.map(x => h('th', null, x))),
          k.map((x, e) => h('tr', null, h('th', null, x), k.map((_, p) => h('td', { class: e === p ? 'diag' : (b.m[e][p] ? 'neben' : '') }, String(b.m[e][p]))))));
        const kenn = tab(['Klasse', 'Präzision', 'Spezifität', 'Sensitivität'], k.map((x, i) => [x, pct(b.praezision(i)), pct(b.spezifitaet(i)), pct(b.sensitivitaet(i))]));
        E.append(h('div', { class: 'kiw-zwei' }, h('div', null, h('p', null, 'Konfusionsmatrix (Zeile = erwartet, Spalte = vorhergesagt; Diagonale = richtig)'), mat), h('div', null, h('p', null, h('b', null, 'Genauigkeit ' + pct(b.genauigkeit())), ` (${b.gesamt()} ${v.vorhersagen && v.vorhersagen.bildKette ? 'Testbilder' : 'Testsätze'})`), kenn, v.projekt ? h('p', { class: 'wg-small' }, 'Matrix, Genauigkeit, Präzision, Spezifität: Klasse Bewertung des Projekts · Sensitivität: Werkstatt') : null)));
        if (v.vorhersagen && v.vorhersagen.probiere) E.append(this.probierFeld(v.vorhersagen));
        const vh = v.vorhersagen; if (vh && vh.trainingGesamt) { const hin = this.anpassungsHinweis(vh.trainingRichtig / vh.trainingGesamt, b.genauigkeit()); if (hin) E.append(h('div', { class: 'kiw-tipp' }, hin)); }
      }
    }
    /** Anzeigen der Bildkette (Spezifikation Bilder, Kap. 5) → true, wenn behandelt */
    bildErgebnis(E, n, v, art, tab) {
      const cnt = (s, k) => s.labels.filter(l => l === k).length;
      const galerie = (s, proKlasse, klassen) => h('div', { class: 'kiw-galerien' }, (klassen || [...new Set(s.labels)]).map(k => {
        const idx = s.labels.map((l, i) => (l === k ? i : -1)).filter(i => i >= 0);
        return h('div', { class: 'kiw-galerie' }, h('div', { class: 'kiw-gtitel' }, `${k} (${idx.length})`), idx.slice(0, proKlasse).map(i => kachel(s.bilder[i], null, 48, s.namen[i])));
      }));
      if (art === 'Bilddaten') {
        const klassen = [...new Set(v.labels)], f = v.formate || {};
        E.append(h('p', null, `${v.namen.length} Bilder in ${klassen.length} Klassen, Arbeitsgröße ${v.groesse} × ${v.groesse} Pixel` + (v.teil ? ` · Ordner: ${v.teil.filter(t => t === 'training').length} training, ${v.teil.filter(t => t === 'test').length} test` : '') + ' · ' + Object.entries(f).map(([k, x]) => `${x} ${k.toUpperCase()}`).join(', ')),
          ...((f.jpg || f.webp) ? [h('div', { class: 'kiw-tipp' }, 'JPEG-Bilder werden nicht in jedem Browser gleich dekodiert – für vergleichbare Ergebnisse PNG verwenden.')] : []),
          tab(['Klasse', 'Bilder'], klassen.map(k => [k, String(cnt(v, k))])), galerie(v, 12, klassen));
        return true;
      }
      if (art === 'GeteilteBilder') {
        E.append(h('p', null, `${v.training.bilder.length} Trainings- und ${v.test.bilder.length} Testbilder`), tab(['Klasse', 'Training', 'Test'], v.klassen.map(k => [k, String(cnt(v.training, k)), String(cnt(v.test, k))])));
        if (v.paare && v.paare.length) E.append(h('p', null, h('b', null, 'Vorher → nachher'), ` (die ersten ${v.paare.length}${v.veraenderung.modus === 'hinzufuegen' ? ' neuen Kopien' : ' veränderten Bilder'})`),
          h('div', { class: 'kiw-paare' }, v.paare.map(pa => h('div', { class: 'kiw-paar', title: pa.name }, bildCanvas(pa.vorher, 64), h('span', null, '→'), bildCanvas(pa.nachher, 64)))));
        else E.append(h('p', null, h('b', null, 'Training')), galerie(v.training, 6, v.klassen), h('p', null, h('b', null, 'Test')), galerie(v.test, 6, v.klassen));
        return true;
      }
      if (art === 'Merkmale' && v.art === 'bild') {
        const { n: N, kanaele, farbe, normierung } = v.bild;
        E.append(h('p', null, `Jedes Bild wird auf ${N} × ${N} Pixel verkleinert und ein Vektor mit ${N}·${N}·${kanaele} = ${N * N * kanaele} Zahlen` + (normierung === 'binaer' ? ' (0 oder 1).' : normierung === 'invertiert' ? ' zwischen 0 und 1 – umgekehrt: dunkel = 1, weiß = 0.' : ' zwischen 0 und 1.') + (kanaele === 3 ? ' Reihenfolge: Pixel für Pixel zeilenweise, je Pixel rot, grün, blau.' : ' Reihenfolge: Pixel für Pixel zeilenweise, je Pixel ein Grauwert.')),
          h('p', null, h('b', null, 'So sieht das Modell das Bild:')),
          h('div', { class: 'kiw-modellsicht' }, v.training.bilder.slice(0, 6).map((b, i) => h('div', { class: 'kiw-msicht' },
            h('div', { class: 'kiw-paar' }, bildCanvas(b, 72, v.training.namen[i]), h('span', null, '→'), bildCanvas(K.modellBild(b, N, farbe, normierung), 72, N + ' × ' + N)),
            h('div', { class: 'wg-small' }, v.training.labels[i] + ': ' + v.training.x[i].slice(0, kanaele * 3).map(x => zahl(x, 2)).join('; ') + '; …')))));
        return true;
      }
      if (art === 'TrainiertesModell' && v.merkmale.art === 'bild') {
        const m = v.merkmale, N = m.bild.n, kan = m.bild.kanaele;
        if (v.art === 'netz') {
          E.append(h('p', null, `${v.parameter} Gewichte und Bias gelernt (${m.woerterbuch.gibGroesse()} Eingaben → ${v.cfg.verdeckt} → ${m.klassen.length}). Fehler im letzten Durchlauf: ${zahl(v.mittel, 6)}`), this.kurve(v.kurve));
          if (v.netz) E.append(h('p', null, h('b', null, 'Worauf achten die verdeckten Neuronen?'), ' Jedes Bild zeigt die Gewichte eines Neurons an den Pixeln: blau = ' + (m.bild.normierung === 'invertiert' ? 'dunkles' : 'helles') + ' Pixel macht das Neuron aktiver, rot = weniger aktiv.' + (kan === 3 ? ' Darunter als Farbe: welche Farbe an der Stelle das Neuron anregt.' : '')),
            h('div', { class: 'kiw-gewichte' }, v.netz.w1.map((w, j) => h('figure', { class: 'kiw-kachel' }, bildCanvas(gewichtsBild(w, N, kan), 64), kan === 3 ? bildCanvas(gewichtsFarbBild(w, N), 64) : null, h('figcaption', null, 'Neuron ' + (j + 1))))));
        } else if (v.art === 'baum') E.append(h('p', null, 'Entscheidungsbaum: ' + v.beschreibung + '. ' + this.baumErklaerung(m.bild)), this.baumAnsicht(v.baum, m.woerterbuch, m.klassen, m.bild));
        else E.append(h('p', null, 'k-nächste Nachbarn ' + v.beschreibung + '. Es wird nichts „gelernt“ – beim Testen werden die ähnlichsten Trainingsbilder gesucht (Abstand der Merkmalsvektoren).'), this.nachbarAnsicht(v));
        return true;
      }
      if (art === 'Vorhersagen' && v.bildKette) {
        const richtig = v.test.filter(x => x.erwartet === x.vorhergesagt).length, acc = richtig / v.test.length;
        const accTr = v.trainingGesamt ? v.trainingRichtig / v.trainingGesamt : null;
        E.append(h('p', null, `Testbilder: ${richtig} von ${v.test.length} richtig (${pct(acc)})` + (accTr !== null ? ` · Trainingsbilder: ${v.trainingRichtig} von ${v.trainingGesamt} (${pct(accTr)})${v.trainingOhneSelbst ? ', jedes Bild ohne sich selbst als Nachbarn' : ''}` : '')));
        const hin = this.anpassungsHinweis(accTr, acc); if (hin) E.append(h('div', { class: 'kiw-tipp' }, hin.replace(/Sätze|Trainingsdaten/g, m => m === 'Sätze' ? 'Bilder' : 'Trainingsbilder')));
        if (v.probiere) E.append(this.probierFeld(v));
        const B_ = v.bild, zeile = x => { const b = v.testBilder[x.bildIndex]; const max = Math.max(...x.ausgabe); return [bildCanvas(b, 48, x.name), bildCanvas(K.modellBild(b, B_.n, B_.farbe, B_.normierung), 48, 'So sieht das Modell das Bild'), v.klassen[x.erwartet] || '?', v.klassen[x.vorhergesagt], v.klassen.map((k, i) => h('div', { class: 'kiw-balken', title: `${k}: ${zahl(x.ausgabe[i], 3)}` }, h('span', { style: { width: Math.round(100 * x.ausgabe[i] / Math.max(max, 1e-9)) + '%' } }), h('small', null, `${k} ${zahl(x.ausgabe[i], 2)}`)))]; };
        const falsch = v.test.filter(x => x.erwartet !== x.vorhergesagt);
        if (falsch.length) E.append(h('p', null, h('b', null, `Fehlertabelle (${falsch.length}):`), ' Was haben die falsch erkannten Bilder gemeinsam?'), tab(['Bild', 'Modellansicht', 'erwartet', 'vorhergesagt', 'Ausgaben'], falsch.map(x => ({ attrs: { class: 'falsch' }, zellen: zeile(x) }))));
        E.append(h('p', null, h('b', null, 'Alle Testbilder')), tab(['', 'Bild', 'Modellansicht', 'erwartet', 'vorhergesagt', 'Ausgaben'], v.test.slice(0, 300).map(x => ({ attrs: x.erwartet === x.vorhergesagt ? null : { class: 'falsch' }, zellen: [x.erwartet === x.vorhergesagt ? 'richtig' : 'falsch', ...zeile(x)] }))));
        return true;
      }
      return false;
    }
    /** „Selbst ausprobieren“: eigenes Bild zeichnen (Maus, Finger, Stift) oder hochladen – das trainierte Modell sagt die Klasse.
     *  Das Bild wird wie im Baustein „Bilder aus dem Projekt“ aufbereitet (weißer Grund, quadratisch, Arbeitsgröße). */
    probierFeld(v) {
      const P = this.probier || (this.probier = this.baueProbierFeld());
      P.v = v; P.bewerte();
      return P.el;
    }
    baueProbierFeld() {
      const G = 224, P = {};
      const cv = h('canvas', { class: 'kiw-zeichnen', width: G, height: G, 'aria-label': 'Zeichenfläche: hier ein Bild zeichnen' });
      const g = cv.getContext('2d', { willReadFrequently: true });
      const leeren = () => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, G, G); P.leer = true; };
      leeren();
      const dicke = h('select', { class: 'wg-input', title: 'Stiftdicke' }, [['10', 'dünn'], ['18', 'mittel'], ['28', 'dick']].map(([w, l]) => h('option', { value: w, selected: w === '18' }, l)));
      const farbe = h('input', { type: 'color', value: '#000000', title: 'Stiftfarbe', class: 'kiw-farbe' });
      const ausgabe = h('div', { class: 'kiw-probier-aus' });
      let zug = null;
      const punkt = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * G / r.width, (e.clientY - r.top) * G / r.height]; };
      cv.style.touchAction = 'none';
      cv.addEventListener('pointerdown', e => {
        if (e.button !== undefined && e.button !== 0) return;
        try { cv.setPointerCapture(e.pointerId); } catch (err) { }
        zug = { id: e.pointerId, p: punkt(e) };
        g.strokeStyle = g.fillStyle = farbe.value; g.lineWidth = +dicke.value; g.lineCap = g.lineJoin = 'round';
        g.beginPath(); g.arc(zug.p[0], zug.p[1], g.lineWidth / 2, 0, 2 * Math.PI); g.fill(); P.leer = false; e.preventDefault();
      });
      cv.addEventListener('pointermove', e => {
        if (!zug || e.pointerId !== zug.id) return;
        const q = punkt(e); g.beginPath(); g.moveTo(zug.p[0], zug.p[1]); g.lineTo(q[0], q[1]); g.stroke(); zug.p = q;
      });
      const ende = e => { if (!zug || e.pointerId !== zug.id) return; zug = null; P.bewerte(); };
      cv.addEventListener('pointerup', ende); cv.addEventListener('pointercancel', ende);
      const hochladen = async () => {
        const f = await ui.pickFile('image/*'); if (!f || !f[0]) return;
        try {
          const roh = await this.dekodiere(await ui.readAsDataURL(f[0]));
          const tmp = document.createElement('canvas'); tmp.width = roh.w; tmp.height = roh.h;
          tmp.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(roh.rgba), roh.w, roh.h), 0, 0);
          leeren(); const s = Math.min(G / roh.w, G / roh.h), w = roh.w * s, hh = roh.h * s;
          g.imageSmoothingQuality = 'high'; g.drawImage(tmp, (G - w) / 2, (G - hh) / 2, w, hh); P.leer = false; P.bewerte();
        } catch (e) { ui.toast('Bild lässt sich nicht lesen: ' + (e && e.message || e)); }
      };
      /** Bild in Arbeitsgröße, wie es in die Pipeline geht */
      P.bild = () => K.bildVorbereiten(g.getImageData(0, 0, G, G).data, G, G, P.v.arbeitsgroesse || 32);
      P.bewerte = () => {
        ausgabe.innerHTML = '';
        if (P.leer) { ausgabe.append(h('p', { class: 'wg-small' }, 'Noch leer – links etwas zeichnen oder ein Bild hochladen.')); return; }
        const v = P.v, b = P.bild(), r = v.probiere(b), max = Math.max(...r.ausgabe, 1e-9);
        const reihenfolge = v.klassen.map((k, i) => i).sort((a, c) => r.ausgabe[c] - r.ausgabe[a]);
        ausgabe.append(
          h('div', { class: 'kiw-probier-sicht' },
            h('figure', { class: 'kiw-kachel' }, bildCanvas(b, 96, b.w + ' × ' + b.h), h('figcaption', { title: 'Arbeitsgröße wie die Projektbilder' }, `${b.w} × ${b.h}`)),
            h('figure', { class: 'kiw-kachel' }, bildCanvas(K.modellBild(b, v.bild.n, v.bild.farbe, v.bild.normierung), 96, 'So sieht das Modell das Bild'), h('figcaption', null, `Modell: ${v.bild.n} × ${v.bild.n}`))),
          h('div', { class: 'kiw-probier-ergebnis' }, 'Das Modell sagt: ', h('b', { class: 'kiw-probier-klasse' }, v.klassen[r.klasse])),
          h('div', { class: 'kiw-probier-balken' }, reihenfolge.map(i => h('div', { class: 'kiw-balken', title: `${v.klassen[i]}: ${zahl(r.ausgabe[i], 3)}` }, h('span', { style: { width: Math.round(100 * r.ausgabe[i] / max) + '%' } }), h('small', null, `${v.klassen[i]} ${zahl(r.ausgabe[i], 2)}`)))));
        P.letzte = r;
      };
      const speichern = async () => {
        if (P.leer) return;
        const v = P.v, vorschlag = v.klassen[P.letzte ? P.letzte.klasse : 0];
        const label = await ui.prompt('Ins Projekt speichern', 'Welche Klasse zeigt das Bild wirklich? (wird Teil des Dateinamens)', vorschlag, x => (/^[A-Za-z0-9äöüÄÖÜß-]+$/.test(x.trim()) ? null : 'Nur Buchstaben, Ziffern und Bindestrich'));
        if (!label) return;
        const b = P.bild(), c = document.createElement('canvas'); c.width = b.w; c.height = b.h;
        const d = new ImageData(b.w, b.h); for (let i = 0; i < b.w * b.h; i++) { d.data[i * 4] = b.rgb[i * 3]; d.data[i * 4 + 1] = b.rgb[i * 3 + 1]; d.data[i * 4 + 2] = b.rgb[i * 3 + 2]; d.data[i * 4 + 3] = 255; }
        c.getContext('2d').putImageData(d, 0, 0);
        const imgs = this.app.project.images = this.app.project.images || {};
        let nr = 1; const kl = label.trim(); while (imgs[`${kl}_eigen_${String(nr).padStart(3, '0')}.png`]) nr++;
        const name = `${kl}_eigen_${String(nr).padStart(3, '0')}.png`;
        imgs[name] = c.toDataURL('image/png'); if (this.app.onImagesChanged) this.app.onImagesChanged();
        await this.app.saveProject(); this.veraltet = true;
        ui.toast(`Gespeichert als ${name} – beim nächsten ▶ Ausführen ist es Teil der Daten.`);
      };
      P.el = h('div', { class: 'kiw-probier' },
        h('p', null, h('b', null, 'Selbst ausprobieren:'), ' Ein Bild zeichnen (Maus, Finger oder Stift) oder hochladen – das trainierte Modell sagt, was es erkennt. Tipp: groß und mittig zeichnen.'),
        h('div', { class: 'kiw-probier-reihe' },
          h('div', { class: 'kiw-probier-links' }, cv,
            h('div', { class: 'kiw-probier-knoepfe' }, dicke, farbe,
              h('button', { class: 'wg-btn', onClick: () => { leeren(); P.bewerte(); } }, '🗑 Löschen'),
              h('button', { class: 'wg-btn', onClick: hochladen }, '⤒ Bild hochladen…'),
              h('button', { class: 'wg-btn', title: 'Bild mit der richtigen Klasse als PNG ins Projekt legen (mehr Trainingsdaten)', onClick: speichern }, '＋ Ins Projekt speichern…'))),
          ausgabe));
      return P;
    }
    baumAnsicht(b, wb, klassen, bild) {
      const vert = z => klassen.map((k, i) => z[i] ? `${k} ${z[i]}` : null).filter(Boolean).join(', ');
      const knoten = (x, tiefe) => x.blatt
        ? h('li', { class: 'kiw-blatt' }, h('b', null, '→ ' + klassen[x.klasse]), ` (${vert(x.verteilung)})`)
        : h('li', null, bild ? this.pixelFrage(x, wb, bild) : `Kommt „${wb.woerter[x.merkmal]}“ vor? `, h('span', { class: 'wg-small' }, `(${x.n} ${bild ? 'Bilder' : 'Sätze'}, Gewinn ${zahl(x.gewinn, 3)})`),
          tiefe > 7 ? h('ul', null, h('li', null, '…')) : h('ul', null, h('li', null, h('i', null, 'ja: '), h('ul', null, knoten(x.ja, tiefe + 1))), h('li', null, h('i', null, 'nein: '), h('ul', null, knoten(x.nein, tiefe + 1)))));
      return h('ul', { class: 'kiw-baum' }, knoten(b, 0));
    }
    /** Was eine Pixelfrage bedeutet – hängt von den Werten der Pixel-Merkmale ab (invertiert: großer Wert = dunkel) */
    baumErklaerung(bild) {
      const kanal = bild.kanaele === 1 ? '' : ' in diesem Farbkanal';
      if (bild.normierung === 'invertiert') return `Jede Frage lautet „Ist der Wert von Pixel (x, y)${kanal} größer als …?“ – die Werte sind umgedreht (${bild.kanaele === 1 ? '1 = schwarz, 0 = weiß' : '1 = kein Anteil, 0 = voller Anteil'}), ein großer Wert heißt also: ${bild.kanaele === 1 ? 'dunkler' : 'weniger von dieser Farbe'}.`;
      if (bild.normierung === 'binaer') return `Jede Frage lautet „Ist Pixel (x, y)${kanal} hell (1)?“ – die Werte sind schwarz/weiß (Schwelle 128): 1 = hell, 0 = dunkel.`;
      return `Jede Frage lautet „Ist der Wert von Pixel (x, y)${kanal} größer als …?“ (${bild.kanaele === 1 ? '0 = schwarz, 1 = weiß' : '0 = kein Anteil, 1 = voller Anteil'}) – ein großer Wert heißt also: ${bild.kanaele === 1 ? 'heller' : 'mehr von dieser Farbe'}.`;
    }
    /** Baumfrage im Bildpfad: Text + Mini-Bild mit markiertem Pixel */
    pixelFrage(x, wb, bild) {
      const N = bild.n, p = Math.floor(x.merkmal / bild.kanaele), mini = K.neuesBild(N, N, 235);
      for (let i = 0; i < N * N; i++) if (((i % N) + Math.floor(i / N)) % 2) mini.rgb.fill(222, i * 3, i * 3 + 3);
      const farbe = bild.kanaele === 1 ? [0, 0, 0] : [[220, 30, 30], [20, 160, 40], [30, 80, 220]][x.merkmal % 3];
      mini.rgb.set(farbe, p * 3);
      const name = wb.woerter[x.merkmal], pixel = bild.kanaele === 1 ? name.replace(/ hell$/, '') : name;
      const bedeutung = bild.normierung === 'invertiert' ? (bild.kanaele === 1 ? 'dunkler' : 'weniger Farbanteil') : bild.kanaele === 1 ? 'heller' : 'mehr Farbanteil';
      return h('span', { class: 'kiw-pfrage' }, bildCanvas(mini, Math.max(24, N * 2), name), x.schwelle === undefined ? ` Ist Pixel ${pixel} hell (1)? ` : ` Ist Pixel ${pixel} größer als ${zahl(x.schwelle, 3)} (${bedeutung})? `);
    }
    nachbarAnsicht(v) {
      const m = v.merkmale; if (!m.test.x.length) return null;
      const nb = v.nachbarn(m.test.x[0]);
      if (m.art === 'bild') return h('div', null, h('p', null, `Beispiel: die ${nb.length} nächsten Nachbarn des ersten Testbilds (${m.test.labels[0]})`),
        h('div', { class: 'kiw-galerie' }, kachel(m.test.bilder[0], 'Testbild', 64, m.test.namen[0]), h('span', { class: 'kiw-pfeil' }, '≈'), nb.map(([d, i]) => kachel(m.training.bilder[i], `${m.training.labels[i]} · ${zahl(d, 2)}`, 64, m.training.namen[i]))));
      return h('div', null, h('p', null, `Beispiel: die ${nb.length} nächsten Nachbarn von „${m.test.texte[0]}“`),
        h('table', { class: 'kiw-tab' }, h('tr', null, h('th', null, 'Abstand'), h('th', null, 'Trainingssatz'), h('th', null, 'Label')), nb.map(([d, i]) => h('tr', null, h('td', null, zahl(d, 3)), h('td', null, m.training.texte[i]), h('td', null, m.training.labels[i])))));
    }
    anpassungsHinweis(tr, te) {
      if (tr === null || tr === undefined) return null;
      if (tr < 0.6 && te < 0.6) return `Training (${pct(tr)}) und Test (${pct(te)}) sind beide schwach: Das deutet auf Unteranpassung hin – das Modell hat die Trainingsdaten noch nicht gelernt (mehr Durchläufe, mehr Neuronen, andere Lernrate?).`;
      if (tr - te >= 0.15) return `Training ${pct(tr)}, Test ${pct(te)}: Der große Abstand deutet auf Überanpassung hin – das Modell hat auch Zufälligkeiten der Trainingsdaten gelernt.`;
      return null;
    }
    kurve(k) {
      const W = 520, H = 160, P = 34; const max = Math.max(...k, 1e-9);
      const s = svg('svg', { class: 'kiw-kurve', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Fehler je Durchlauf, von ${zahl(k[0])} auf ${zahl(k[k.length - 1])}` });
      s.appendChild(svg('line', { x1: P, y1: H - 22, x2: W - 8, y2: H - 22, class: 'achse' })); s.appendChild(svg('line', { x1: P, y1: 8, x2: P, y2: H - 22, class: 'achse' }));
      const pts = k.map((y, i) => `${P + (k.length === 1 ? 0 : i / (k.length - 1)) * (W - P - 10)},${H - 22 - (y / max) * (H - 34)}`).join(' ');
      s.appendChild(svg('polyline', { points: pts, class: 'linie' }));
      const t = (x, y, txt, a) => { const e = svg('text', { x, y, 'text-anchor': a || 'start' }); e.textContent = txt; s.appendChild(e); };
      t(P - 4, 14, zahl(max, 3), 'end'); t(P - 4, H - 22, '0', 'end'); t(P, H - 6, 'Durchlauf 1'); t(W - 8, H - 6, String(k.length), 'end'); t(W - 8, 14, 'Fehler je Durchlauf', 'end');
      return s;
    }

    // ------------------------------------------------------------ Menü
    mehrMenu(anchor) {
      const export_ = this.pl.codeExport !== false;
      ui.showMenu([
        { label: 'Alle Bausteine entfernen', action: async () => { if (await ui.confirm('Leeren', 'Alle Bausteine und Verbindungen entfernen?', 'Entfernen')) this.ersetze({ nodes: [], edges: [] }); } },
        { label: 'Neu aus Datei laden (ki-werkstatt.json)', action: () => { this.laden(); this.zeichnePalette(); this.zeichne(); } },
        { label: 'Neue Bildkette (Bilder erkennen)', action: async () => { if (this.pl.nodes.length && !(await ui.confirm('Neue Bildkette', 'Die aktuelle Pipeline wird durch eine Bildkette ersetzt: Bilder aus dem Projekt → Aufteilen → Pixel-Merkmale → Trainieren (Netz) → Testen → Bewerten.', 'Ersetzen'))) return; this.paletteArt = null; this.ersetze(B.standardBildPipeline()); } },
        '-',
        { label: 'Trainiertes Netz einfrieren (TrainiertesModell.java)…', disabled: !export_, action: () => this.alsModell() },
        { label: this.javaDatei() ? '☕ Verknüpft mit ' + this.javaDatei() : '☕ Mit Java verknüpfen (Pipeline.java + KIPipeline.java)…', disabled: !export_ || !!this.javaDatei(), action: () => this.javaVerknuepfen() },
        ...(this.javaKonflikt ? [{ label: this.javaKonflikt.datei + ' aus der Werkstatt neu schreiben (Fehler dort überschreiben)', action: async () => {
          if (!(await ui.confirm('Neu schreiben', `Der Bereich <KI-Werkstatt> in ${this.javaKonflikt.datei} wird durch die aktuelle Pipeline ersetzt.`, 'Neu schreiben'))) return;
          const d = this.javaKonflikt.datei, src = this.app.project.files[d], f = V.finde(src);
          if (!f || f.fehler) { ui.alert('Neu schreiben', 'Die Zeilen // <KI-Werkstatt> und // </KI-Werkstatt> müssen in ' + d + ' stehen.'); return; }
          this.javaKonflikt = null; this.javaZuletzt = null; this.javaSchreiben(); } }] : []),
        { label: 'Aus Pipeline.java übernehmen…', disabled: !export_ || !(this.app.classes && Object.keys(this.app.classes).length), action: () => this.ausJava() },
        '-',
        { label: 'Für Orange exportieren (.ows + Daten, ZIP)…', action: () => this.orangeExport() },
        { label: 'Orange-Workflow laden (.ows)…', action: () => this.orangeImport() },
        { label: 'Orange-Skript „MensaBot-Netz“ herunterladen', action: async () => { const t = await this.orangeSkript(); ui.download(new Blob([t], { type: 'text/x-python;charset=utf-8' }), 'mensabot_orange.py'); } },
      ], 0, 0, anchor);
    }
    async sicherAusgefuehrt() { if (this.veraltet || !this.erg.size) await this.ausfuehren(); return ![...this.erg.values()].some(r => r.fehler && !r.folge); }
    async alsJava() {
      if (this.pl.codeExport === false) { ui.alert('Java-Export', 'Der Java-Export ist für dieses Projekt ausgeschaltet.'); return; }
      const app = this.app;
      if (app.dirty && app.dirty.size) await app.compile(true);
      const { probleme, kette } = B.exportPruefen(this.pl, app.meta);
      let daten = null;
      if (!probleme.length && kette.daten.typ === 'daten-csv') {
        try { const r = await B.fuehreAus({ nodes: [kette.daten], edges: [] }, {}); const x = r.erg.get(kette.daten.id); if (x.fehler) throw new Error(x.fehler); daten = x.wert; }
        catch (e) { probleme.push('CSV: ' + e.message); }
      }
      const labels = (daten ? daten.labels : []).concat(kette.annotieren ? kette.annotieren.p.zeilen.map(z => z.label) : []);
      if (labels.some(l => l && !K.KLASSEN.includes(l))) probleme.push('Die Klasse Klassifikator kennt nur die Labels positiv, neutral, negativ');
      if (probleme.length) { ui.alert('Java-Export nicht möglich', h('div', null, h('p', null, 'Die Pipeline lässt sich (noch) nicht als Java-Klasse ausgeben:'), h('ul', null, probleme.map(p => h('li', null, p))), h('p', { class: 'wg-small' }, 'Pipeline.java nutzt die Klassen des Projekts (MensaBot: Klassifikator, Woerterbuch, Netz, Bewertung) – sie schreibt keine Lösungen für Lücken.'))); return; }
      const name = await this.klassenName('Pipeline'); if (!name) return;
      await this.schreibeKlasse(name, B.erzeugeJava(this.pl, app.meta, name, daten));
      ui.toast(`${name}.java erzeugt – Rechtsklick auf die Klasse → main() startet die Pipeline`, 'ok');
    }
    async klassenName(std) {
      const app = this.app; if (!app.project.files[std + '.java']) return std;
      const n = await ui.prompt(std + '.java existiert', 'Unter welchem Namen soll die Klasse gespeichert werden? (gleicher Name = überschreiben)', std, v => { v = v.trim(); if (v === std) return null; return app.validClassName(v); });
      return n ? n.trim() : null;
    }
    async schreibeKlasse(name, src) {
      const app = this.app;
      if (app.project.files[name + '.java'] !== undefined) { app.project.files[name + '.java'] = src; app.dirty.add(name + '.java'); if (app.editor && app.editor.reloadFile) try { app.editor.reloadFile(name + '.java'); } catch (e) { } await app.saveProject(); app.renderDiagram(); await app.compile(true); }
      else await app.addClassFile(name, src);
      WG.kiw.schliessen(app);
    }
    async alsModell() {
      if (!(await this.sicherAusgefuehrt())) { ui.alert('Modell einfrieren', 'Die Pipeline hat Fehler – bitte erst beheben.'); return; }
      const tr = this.pl.nodes.find(n => n.typ === 'trainieren' && this.erg.get(n.id) && this.erg.get(n.id).wert && this.erg.get(n.id).wert.art === 'netz');
      const wert = tr && this.erg.get(tr.id).wert;
      let ergebnis;
      try { const te = wert && wert.merkmale.test.texte; ergebnis = B.erzeugeModellJava(this.pl, this.app.meta, wert, 'TrainiertesModell', te ? te.slice(0, 5) : []); }
      catch (e) { ui.alert('Modell einfrieren nicht möglich', h('div', null, h('ul', null, e.message.split('\n').map(p => h('li', null, p))), h('p', { class: 'wg-small' }, 'TrainiertesModell.java rechnet mit Woerterbuch, Netz.neuron und Klassifikator.gibKlasse des Projekts.'))); return; }
      const ok = await ui.confirm('Trainiertes Netz einfrieren', h('div', null, h('p', null, `TrainiertesModell.java enthält das Wörterbuch und ${ergebnis.zahlen} Gewichte (${Math.round(ergebnis.src.length / 1024)} KB Quelltext).`), ergebnis.kompakt ? h('p', { class: 'wg-small' }, 'Wegen der Größe stehen die Gewichte als Text im Code und werden beim ersten Aufruf gelesen (Java erlaubt höchstens 64 KB je Methode).') : null, h('p', { class: 'wg-small' }, 'Für den Direktlink (#zip=…) ist das Projekt damit eventuell zu groß – ZIP-Export geht immer.')), 'Erzeugen');
      if (!ok) return;
      const name = await this.klassenName('TrainiertesModell'); if (!name) return;
      await this.schreibeKlasse(name, ergebnis.src.replace(/\bTrainiertesModell\b/g, name));
      ui.toast(`${name}.java erzeugt – klassifiziere(String) nutzt das eingefrorene Netz`, 'ok');
    }
    async ausJava() {
      const app = this.app;
      const kand = Object.entries(app.project.files).filter(([, s]) => s.includes(B.MARKE)).map(([f]) => f.replace(/\.java$/, ''));
      if (!kand.length) { ui.alert('Aus Java übernehmen', 'Keine Klasse im Projekt enthält eine Pipeline der KI-Werkstatt (erzeugt mit „⤓ Als Java“).'); return; }
      const nimm = async name => {
        const r = B.ausJavaLesen(app.project.files[name + '.java']);
        if (!r) { ui.alert('Aus Java übernehmen', `In ${name}.java ist die Pipeline nicht lesbar.`); return; }
        if (r.unveraendert) { if (await ui.confirm('Pipeline übernehmen', `Die Pipeline aus ${name}.java ersetzt die aktuelle Pipeline.`, 'Übernehmen')) { this.ersetze(r.pl); ui.toast('Pipeline aus ' + name + '.java übernommen', 'ok'); } return; }
        const trotzdem = await ui.confirm('Code und Pipeline haben sich getrennt', h('div', null, h('p', null, `${name}.java wurde nach dem Erzeugen von Hand geändert. Diese Änderungen kann die Werkstatt nicht in Bausteine zurückübersetzen.`), h('p', null, 'Übernehmen lässt sich nur die Pipeline, aus der der Code ursprünglich erzeugt wurde.')), 'Ursprüngliche Pipeline laden');
        if (trotzdem) { this.ersetze(r.pl); ui.toast('Ursprüngliche Pipeline geladen – die Handänderungen im Code sind darin nicht enthalten', 'ok'); }
      };
      if (kand.length === 1) return nimm(kand[0]);
      ui.showMenu(kand.map(k => ({ label: k + '.java', action: () => nimm(k) })), 0, 0, this.statusEl);
    }
    async orangeSkript() { const r = await fetch(WG.kiw.basis + 'orange/mensabot_orange.py' + WG.kiw.version); if (!r.ok) throw new Error('mensabot_orange.py nicht gefunden'); return r.text(); }
    async orangeExport() {
      if (!(await this.sicherAusgefuehrt())) { ui.alert('Orange-Export', 'Die Pipeline hat Fehler – bitte erst beheben.'); return; }
      let res; const basis = await this.orangeSkript();
      const titel = (this.app.project.name || 'KI-Werkstatt').replace(/[^\wäöüÄÖÜß-]+/g, '_');
      try { res = O.exportOws(this.pl, this.erg, basis, this.app.project.name || 'KI-Werkstatt'); } catch (e) { ui.alert('Orange-Export nicht möglich', e.message); return; }
      const auf = this.pl.nodes.find(n => n.typ === 'aufteilen'), d = this.erg.get(auf.id).wert;
      const zip = new JSZip();
      zip.file(titel + '.ows', res.ows);
      zip.file('mensa_training.csv', O.csvFuerOrange(d.training)); zip.file('mensa_test.csv', O.csvFuerOrange(d.test));
      zip.file('mensabot_orange.py', basis);
      zip.file('LIESMICH.txt', ['Export aus der KI-Werkstatt (W9K Classes) für Orange 3 mit dem Add-on „Text“ (Optionen → Add-ons → Text).', '',
        `1. ${titel}.ows in Orange öffnen.`, '2. Python Script „MensaBot: Daten und Netz“ öffnen und auf „Run“ klicken.', '   Die Daten (Aufteilung wie in der Werkstatt) stecken im Skript – es werden keine Dateien gebraucht.',
        '3. „Test and Score“ und „Confusion Matrix“ zeigen den MensaBot-Lerner (rechnet wie Java und Werkstatt) neben dem Orange-Lerner.', '',
        'mensa_training.csv / mensa_test.csv: dieselben Daten für eigene Workflows (Spalte c#Label = Zielklasse für Orange).',
        'mensabot_orange.py: das Skript ohne Daten – in einem Python Script einfügen; es gibt den Lerner aus.', '', ...res.hinweise.map(x => '* ' + x)].join('\r\n'));
      ui.download(await zip.generateAsync({ type: 'blob' }), titel + '-orange.zip');
      ui.toast('Orange-Workflow exportiert', 'ok');
    }
    async orangeImport() {
      const f = await ui.pickFile('.ows,application/xml'); if (!f || !f[0]) return;
      let r; try { r = O.importOws(await f[0].text()); } catch (e) { ui.alert('Orange-Workflow laden', e.message); return; }
      const ok = await ui.confirm('Orange-Workflow übernehmen', h('div', null, h('p', null, `${r.pl.nodes.length} Bausteine, ${r.pl.edges.length} Verbindungen. Die aktuelle Pipeline wird ersetzt.`), r.hinweise.length ? h('ul', null, r.hinweise.map(x => h('li', null, x))) : null), 'Übernehmen');
      if (ok) { this.ersetze(r.pl); ui.toast('Orange-Workflow übernommen', 'ok'); }
    }
  }

  WG.kiw.Werkstatt = Werkstatt;
})();
