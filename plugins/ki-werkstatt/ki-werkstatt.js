/* W9K Classes – Erweiterung „KI-Werkstatt“: Pipeline des maschinellen Lernens aus Bausteinen (wie Orange), im Browser.
 * Standard: aus. Einschalten unter Bearbeiten → Erweiterungen…, per URL-Parameter ?plugin=ki-werkstatt (nur diese Sitzung;
 * mit &kiw=auf öffnet sich die Werkstatt beim ersten Projekt mit ki-werkstatt.json sofort)
 * oder über das Angebot, das erscheint, wenn ein Projekt eine ki-werkstatt.json enthält.
 * Diese Datei ist nur die Anmeldung (wenige KB); Rechenkern, Orange-Austausch und Oberfläche werden erst beim Öffnen nachgeladen.
 * Spezifikation: Informatik/Q2/KI-MensaBot/Spezifikation-KI-Werkstatt-WebBlueJ.md
 */
(function () {
  'use strict';
  if (!window.WG || !WG.plugins) return;
  const ID = 'ki-werkstatt';
  const BASIS = 'plugins/ki-werkstatt/';
  const DATEIEN = ['kern.js', 'bausteine.js', 'verknuepfung.js', 'orange.js', 'oberflaeche.js'];
  // deploy.sh hängt ?v=<Version> an die Skript-Adressen in bluej.html – nachgeladene Dateien bekommen dieselbe Version (Cache)
  const VERSION = (() => { try { const m = /[?&]v=([^&]+)/.exec(document.currentScript && document.currentScript.src || ''); return m ? '?v=' + m[1] : ''; } catch (e) { return ''; } })();
  const perUrl = (() => { try { return new URLSearchParams(location.search).getAll('plugin').some(v => v.split(',').includes(ID)); } catch (e) { return false; } })();
  // ?plugin=ki-werkstatt&kiw=auf – Werkstatt nach dem Laden eines Projekts mit ki-werkstatt.json einmal sofort öffnen (Direktlinks aus Arbeitsblättern)
  let autoAuf = perUrl && (() => { try { return new URLSearchParams(location.search).get('kiw') === 'auf'; } catch (e) { return false; } })();

  WG.kiw = WG.kiw || {};
  WG.kiw.basis = BASIS; WG.kiw.version = VERSION;
  let laden = null;
  /** Skripte und CSS einmalig nachladen (alles lokal vom selben Server) */
  WG.kiw.laden = function () {
    if (laden) return laden;
    laden = (async () => {
      if (!document.querySelector('link[data-kiw]')) document.head.appendChild(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: BASIS + 'ki-werkstatt.css' + VERSION })).setAttribute('data-kiw', '');
      for (const f of DATEIEN) {
        await new Promise((res, rej) => { const s = document.createElement('script'); s.src = BASIS + f + VERSION; s.onload = res; s.onerror = () => rej(new Error('KI-Werkstatt: ' + f + ' nicht geladen')); document.head.appendChild(s); });
      }
    })();
    laden.catch(() => { laden = null; });
    return laden;
  };
  WG.kiw.offen = app => !!(app.kiw && app.kiw.host && app.kiw.host.isConnected);
  WG.kiw.oeffnen = async function (app) {
    try { await WG.kiw.laden(); } catch (e) { WG.ui.alert('KI-Werkstatt', e.message); return; }
    if (WG.kiw.offen(app)) return;
    if (app.editor && app.closeEditor && document.body.classList.contains('editor-open') && !document.body.classList.contains('split')) app.closeEditor();
    if (!app.kiw || app.kiw.app !== app || app.kiw.projektId !== (app.project && app.project.id)) { app.kiw = new WG.kiw.Werkstatt(app); app.kiw.projektId = app.project && app.project.id; }
    const ziel = document.querySelector('.bj-main') || document.querySelector('.wg-mainpane');
    ziel.classList.add('kiw-parent');
    app.kiw.zeigen(ziel);
    if (WG.kiw.knopf) WG.kiw.knopf.classList.add('aktiv');
  };
  WG.kiw.schliessen = function (app) {
    if (app.kiw) app.kiw.verbergen();
    if (WG.kiw.knopf) WG.kiw.knopf.classList.remove('aktiv');
  };
  const knopf = app => {
    WG.kiw.knopf = WG.ui.h('button', { class: 'wg-menubtn kiw-menubtn', title: 'KI-Werkstatt (BETA): Pipeline des maschinellen Lernens aus Bausteinen', onClick: () => (WG.kiw.offen(app) ? WG.kiw.schliessen(app) : WG.kiw.oeffnen(app)) }, '🧠 KI-Werkstatt', WG.ui.h('span', { class: 'kiw-beta', style: { marginLeft: '5px', padding: '0 4px', borderRadius: '3px', background: '#f0a020', color: '#222', fontSize: '9px', fontWeight: '700', verticalAlign: 'middle' } }, 'BETA'));
    return WG.kiw.knopf;
  };

  /** Beispielprojekte (Projekt ▾ → Beispiele, nur bei aktiver Erweiterung); Daten in beispiele/<id>.json, erst beim Öffnen geladen.
   *  Erzeugen: tools/ki-werkstatt/beispiele_erzeugen.js */
  const BEISPIELE = [
    { id: 'mensa-pipeline', name: 'Mensa-Rückmeldungen: Pipeline', oeffnen: true },
    { id: 'java-verknuepft', name: 'Pipeline und Java verknüpft' },
    { id: 'ziffern-bilder', name: 'Ziffern: Handschrift erkennen', oeffnen: true },
  ];
  let oeffnenNach = null;   // Werkstatt nach dem Laden dieses Beispiels gleich öffnen

  const plugin = {
    id: ID,
    name: 'KI-Werkstatt (BETA)',
    version: '0.4.0-beta',
    description: 'BETA – noch in Erprobung. Maschinelles Lernen aus Bausteinen (Daten → Aufbereiten → Modell → Training → Test → Bewertung) für Texte und Bilder, rechnet wie das MensaBot-Projekt, nutzt auf Wunsch eigene Methoden, erzeugt Pipeline.java und tauscht Workflows mit Orange. Nur W9K Classes.',
    get defaultEnabled() { return perUrl; },
    init(app) { this.app = app; },
    topMenuItems(app) { return app.appKind === 'bluej' ? [knopf(app)] : []; },
    examples(app) {
      if (app.appKind !== 'bluej') return [];
      return BEISPIELE.map(b => ({ name: b.name, gruppe: 'KI-Werkstatt', laden: async () => {
        const r = await fetch(BASIS + 'beispiele/' + b.id + '.json' + VERSION);
        if (!r.ok) throw new Error('Beispiel „' + b.name + '“ nicht gefunden');
        const bsp = await r.json(); oeffnenNach = b.oeffnen ? bsp.id : null; return bsp; } }));
    },
    afterProjectLoad(app, proj) {
      // Projektwechsel: offene Werkstatt mit der Pipeline des neuen Projekts neu aufbauen
      const war = WG.kiw.offen(app);
      if (app.kiw) { WG.kiw.schliessen(app); app.kiw = null; }
      const auto = autoAuf && proj && proj.texts && proj.texts['ki-werkstatt.json'] !== undefined;
      if (auto) autoAuf = false;
      const beispiel = !!(oeffnenNach && proj && proj.bundledId === oeffnenNach); oeffnenNach = null;
      if (war || auto || beispiel) WG.kiw.oeffnen(app);
    },
    /** Ausgeschaltet, aber das Projekt enthält eine Pipeline: anbieten, die Werkstatt einzuschalten */
    offerWhenInactive(app, proj) {
      if (app.appKind !== 'bluej' || !proj || !proj.texts || proj.texts['ki-werkstatt.json'] === undefined) return;
      try { if (sessionStorage.getItem('wg.kiw.abgelehnt.' + proj.id)) return; } catch (e) { }
      const alt = document.querySelector('.kiw-angebot'); if (alt) alt.remove();
      const h = WG.ui.h;
      const weg = () => bar.remove();
      const bar = h('div', { class: 'kiw-angebot', role: 'status' },
        h('span', null, '🧠 Dieses Projekt enthält eine Pipeline der KI-Werkstatt (BETA).'),
        h('button', { class: 'wg-btn primary', onClick: () => { weg(); WG.kiw.sitzungAktivieren(app); WG.kiw.oeffnen(app); } }, 'Für diese Sitzung einschalten'),
        h('button', { class: 'wg-btn', onClick: () => { weg(); WG.plugins.setEnabled(ID, true); WG.kiw.sitzungAktivieren(app); WG.kiw.oeffnen(app); } }, 'Immer einschalten'),
        h('button', { class: 'wg-btn', title: 'Für dieses Projekt in dieser Sitzung nicht mehr fragen', onClick: () => { weg(); try { sessionStorage.setItem('wg.kiw.abgelehnt.' + proj.id, '1'); } catch (e) { } } }, 'Nein danke'));
      document.body.appendChild(bar);
      // Stil inline, weil das CSS der Werkstatt erst beim Öffnen geladen wird
      Object.assign(bar.style, { position: 'fixed', left: '50%', top: '52px', transform: 'translateX(-50%)', zIndex: 2500, display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', padding: '8px 12px', background: '#fff7e0', border: '1px solid #e9cf86', borderRadius: '8px', boxShadow: '0 4px 14px rgba(0,0,0,.18)', font: '14px system-ui, sans-serif', color: '#1f2933', maxWidth: '92vw' });
    },
  };
  /** Ausgeschaltete Werkstatt ohne Neuladen für diese Sitzung einschalten */
  WG.kiw.sitzungAktivieren = function (app) {
    if (!app.plugins.includes(plugin)) { app.plugins.push(plugin); plugin.init(app); if (app.pluginTopHost && !WG.kiw.knopf) app.pluginTopHost.appendChild(knopf(app)); }
  };
  WG.plugins.register(plugin);
})();
