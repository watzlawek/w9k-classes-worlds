/* W9K Worlds/W9K Classes – Erweiterungsschnittstelle (Plugins).
 * Plugins liegen unter plugins/<id>/ und registrieren sich mit WG.plugins.register({...}).
 * Der Kern kennt keine konkreten Plugins; er ruft nur die folgenden (optionalen) Hooks auf:
 *
 *   init(app)                         async – nach dem Aufbau der Oberfläche, vor dem Laden des Startprojekts
 *   startupProject(app, project)      async – darf das Startprojekt ersetzen (Rückgabe: Projekt) oder null liefern (= Standard)
 *   topMenuItems(app)                 Elemente (Buttons) für die Menüleiste
 *   editMenuItems(app) / projectMenuItems(app)   Menüeinträge
 *   helpMenuItems(app)                Einträge für Hilfe ▾ (z. B. Klassenübersicht der Erweiterung), nach den Einträgen der App
 *   beforeProjectSwitch(app, next)    async – false bricht den Projektwechsel ab
 *   afterProjectLoad(app, project)    nach dem Laden (und Kompilieren) eines Projekts
 *   onProjectSaved(app, project)      nach jedem Speichern (z. B. Änderungsanzeige)
 *   beforeUnloadWarning(app)          Text oder null – aktiviert die Browser-Warnung beim Schließen des Tabs
 *   examples(app)                     zusätzliche Beispielprojekte für Projekt ▾ → Beispiele: [{ name, gruppe?, laden: async () => {id, name, files, texts, project, readme} }]
 *   projectFilter(entry)              false = Projekt nicht in „Gespeicherte Projekte“ anzeigen
 *   beforeNewProject(app)             async – true = „Neues Projekt“ wurde vom Plugin übernommen (oder abgebrochen)
 *   offerWhenInactive(app, project)   nur bei AUSGESCHALTETEN Erweiterungen, nach jedem Projektladen: darf anbieten, sich einzuschalten
 *                                     (z. B. weil das Projekt eine Datei der Erweiterung enthält). Siehe WG.plugins.offers.
 */
(function () {
  'use strict';
  window.WG = window.WG || {};
  const KEY = 'wg.plugins.disabled';
  const readDisabled = () => { try { return new Set(JSON.parse(localStorage.getItem(KEY) || '[]')); } catch (e) { return new Set(); } };

  WG.plugins = {
    all: [],
    register(p) {
      if (!p || !p.id) throw new Error('Plugin ohne id');
      if (this.all.some(x => x.id === p.id)) return;
      // Objekt selbst übernehmen (nicht kopieren – Getter wie „get g()“ müssen erhalten bleiben)
      for (const [k, v] of Object.entries({ name: p.id, version: '', description: '', defaultEnabled: true })) if (!(k in p)) p[k] = v;
      this.all.push(p);
    },
    isEnabled(id) { const p = this.all.find(x => x.id === id); if (!p) return false; const d = readDisabled(); return d.has(id) ? false : p.defaultEnabled !== false || d.has('+' + id); },
    setEnabled(id, on) {
      const d = readDisabled(); d.delete(id); d.delete('+' + id);
      const p = this.all.find(x => x.id === id);
      if (!on) d.add(id); else if (p && p.defaultEnabled === false) d.add('+' + id);
      try { localStorage.setItem(KEY, JSON.stringify([...d])); } catch (e) { }
    },
    active() { return this.all.filter(p => this.isEnabled(p.id)); },
    /** Hook auf allen aktiven Plugins aufrufen; Fehler eines Plugins stören den Kern nicht */
    call(app, hook, ...args) {
      const out = [];
      for (const p of (app && app.plugins) || []) {
        if (typeof p[hook] !== 'function') continue;
        try { out.push(p[hook](app, ...args)); } catch (e) { console.error(`Plugin ${p.id}.${hook}:`, e); }
      }
      return out;
    },
    /** Angebote ausgeschalteter Erweiterungen (Hook offerWhenInactive); Fehler stören den Kern nicht */
    offers(app, ...args) {
      const aktiv = new Set(((app && app.plugins) || []).map(p => p.id));
      for (const p of this.all) {
        if (aktiv.has(p.id) || typeof p.offerWhenInactive !== 'function') continue;
        try { p.offerWhenInactive(app, ...args); } catch (e) { console.error(`Plugin ${p.id}.offerWhenInactive:`, e); }
      }
    },
    async callAsync(app, hook, ...args) {
      const out = [];
      for (const p of (app && app.plugins) || []) {
        if (typeof p[hook] !== 'function') continue;
        try { out.push(await p[hook](app, ...args)); } catch (e) { console.error(`Plugin ${p.id}.${hook}:`, e); }
      }
      return out;
    },
  };
})();
