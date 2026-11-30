/* W9K Classes/W9K Worlds – Erweiterung „Gitea“: Projekte aus einem Gitea-Repo klonen, bearbeiten und per Commit + Push
 * zurückschreiben. Der Klon im Browser ist temporär; erhalten bleibt nur, was übertragen wurde.
 *
 * Arbeitsweise (siehe docs/gitea-plugin-plan.md):
 *  - Anmeldung per OAuth2 mit PKCE (öffentlicher Client, kein Secret) oder Personal Access Token
 *  - nur die Gitea-REST-API (kein Git-Protokoll): Tree lesen, Blobs laden, Commit mit mehreren Dateien (POST /contents)
 *  - ein Repo kann mehrere Projektordner enthalten (package.bluej / project.greenfoot); offen ist immer genau einer
 *  - Änderungserkennung gegen einen Basis-Schnappschuss (Fingerabdrücke der Dateien in Repo-Form)
 *  - Konflikt (Server-Stand geändert): nur „Überschreiben“ oder „Eigene Änderungen verwerfen“
 *
 * Datenschutz: Es wird ausschließlich mit der eingestellten Gitea-Instanz kommuniziert (Voreinstellung in config.js oder vom Benutzer eingetragen). Adresse und Token
 * liegen nur im localStorage dieses Browsers; „Abmelden“ löscht sie. */
(function () {
  'use strict';
  const ui = WG.ui, h = ui.h;
  const Project = WG.Project;

  // ------------------------------------------------------------------ Hilfen
  const LS = {
    get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { } },
  };
  const K_SESSION = 'wg.gitea.session', K_INSTANCE = 'wg.gitea.instance', K_PENDING = 'wg.gitea.oauthPending', K_RESULT = 'wg.gitea.oauthResult', K_PANEL = 'wg.gitea.panelCollapsed';
  const config = () => Object.assign({ url: '', clientId: '', scope: '' }, WG.GITEA_CONFIG || {}, LS.get(K_INSTANCE) || {});
  const normUrl = u => { u = String(u || '').trim().replace(/\/+$/, ''); if (u && !/^https?:\/\//i.test(u)) u = 'https://' + u; return u; };
  const join = (folder, name) => folder ? folder + '/' + name : name;
  const dirname = p => { const i = p.lastIndexOf('/'); return i < 0 ? '' : p.slice(0, i); };
  const basename = p => p.slice(p.lastIndexOf('/') + 1);
  const b64url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const randomString = n => { const a = new Uint8Array(n); crypto.getRandomValues(a); return b64url(a).slice(0, n); };
  function bytesToB64(bytes) { let s = ''; const CH = 0x8000; for (let i = 0; i < bytes.length; i += CH) s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH)); return btoa(s); }
  function b64ToBytes(b64) { const bin = atob(String(b64).replace(/\s+/g, '')); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; }
  /** Fingerabdruck eines Strings (zwei 32-bit-Hashes + Länge) */
  function fp(str) {
    let a = 0x811c9dc5, b = 5381;
    for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = (Math.imul(b, 33) + c) | 0; }
    return (a >>> 0).toString(16) + (b >>> 0).toString(16) + ':' + str.length;
  }
  /** Text im Zeichensatz des Projekts kodieren (UTF-8 oder Ein-Byte-Zeichensätze wie windows-1252, MacRoman) */
  const encoders = {};
  function encodeText(str, charset) {
    const cs = String(charset || 'utf-8').toLowerCase();
    if (!cs || cs === 'utf-8' || cs === 'utf8') return new TextEncoder().encode(str);
    const name = ({ 'x-macroman': 'macintosh', macroman: 'macintosh', cp1252: 'windows-1252', 'iso-8859-1': 'windows-1252', latin1: 'windows-1252' })[cs] || cs;
    let map = encoders[name];
    if (!map) {
      try { const dec = new TextDecoder(name); map = new Map(); for (let i = 255; i >= 0; i--) map.set(dec.decode(new Uint8Array([i])), i); encoders[name] = map; }
      catch (e) { return new TextEncoder().encode(str); }
    }
    const out = new Uint8Array(str.length); let n = 0;
    for (const ch of str) { const v = map.get(ch); out[n++] = v === undefined ? 63 /* ? */ : v; }
    return out.subarray(0, n);
  }
  const relTime = iso => { const d = new Date(iso); const s = (Date.now() - d) / 1000; if (s < 90) return 'gerade eben'; if (s < 3600) return `vor ${Math.round(s / 60)} min`; if (s < 86400) return `vor ${Math.round(s / 3600)} h`; if (s < 86400 * 30) return `vor ${Math.round(s / 86400)} Tagen`; return d.toLocaleDateString('de-DE'); };
  const shortDate = iso => { const d = new Date(iso); return d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }) + ' ' + d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }); };

  class GiteaError extends Error {
    constructor(status, message, body) { super(message); this.status = status; this.body = body; }
  }

  // ------------------------------------------------------------------ API-Client
  class GiteaClient {
    constructor(session) { this.s = session; }
    get url() { return this.s.url; }
    save() { LS.set(K_SESSION, this.s); }
    static async checkInstance(url) {
      let r;
      try { r = await fetch(url + '/api/v1/version', { headers: { Accept: 'application/json' } }); }
      catch (e) { throw new GiteaError(0, `Die Gitea-Instanz ${url} ist nicht erreichbar oder erlaubt keine Zugriffe von dieser Seite (CORS). Bitte die Adresse prüfen bzw. die Lehrkraft/Administration informieren.`); }
      if (!r.ok) throw new GiteaError(r.status, `Unter ${url} wurde keine Gitea-Instanz gefunden (HTTP ${r.status}).`);
      const v = await r.json().catch(() => ({}));
      return v.version || '?';
    }
    async ensureFresh() {
      if (this.s.method === 'oauth' && this.s.refresh && this.s.expires && Date.now() > this.s.expires - 60000) await this.refresh();
    }
    async refresh() {
      const body = new URLSearchParams({ grant_type: 'refresh_token', refresh_token: this.s.refresh, client_id: this.s.clientId });
      let r;
      try { r = await fetch(this.s.url + '/login/oauth/access_token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body }); }
      catch (e) { throw new GiteaError(0, 'Gitea ist gerade nicht erreichbar.'); }
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.access_token) { this.s.token = null; this.save(); throw new GiteaError(401, 'Die Anmeldung ist abgelaufen – bitte erneut anmelden.'); }
      Object.assign(this.s, { token: j.access_token, refresh: j.refresh_token || this.s.refresh, expires: Date.now() + (j.expires_in || 3600) * 1000 });
      this.save();
    }
    async api(method, path, body, retried) {
      if (!this.s.token) throw new GiteaError(401, 'Nicht angemeldet.');
      await this.ensureFresh();
      const headers = { Accept: 'application/json', Authorization: (this.s.method === 'pat' ? 'token ' : 'Bearer ') + this.s.token };
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      let r;
      try { r = await fetch(this.s.url + '/api/v1' + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined }); }
      catch (e) { throw new GiteaError(0, 'Gitea ist gerade nicht erreichbar (Netzwerk oder CORS).'); }
      if (r.status === 401 && this.s.method === 'oauth' && this.s.refresh && !retried) { await this.refresh(); return this.api(method, path, body, true); }
      if (!r.ok) {
        const t = await r.text().catch(() => ''); let msg = t; try { const j = JSON.parse(t); msg = j.message || j.error || t; } catch (e) { }
        throw new GiteaError(r.status, r.status === 401 ? 'Die Anmeldung ist abgelaufen – bitte erneut anmelden.' : r.status === 403 ? 'Keine Berechtigung: ' + msg : r.status === 404 ? 'Nicht gefunden: ' + path : `Gitea-Fehler ${r.status}: ${msg}`, t);
      }
      if (r.status === 204) return null;
      return r.json();
    }
    get(path) { return this.api('GET', path); }
    post(path, body) { return this.api('POST', path, body); }
    put(path, body) { return this.api('PUT', path, body); }
    async paged(path, maxPages, pick) {
      const out = []; const sep = path.includes('?') ? '&' : '?';
      for (let page = 1; page <= (maxPages || 20); page++) {
        const res = await this.get(`${path}${sep}limit=50&page=${page}`);
        const items = pick ? pick(res) : res;
        if (!items || !items.length) break;
        out.push(...items);
        if (items.length < 50) break;
      }
      return out;
    }
    async tree(owner, repo, sha) {
      const all = [];
      for (let page = 1; page < 100; page++) {
        const t = await this.get(`/repos/${owner}/${repo}/git/trees/${sha}?recursive=true&per_page=1000&page=${page}`);
        all.push(...(t.tree || []));
        if (!t.truncated && (!t.total_count || all.length >= t.total_count)) break;
        if (!(t.tree || []).length) break;
      }
      return all;
    }
  }

  // ------------------------------------------------------------------ OAuth2 (PKCE)
  async function pkcePair() {
    const verifier = randomString(64);
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
    return { verifier, challenge: b64url(digest) };
  }
  function redirectUri() { return new URL('plugins/gitea/callback.html', location.href).href.split('#')[0].split('?')[0]; }
  /** wartet auf das Ergebnis der Callback-Seite (BroadcastChannel, postMessage oder localStorage) */
  function waitForOAuthResult(state, timeoutMs) {
    return new Promise((resolve, reject) => {
      let done = false, bc = null, iv = null;
      const finish = (msg) => { if (done || !msg || msg.type !== 'wg-gitea-oauth' || msg.state !== state) return; done = true; cleanup(); LS.del(K_RESULT); resolve(msg); };
      const onMsg = e => { if (e.origin === location.origin) finish(e.data); };
      const onStorage = e => { if (e.key === K_RESULT && e.newValue) { try { finish(JSON.parse(e.newValue)); } catch (err) { } } };
      const cleanup = () => { window.removeEventListener('message', onMsg); window.removeEventListener('storage', onStorage); if (bc) bc.close(); clearInterval(iv); clearTimeout(to); };
      try { bc = new BroadcastChannel('wg-gitea'); bc.onmessage = e => finish(e.data); } catch (e) { }
      window.addEventListener('message', onMsg); window.addEventListener('storage', onStorage);
      iv = setInterval(() => { const r = LS.get(K_RESULT); if (r) finish(r); }, 1000);
      const to = setTimeout(() => { if (!done) { done = true; cleanup(); reject(new GiteaError(0, 'Zeitüberschreitung bei der Anmeldung.')); } }, timeoutMs || 10 * 60000);
      waitForOAuthResult.cancel = () => { if (!done) { done = true; cleanup(); reject(new GiteaError(0, 'Anmeldung abgebrochen.')); } };
    });
  }
  async function exchangeCode(pending, code) {
    const body = new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: pending.redirect, client_id: pending.clientId, code_verifier: pending.verifier });
    let r;
    try { r = await fetch(pending.url + '/login/oauth/access_token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body }); }
    catch (e) { throw new GiteaError(0, 'Token konnte nicht abgeholt werden – Gitea nicht erreichbar oder CORS nicht aktiviert.'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.access_token) {
      const why = j.error_description || j.error || ('HTTP ' + r.status);
      const hint = /client.?secret/i.test(why) ? '\n\nHinweis für die Administration: Die OAuth2-Anwendung ist in Gitea als „Vertraulicher Client“ eingetragen. Für W9K Classes muss diese Option ausgeschaltet sein (Website-Administration → Integrationen → Anwendungen → Bearbeiten). Ein Client-Secret darf in einer Web-App nicht hinterlegt werden.' : '';
      throw new GiteaError(r.status, 'Anmeldung fehlgeschlagen: ' + why + hint);
    }
    return { url: pending.url, clientId: pending.clientId, method: 'oauth', token: j.access_token, refresh: j.refresh_token || null, expires: Date.now() + (j.expires_in || 3600) * 1000 };
  }

  // ------------------------------------------------------------------ Projekte im Repo
  const PROJECT_FILES = { 'package.bluej': 'bluej', 'bluej.pkg': 'bluej', 'project.greenfoot': 'greenfoot' };
  const TEXT_RE = Project.TEXT_RE;
  /** „⑂ Fork von Testklasse/…“ – Repo-Name nur zeigen, wenn er vom eigenen abweicht */
  function forkLabel(ownRepo, parentFull) {
    const i = parentFull.indexOf('/'), owner = parentFull.slice(0, i), name = parentFull.slice(i + 1);
    return '⑂ Fork von ' + (String(ownRepo).toLowerCase() === name.toLowerCase() ? owner + '/…' : parentFull);
  }
  const isGrantScopeError = m => /grant exists with different scope/i.test(String(m || ''));
  function detectProjects(tree) {
    const found = new Map();
    for (const e of tree) {
      if (e.type !== 'blob') continue;
      const kind = PROJECT_FILES[basename(e.path)]; if (!kind) continue;
      const folder = dirname(e.path);
      const prev = found.get(folder);
      if (!prev || kind === 'greenfoot') found.set(folder, { folder, kind, projectFile: basename(e.path) });
    }
    const list = [...found.values()];
    // Unterpakete (Projektordner innerhalb eines Projektordners) gehören zum äußeren Projekt
    const res = list.filter(p => !list.some(q => q !== p && q.kind === p.kind && (q.folder === '' ? p.folder !== '' : p.folder.startsWith(q.folder + '/'))));
    for (const p of res) p.name = p.folder ? basename(p.folder) : null;
    return res.sort((a, b) => a.folder.localeCompare(b.folder, 'de'));
  }
  /** Dateien eines Projektordners, die zum Projekt gehören (wie beim ZIP-Import) */
  /** Alle Dateien eines Projektordners (verlustfrei: auch PDF, .org, doc/, Unterpakete …). Ausgenommen sind von BlueJ
   *  erzeugte Dateien (.class, .ctxt), versteckte Dateien (.gitignore …) und eigenständige andere Projekte in Unterordnern. */
  function projectEntries(tree, folder) {
    const pre = folder ? folder + '/' : '';
    const nested = detectProjects(tree).map(p => p.folder).filter(f => f !== folder && (folder === '' ? f !== '' : f.startsWith(pre)));
    return tree.filter(e => e.type === 'blob' && e.path.startsWith(pre) && !nested.some(n => e.path.startsWith(n + '/')))
      .map(e => ({ ...e, rel: e.path.slice(pre.length) }))
      .filter(e => !Project.SKIP_RE.test(e.rel) && !(e.size > 40e6));
  }
  /** Blob-SHAs der Projektdateien eines Ordners (nur Dateien, die zum Projekt gehören – doc/, *.class usw. zählen nicht) */
  function folderBlobs(tree, folder) { const m = {}; for (const e of projectEntries(tree, folder)) m[e.path] = e.sha; return m; }

  // ------------------------------------------------------------------ Serialisierung Projekt → Repo-Dateien
  /** Liefert Map repoPfad → {text|b64} in der Form, in der die Datei im Repo stehen soll */
  function serialize(project, g) {
    const out = new Map();
    const crlf = g.crlf || {};
    const put = (rel, val) => out.set(join(g.folder, rel), val);
    const txt = (rel, s) => { s = String(s).replace(/\r\n/g, '\n'); if (crlf[join(g.folder, rel)]) s = s.replace(/\n/g, '\r\n'); put(rel, { text: s }); };
    for (const [n, src] of Object.entries(project.files)) txt(n, src);
    const header = project.kind === 'bluej' ? '#BlueJ package file\n' : '#Greenfoot project file\n';
    txt(g.projectFile || (project.kind === 'bluej' ? 'package.bluej' : 'project.greenfoot'), Project.writeProps(project.props, header));
    if (project.readme || g.readmeName) txt(g.readmeName || project.readmeName || 'README.TXT', project.readme || '');
    for (const [n, t] of Object.entries(project.texts || {})) txt(n, t);
    const imgPaths = g.imagePaths || {};
    for (const [n, url] of Object.entries(project.images || {})) put(imgPaths[n] || (project.kind === 'greenfoot' ? 'images/' + n : n), { b64: String(url).split(',')[1] || '' });
    for (const [n, url] of Object.entries(project.sounds || {})) put('sounds/' + n, { b64: String(url).split(',')[1] || '' });
    for (const [n, url] of Object.entries(project.assets || {})) put(n, { b64: String(url).split(',')[1] || '' });
    return out;
  }
  const fpOf = v => v.text !== undefined ? 't' + fp(v.text) : 'b' + fp(v.b64);
  /* Projektdatei (package.bluej / project.greenfoot): reine Layout-Änderungen (Klassen verschieben, Fenstergröße,
   * Geschwindigkeit) zählen nicht als offene Änderung („minor“) – sie werden aber beim nächsten Commit mitgesichert.
   * BlueJ: package.bluej ist immer „minor“ (neue/gelöschte Klassen zeigen sich ohnehin an den .java-Dateien).
   * Greenfoot: inhaltlich zählen Klassenbilder/Oberklassen (class.*), die Startwelt und der Zeichensatz. */
  const projKind = (g, p) => p === join(g.folder, basename(p)) ? PROJECT_FILES[basename(p)] || null : null;
  const GF_CONTENT_RE = /^(class\.|world\.lastInstantiated$|project\.charset$)/;
  const contentFp = v => { const pr = Project.parseProps(v.text || ''); return fp(Object.keys(pr).filter(k => GF_CONTENT_RE.test(k)).sort().map(k => k + '=' + pr[k]).join('\n')); };
  function snapshot(project, g) {
    const s = {};
    for (const [p, v] of serialize(project, g)) { s[p] = fpOf(v); if (projKind(g, p) === 'greenfoot') s[p + '#c'] = contentFp(v); }
    return s;
  }
  /** Änderungen gegenüber dem Basis-Schnappschuss; minor = nur Layout der Projektdatei */
  function computeChanges(project, g) {
    const cur = serialize(project, g); const snap = g.snap || {}; const out = [];
    for (const [p, v] of cur) if (snap[p] !== fpOf(v)) {
      const op = g.blobs[p] ? 'update' : 'create', kind = projKind(g, p);
      const minor = op === 'update' && (kind === 'bluej' || (kind === 'greenfoot' && snap[p + '#c'] !== undefined && snap[p + '#c'] === contentFp(v)));
      out.push({ op, path: p, val: v, minor });
    }
    for (const p of Object.keys(snap)) if (!cur.has(p) && g.blobs[p]) out.push({ op: 'delete', path: p });
    return out;
  }

  /** Projektdatei dreifach zusammenführen (Schlüssel für Schlüssel): Änderungen der Lehrkraft gegenüber dem gemeinsamen
   *  Stand werden in die eigene Fassung übernommen, außer der Schüler hat denselben Schlüssel selbst geändert (z. B. Layout).
   *  Eingaben/Ausgabe base64; null = Datei fehlt. */
  function mergeProjectFile(mineB64, theirsB64, baseB64, path) {
    const dec = b => b === null ? null : new TextDecoder().decode(b64ToBytes(b));
    const mine = dec(mineB64), theirs = dec(theirsB64), base = dec(baseB64);
    if (mine === null) return theirsB64; if (theirs === null) return mineB64;
    const P = t => t === null ? {} : Project.parseProps(t);
    const m = P(mine), t = P(theirs), b = P(base), out = Object.assign({}, m);
    for (const k of new Set([...Object.keys(t), ...Object.keys(b)])) {
      if (t[k] === b[k] || (m[k] !== b[k] && m[k] !== undefined)) continue;
      if (t[k] === undefined) delete out[k]; else out[k] = t[k];
    }
    const header = (mine.match(/^#[^\n]*\n/) || [PROJECT_FILES[basename(path)] === 'bluej' ? '#BlueJ package file\n' : '#Greenfoot project file\n'])[0];
    return bytesToB64(new TextEncoder().encode(Project.writeProps(out, header)));
  }

  // ------------------------------------------------------------------ Plugin
  const plugin = {
    id: 'gitea', name: 'Gitea', version: '1.0', description: 'Projekte aus Gitea-Repos klonen und mit Commit + Push sichern',

    // ---------- Zustand
    client: null,
    get g() { return this.app && this.app.project && this.app.project.ext && this.app.project.ext.gitea || null; },
    loggedIn() { return !!(this.client && this.client.s && this.client.s.token); },

    // ---------- Hooks
    async init(app) {
      this.app = app;
      const s = LS.get(K_SESSION);
      if (s && s.token) this.client = new GiteaClient(s);
      this.history = []; this.changes = []; this.dirtyTimer = null;
      // Rückkehr aus der Anmeldung im selben Tab (Popup war blockiert)
      const pending = LS.get(K_PENDING), result = LS.get(K_RESULT);
      if (pending && pending.sameTab && result && result.state === pending.state) {
        LS.del(K_RESULT); LS.del(K_PENDING);
        if (result.code) { try { await this.finishLogin(pending, result.code); this.afterLoginAction = pending.after; } catch (e) { setTimeout(() => ui.alert('Anmeldung fehlgeschlagen', e.message), 500); } }
        else if (result.error) setTimeout(() => { if (isGrantScopeError(result.errorDescription || result.error)) this.grantScopeDialog(pending.url, pending.clientId, pending.after); else ui.alert('Anmeldung fehlgeschlagen', result.errorDescription || result.error); }, 500);
      }
      // verwaiste temporäre Klone früherer Sitzungen löschen (außer dem zuletzt offenen – den prüft startupProject)
      this.cleanupOrphans();
    },
    async cleanupOrphans() {
      try {
        const cur = await WG.storage.getMeta('current:' + this.app.appKind);
        for (const it of await WG.storage.list()) if (it.ext && it.ext.gitea && it.id !== cur) await WG.storage.remove(it.id);
      } catch (e) { console.warn(e); }
    },
    async startupProject(app, proj) {
      if (!proj || !proj.ext || !proj.ext.gitea) return null;
      let alive = null; try { alive = sessionStorage.getItem('wg.gitea.alive'); } catch (e) { }
      this.startupCheck = alive === proj.id ? null : 'newSession'; // Neuladen im selben Tab = gleiche Sitzung
      return proj;
    },
    topMenuItems(app) {
      this.app = app;
      this.gitBtn = h('button', { class: 'wg-menubtn', title: 'Gitea: Anmelden, Repo öffnen, Commit + Push', onClick: e => this.menu(e.currentTarget) }, 'Git ▾');
      this.pushBtn = h('button', { class: 'wg-menubtn gt-pushbtn', style: { display: 'none' }, title: 'Änderungen dieser Sitzung an Gitea übertragen', onClick: () => this.commitAndPush() }, '⬆ Commit + Push');
      return [this.pushBtn, this.gitBtn];
    },
    afterProjectLoad(app, proj) {
      const g = proj.ext && proj.ext.gitea;
      if (g && g.projectId !== proj.id) { delete proj.ext.gitea; app.scheduleSave(); } // Kopie eines Repo-Projekts → normales Projekt
      if (this.leaving && this.leaving !== proj.id) { WG.storage.remove(this.leaving).catch(() => { }); this.leaving = null; }
      if (this.g) {
        if (!this.g.snap || this.g.needSnap) { this.g.snap = snapshot(proj, this.g); this.g.needSnap = false; app.saveProject(); }
        try { sessionStorage.setItem('wg.gitea.alive', proj.id); } catch (e) { }
        this.loadHistory();
        this.checkUpstream();
      } else { this.history = []; this.upstream = null; }
      this.updateDirty(true);
      this.renderPanel();
      if (this.startupCheck && this.g) { const c = this.startupCheck; this.startupCheck = null; setTimeout(() => this.handleNewSession(c), 50); }
      if (this.afterLoginAction) { const a = this.afterLoginAction; this.afterLoginAction = null; const f = { open: () => this.openRepoDialog(), fork: () => this.forkTemplateDialog(), newrepo: () => this.newRepoDialog() }[a]; if (f) setTimeout(f, 50); }
    },
    onProjectSaved() { clearTimeout(this.dirtyTimer); this.dirtyTimer = setTimeout(() => this.updateDirty(), 250); },
    async beforeProjectSwitch(app, next) {
      if (!this.g) return true;
      const ok = await this.guard('wechseln');
      if (ok) { this.leaving = app.project.id; }
      return ok;
    },
    beforeUnloadWarning() { return this.g && !this.g.readOnly && this.countChanges() ? 'Du hast Änderungen, die noch nicht an Gitea übertragen wurden.' : null; },
    projectFilter(entry) { return !(entry.ext && entry.ext.gitea); },
    editMenuItems() { return []; },

    // ---------- Änderungen
    countChanges() { const g = this.g; if (!g || !g.snap) return 0; try { return computeChanges(this.app.project, g).filter(c => !c.minor).length; } catch (e) { console.warn(e); return 0; } },
    updateDirty() {
      const g = this.g;
      this.allChanges = g && g.snap ? computeChanges(this.app.project, g) : [];
      this.changes = this.allChanges.filter(c => !c.minor); // nur „echte“ Änderungen anzeigen
      const n = this.changes.length;
      if (this.pushBtn) {
        this.pushBtn.style.display = g && !g.readOnly ? '' : 'none';
        this.pushBtn.textContent = '⬆ Commit + Push' + (n ? ' ●' : '');
        this.pushBtn.classList.toggle('dirty', !!n);
        this.pushBtn.title = n ? `${n} geänderte Datei(en) noch nicht übertragen – jetzt an Gitea übertragen` : 'Keine offenen Änderungen';
      }
      this.renderPanel();
    },

    // ---------- Menü
    menu(anchor) {
      const g = this.g, s = this.client && this.client.s;
      const items = [];
      if (this.loggedIn()) items.push({ header: `${s.user ? s.user.login : '?'} @ ${s.url.replace(/^https?:\/\//, '')}` });
      if (!this.loggedIn()) items.push({ label: 'Bei Gitea anmelden…', action: () => this.connectDialog() });
      items.push({ label: 'Repo öffnen…', action: () => this.openRepoDialog() });
      items.push({ label: 'Neues privates Repo…', action: () => this.newRepoDialog() });
      items.push({ label: 'Lehrervorlage forken…', action: () => this.forkTemplateDialog() });
      if (g) {
        items.push('-');
        if (!g.readOnly) items.push({ label: 'Neues Projekt im Repo…', action: () => this.newProjectInRepo() });
        items.push({ label: 'Commit + Push…', disabled: g.readOnly, hint: this.changes.length ? this.changes.length + ' Änderung(en)' : '', action: () => this.commitAndPush() });
        const u = this.upstream && this.upstream.key === this.upstreamKey(g) ? this.upstream : null;
        if (u) items.push({ label: `Updates der Lehrervorlage holen (${u.commits.length}${u.complete ? '' : '+'})…`, hint: u.owner + '/' + u.repo, action: () => this.syncUpstream() });
        items.push({ label: 'Repo-Browser ein-/ausblenden', action: () => { LS.set(K_PANEL, !LS.get(K_PANEL)); this.renderPanel(); } });
        items.push({ label: 'Eigene Änderungen verwerfen (Stand vom Server laden)', action: () => this.discardAndReload() });
        items.push({ label: 'Repo in Gitea öffnen ↗', action: () => window.open(g.htmlUrl, '_blank', 'noopener') });
        items.push({ label: 'Repo schließen', action: () => this.closeRepo() });
      }
      if (this.loggedIn()) items.push('-', { label: 'Abmelden', action: () => this.logout() });
      items.push('-', { label: 'So funktioniert Git hier …', action: () => this.helpDialog() });
      ui.showMenu(items, 0, 0, anchor);
      this.checkUpstream(); // für das nächste Öffnen aktualisieren (gedrosselt)
    },
    helpDialog() {
      const li = t => h('li', null, t);
      ui.alert('Arbeiten mit Gitea', h('div', { class: 'wg-msg' },
        h('ol', null,
          li('Einmalig: Git ▾ → Lehrervorlage forken… – so bekommst du deine eigene Arbeitskopie (ein privates Repo in deinem Konto) und sie wird gleich geöffnet.'),
          li('Git ▾ → Repo öffnen… – angezeigt werden nur Repos, in die du schreiben darfst. Wähle deinen Fork und das Projekt.'),
          li('Arbeite wie gewohnt. Links im Repo-Browser siehst du, welche Dateien du geändert hast.'),
          li('Am Ende (und zwischendurch): „⬆ Commit + Push“ und kurz beschreiben, was du gemacht hast. Erst dann ist deine Arbeit auf dem Server gesichert.'),
          li('Hat deine Lehrkraft die Vorlage nachträglich ergänzt, erscheint im Git-Menü „Updates der Lehrervorlage holen…“. Deine eigenen Änderungen bleiben dabei erhalten.'),
          li('Ein anderes Projekt aus deinem Repo öffnest du links unter „Projekte im Repo“. Dort legst du mit „＋ Neues Projekt…“ auch eigene Projekte an; über „⋯“ kannst du sie umbenennen oder löschen.')),
        h('p', null, 'Wichtig: Im Browser liegt nur eine vorübergehende Kopie. Was nicht übertragen wurde, ist in der nächsten Stunde nicht mehr da. Beim Schließen des Tabs oder Wechseln des Projekts wirst du daran erinnert.'),
        h('p', { class: 'wg-small' }, 'Wurde das Projekt in der Zwischenzeit woanders geändert (z. B. zu Hause), fragt Commit + Push nach: „Überschreiben“ (deine Fassung gilt) oder „Eigene Änderungen verwerfen“ (Stand vom Server laden).')));
    },

    // ---------- Anmeldung
    async connectDialog(after) {
      const cfg = config();
      const urlInp = h('input', { class: 'wg-input', type: 'text', value: cfg.url, placeholder: 'https://gitea.schule.de' });
      const cidInp = h('input', { class: 'wg-input', type: 'text', value: cfg.clientId, placeholder: 'Client-ID der OAuth2-Anwendung' });
      const patInp = h('input', { class: 'wg-input', type: 'password', placeholder: 'Zugriffstoken (optional)' });
      const err = h('div', { class: 'wg-error-text' });
      const adv = h('details', { class: 'gt-adv' }, h('summary', null, 'Andere Instanz / Zugriffstoken'),
        h('label', { class: 'wg-label' }, 'Adresse der Gitea-Instanz'), urlInp,
        h('label', { class: 'wg-label' }, 'Client-ID der OAuth2-Anwendung'), cidInp,
        h('label', { class: 'wg-label' }, 'Alternativ: persönliches Zugriffstoken (Gitea → Einstellungen → Anwendungen; Rechte „repository“, „user“ und „organization“: Lesen und Schreiben)'), patInp);
      const body = h('div', { class: 'gt-connect' },
        h('p', { class: 'wg-msg' }, 'Melde dich mit deinem Konto der Schul-Gitea an. Es öffnet sich ein Fenster der Gitea-Seite; nach der Anmeldung kommst du automatisch zurück.'),
        h('div', { class: 'gt-instance' }, '🔗 ', h('b', null, cfg.url.replace(/^https?:\/\//, '') || '(keine Instanz eingestellt)')),
        adv, err);
      let popupRef = null;
      const r = await ui.dialog({
        title: 'Bei Gitea anmelden', width: '480px', body,
        buttons: [{ label: 'Abbrechen', cancel: true }, {
          label: 'Anmelden', primary: true, action: async () => {
            err.textContent = '';
            const url = normUrl(urlInp.value), clientId = cidInp.value.trim(), pat = patInp.value.trim();
            if (!url) { err.textContent = 'Bitte die Adresse der Gitea-Instanz eingeben.'; return false; }
            if (!pat && !clientId) { err.textContent = 'Für die Anmeldung über die Gitea-Seite wird eine Client-ID benötigt (oder ein Zugriffstoken eintragen).'; return false; }
            const def = WG.GITEA_CONFIG || {};
            if (url !== normUrl(def.url) || clientId !== def.clientId) LS.set(K_INSTANCE, { url, clientId }); else LS.del(K_INSTANCE);
            if (!pat) popupRef = window.open('', 'wg-gitea-login', 'popup,width=560,height=760'); // synchron im Klick (Popup-Blocker)
            return { url, clientId, pat };
          },
        }],
      });
      if (!r) return false;
      try {
        if (r.pat) {
          await GiteaClient.checkInstance(r.url);
          this.client = new GiteaClient({ url: r.url, clientId: r.clientId, method: 'pat', token: r.pat });
          await this.loadUser();
        } else await this.oauthLogin(r.url, r.clientId, popupRef, after);
        ui.toast('Angemeldet als ' + this.client.s.user.login);
        this.renderPanel();
        return true;
      } catch (e) {
        if (popupRef && !popupRef.closed) popupRef.close();
        if (isGrantScopeError(e.message)) return this.grantScopeDialog(r.url, r.clientId, after);
        await ui.alert('Anmeldung fehlgeschlagen', e.message || String(e));
        return false;
      }
    },
    /** Gitea lehnt die Anmeldung ab, wenn der Benutzer „BlueJWeb“ früher mit anderen Berechtigungen freigegeben hat
     *  („a grant exists with different scope“). Abhilfe: alte Freigabe in Gitea entziehen – oder mit den alten Rechten anmelden. */
    async grantScopeDialog(url, clientId, after) {
      const settings = url + '/user/settings/applications';
      let popupRef = null;
      const r = await ui.dialog({
        title: 'Gitea-Freigabe erneuern', width: '540px',
        body: h('div', { class: 'wg-msg' },
          h('p', null, `${this.app.appName} braucht inzwischen eine erweiterte Berechtigung bei Gitea (z. B. für „Neues privates Repo“). Gitea erlaubt das erst, wenn die alte Freigabe entfernt wurde – das ist nur einmal nötig:`),
          h('ol', { class: 'gt-steps' },
            h('li', null, '„Gitea-Einstellungen öffnen“ anklicken (Abschnitt „Autorisierte OAuth2-Anwendungen“).'),
            h('li', null, 'Bei „BlueJWeb“ auf „Widerrufen“ (englisch „Revoke“) klicken und bestätigen.'),
            h('li', null, 'Hier auf „Erneut anmelden“ klicken.')),
          h('p', { class: 'wg-small' }, 'Alternativ kannst du dich mit den bisherigen Berechtigungen anmelden: Öffnen, Forken und Commit + Push funktionieren dann wie gewohnt, nur „Neues privates Repo“ nicht.')),
        buttons: [
          { label: 'Gitea-Einstellungen öffnen ↗', action: () => { window.open(settings, '_blank', 'noopener'); return false; } },
          { label: 'Mit bisherigen Rechten anmelden', action: () => { popupRef = window.open('', 'wg-gitea-login', 'popup,width=560,height=760'); return 'legacy'; } },
          { label: 'Erneut anmelden', primary: true, action: () => { popupRef = window.open('', 'wg-gitea-login', 'popup,width=560,height=760'); return 'again'; } },
        ],
      });
      if (!r) return false;
      try {
        await this.oauthLogin(url, clientId, popupRef, after, r === 'legacy' ? (config().legacyScope || 'write:repository read:user') : null);
        ui.toast('Angemeldet als ' + this.client.s.user.login);
        this.renderPanel();
        return true;
      } catch (e) {
        if (popupRef && !popupRef.closed) popupRef.close();
        if (isGrantScopeError(e.message)) return this.grantScopeDialog(url, clientId, after);
        await ui.alert('Anmeldung fehlgeschlagen', e.message || String(e));
        return false;
      }
    },
    async oauthLogin(url, clientId, popup, after, scopeOverride) {
      if (popup) { try { popup.document.title = 'Anmeldung …'; popup.document.body.innerHTML = '<p style="font:15px system-ui;padding:20px">Verbinde mit Gitea …</p>'; } catch (e) { } }
      try { await GiteaClient.checkInstance(url); } catch (e) { if (popup) popup.close(); throw e; }
      const { verifier, challenge } = await pkcePair();
      const state = randomString(24);
      const pending = { state, verifier, url, clientId, redirect: redirectUri(), returnUrl: location.href.split('#')[0], sameTab: !popup, after: after || null, t: Date.now() };
      LS.set(K_PENDING, pending); LS.del(K_RESULT);
      const q = new URLSearchParams({ client_id: clientId, redirect_uri: pending.redirect, response_type: 'code', state, code_challenge: challenge, code_challenge_method: 'S256' });
      const scope = scopeOverride || config().scope; if (scope) q.set('scope', scope);
      const authUrl = url + '/login/oauth/authorize?' + q.toString();
      if (!popup) {
        if (!(await ui.confirm('Anmeldung im selben Tab', 'Das Anmeldefenster wurde vom Browser blockiert. Soll die Anmeldung stattdessen in diesem Tab erfolgen? (Deine Arbeit ist gespeichert.)', 'Weiter zur Anmeldung'))) throw new GiteaError(0, 'Anmeldung abgebrochen.');
        await this.app.saveProject();
        location.href = authUrl;
        await new Promise(() => { }); // Seite wird verlassen
      }
      popup.location.href = authUrl;
      // Warte-Dialog mit Abbrechen
      let closeWait = null;
      ui.dialog({ title: 'Anmeldung bei Gitea', width: '420px', body: h('div', { class: 'wg-msg' }, 'Bitte melde dich im geöffneten Fenster an und bestätige den Zugriff für „BlueJWeb“.', h('div', { class: 'gt-spinner' })), buttons: [{ label: 'Abbrechen', cancel: true, action: () => { if (waitForOAuthResult.cancel) waitForOAuthResult.cancel(); } }], ready: c => { closeWait = c; } });
      const watch = setInterval(() => { if (popup.closed && closeWait) { setTimeout(() => { if (waitForOAuthResult.cancel) waitForOAuthResult.cancel(); }, 1500); clearInterval(watch); } }, 500);
      try {
        const res = await waitForOAuthResult(state);
        if (res.error) throw new GiteaError(0, res.errorDescription || res.error);
        await this.finishLogin(pending, res.code);
      } finally { clearInterval(watch); if (closeWait) closeWait(null); LS.del(K_PENDING); }
    },
    async finishLogin(pending, code) {
      const session = await exchangeCode(pending, code);
      this.client = new GiteaClient(session);
      await this.loadUser();
    },
    async loadUser() {
      const u = await this.client.get('/user');
      this.client.s.user = { login: u.login, fullName: u.full_name || '' };
      this.client.save();
    },
    async ensureLogin(after) {
      if (this.loggedIn()) { try { if (!this.client.s.user) await this.loadUser(); return true; } catch (e) { if (e.status !== 401) throw e; } }
      return this.connectDialog(after);
    },
    async logout() {
      if (this.g) { if (!(await this.closeRepo())) return; }
      LS.del(K_SESSION); this.client = null;
      ui.toast('Abgemeldet'); this.renderPanel();
    },

    // ---------- Repo auswählen
    async openRepoDialog() {
      try { if (!(await this.ensureLogin('open'))) return; } catch (e) { return ui.alert('Gitea', e.message); }
      const list = h('div', { class: 'gt-repolist' }, h('div', { class: 'wg-msg' }, 'Lade Repos …'));
      const search = h('input', { class: 'wg-input', type: 'search', placeholder: 'Repo suchen …' });
      const showRo = h('input', { type: 'checkbox' });
      const body = h('div', { class: 'gt-repodlg' }, h('div', { class: 'gt-repotools' }, search, h('label', { class: 'gt-rocheck', title: 'Zum Ansehen, z. B. die Vorlage der Lehrkraft – Commit + Push ist dort nicht möglich' }, showRo, ' auch schreibgeschützte')), list);
      let writable = [], readonly = null, closeFn = null;
      const render = () => {
        const q = search.value.trim().toLowerCase();
        const all = [...writable.map(r => ({ r, ro: false })), ...((showRo.checked && readonly) || []).map(r => ({ r, ro: true }))].filter(x => !q || x.r.full_name.toLowerCase().includes(q) || (x.r.description || '').toLowerCase().includes(q));
        list.innerHTML = '';
        if (!all.length) {
          const inst = this.client.s.url;
          list.appendChild(h('div', { class: 'wg-msg gt-empty' }, writable.length || q ? 'Kein passendes Repo gefunden.' : h('span', null, 'Du hast noch kein eigenes Repo mit Schreibrechten. ', h('a', { href: '#', onClick: e => { e.preventDefault(); closeFn && closeFn(null); this.forkTemplateDialog(); } }, 'Lehrervorlage forken …'), ' erstellt deine eigene Arbeitskopie (alternativ auf ', h('a', { href: inst + '/explore/repos', target: '_blank', rel: 'noopener' }, inst.replace(/^https?:\/\//, '')), ' mit „Fork“).')));
          return;
        }
        for (const { r, ro } of all) {
          list.appendChild(h('div', { class: 'gt-repo' + (ro ? ' ro' : ''), tabindex: '0', onClick: () => { closeFn && closeFn(null); this.openRepo(r, ro); }, onKeydown: e => { if (e.key === 'Enter') { closeFn && closeFn(null); this.openRepo(r, ro); } } },
            h('div', { class: 'gt-repo-head' }, h('span', { class: 'gt-repo-name' }, (ro ? '🔒 ' : '✎ ') + r.full_name), r.private ? h('span', { class: 'gt-badge' }, 'privat') : null, ro ? h('span', { class: 'gt-badge ro' }, 'schreibgeschützt – nur ansehen') : null),
            r.fork && r.parent ? h('div', { class: 'gt-repo-fork', title: 'Fork von ' + r.parent.full_name }, forkLabel(r.name, r.parent.full_name)) : null,
            r.description ? h('div', { class: 'gt-repo-desc' }, r.description) : null,
            h('div', { class: 'gt-repo-meta' }, 'geändert ' + relTime(r.updated_at))));
        }
      };
      search.addEventListener('input', render);
      showRo.addEventListener('change', async () => {
        if (showRo.checked && !readonly) {
          list.innerHTML = ''; list.appendChild(h('div', { class: 'wg-msg' }, 'Lade weitere Repos …'));
          try { const all = await this.client.paged('/repos/search?sort=updated&order=desc', 10, res => res.data); const ids = new Set(writable.map(r => r.id)); readonly = all.filter(r => !ids.has(r.id) && !(r.permissions && r.permissions.push)); }
          catch (e) { readonly = []; ui.toast(e.message); }
        }
        render();
      });
      const dlg = ui.dialog({ title: 'Repo öffnen', width: '620px', body, buttons: [{ label: 'Abbrechen', cancel: true }], ready: c => { closeFn = c; } });
      try {
        const mine = await this.client.paged('/user/repos', 20);
        // nur beschreibbare, nicht archivierte, keine Spiegel (Mirror): die schreibgeschützte Vorlage der Lehrkraft erscheint nicht
        writable = mine.filter(r => r.permissions && r.permissions.push && !r.archived && !r.mirror).sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)));
      } catch (e) { list.innerHTML = ''; list.appendChild(h('div', { class: 'wg-error-text' }, e.message)); return; }
      render();
      await dlg;
    },
    // ---------- Projekte im Repo anlegen / umbenennen / löschen
    /** Hook aus BaseApp.newProject: bei offenem, beschreibbarem Repo fragen, wo das neue Projekt entstehen soll */
    async beforeNewProject() {
      const g = this.g; if (!g || g.readOnly || !this.loggedIn()) return false;
      const L = this.app.labels;
      const r = await ui.dialog({ title: L.newProject, width: '500px', body: h('div', { class: 'wg-msg' }, h('p', null, `Du arbeitest gerade im Repo „${g.fullName}“. Wo soll das neue ${L.project} angelegt werden?`), h('p', { class: 'wg-small' }, 'Im Repo entsteht ein eigener Ordner, den du mit Commit + Push sicherst. „Nur im Browser“ legt es wie bisher lokal an.')),
        buttons: [{ label: 'Abbrechen', cancel: true }, { label: 'Nur im Browser' }, { label: 'Im Repo anlegen', primary: true }] });
      if (r === 'Nur im Browser') return false;
      if (r === 'Im Repo anlegen') this.newProjectInRepo();
      return true;
    },
    // „_“ am Anfang ist für Git und BlueJ unproblematisch (z. B. _Vorlagen, _Archiv); „__MACOSX“ überspringt der ZIP-Import (Project.SKIP_RE)
    validFolderName(name) { return /^[\p{L}\p{N}_][\p{L}\p{N} _.()-]*$/u.test(name) && name.length <= 80 && !/\.(java|class|ctxt)$/i.test(name) && name !== '__MACOSX' ? null : 'Erlaubt sind Buchstaben, Ziffern, Leerzeichen und - _ . ( ) – am Anfang ein Buchstabe, eine Ziffer oder _.'; },
    /** Projektpfad prüfen: Unterordner mit „/“ (z. B. Q1/Aufgabe1). Ergebnis { path } (Schreibweise vorhandener Ordner
     *  übernommen) oder { error }. self = bisheriger Ordner beim Umbenennen/Verschieben. */
    checkFolderPath(tree, raw, self) {
      const v = String(raw || '').trim().replace(/\s*\/\s*/g, '/');
      if (!v) return { error: 'Bitte einen Namen eingeben.' };
      if (v.startsWith('/') || v.endsWith('/') || v.includes('//')) return { error: 'Unterordner mit / trennen, z. B. Q1/Aufgabe1 – ohne / am Anfang oder Ende.' };
      const parts = v.split('/');
      if (parts.length > 4) return { error: 'Höchstens 4 Ordnerebenen.' };
      if (v.length > 120) return { error: 'Der Pfad ist zu lang (höchstens 120 Zeichen).' };
      for (const seg of parts) { const bad = this.validFolderName(seg); if (bad) return { error: (parts.length > 1 ? `„${seg}“: ` : '') + bad + (parts.length > 1 ? '' : ' Unterordner mit / trennen, z. B. Q1/Aufgabe1.') }; }
      // vorhandene Ordner in ihrer Schreibweise übernehmen (sonst entstünde „kurs“ neben „Kurs“)
      const dirs = new Map(); for (const e of tree) { const segs = e.path.split('/'); for (let i = 1; i < segs.length + (e.type === 'tree' ? 1 : 0); i++) { const d = segs.slice(0, i).join('/'); dirs.set(d.toLowerCase(), d); } }
      let path = ''; for (const seg of parts) { const cand = path ? path + '/' + seg : seg; path = dirs.get(cand.toLowerCase()) || ((path ? path + '/' : '') + seg); }
      const low = path.toLowerCase(), selfLow = self ? self.toLowerCase() : null;
      if (selfLow && low === selfLow) return { error: 'Bitte einen anderen Namen eingeben.' };
      if (selfLow && low.startsWith(selfLow + '/')) return { error: 'Ein Projekt kann nicht in sich selbst verschoben werden.' };
      if (this.folderTaken(tree, path)) return { error: `Im Repo gibt es bereits „${path}“.` };
      const outer = detectProjects(tree).find(q => q.folder && (!selfLow || q.folder.toLowerCase() !== selfLow) && low.startsWith(q.folder.toLowerCase() + '/'));
      if (outer) return { error: `„${outer.folder}“ ist selbst ein ${outer.kind === 'bluej' ? 'BlueJ-Projekt' : 'Greenfoot-Szenario'} – darin kann kein weiteres Projekt liegen (es würde als Unterpaket gelten).` };
      return { path };
    },
    folderTaken(tree, name) { const n = name.toLowerCase(); return tree.some(e => { const p = e.path.toLowerCase(); return p === n || p.startsWith(n + '/'); }); },
    /** Auswahl „Starten mit“ (leer / Kopie / ZIP) – gemeinsam für „Neues Projekt im Repo“ und „Neues privates Repo“ */
    async startPicker(nameInp) {
      const app = this.app, L = app.labels, kind = app.appKind;
      const saved = (await WG.storage.list(kind)).filter(x => !(x.ext && x.ext.gitea));
      const radio = (v, label, checked) => h('label', { class: 'gt-radio' }, h('input', { type: 'radio', name: 'gt-start', value: v, checked }), ' ', label);
      const copySel = h('select', { class: 'wg-input gt-copysel' }, h('option', { value: 'current' }, `aktuelles ${L.project}: ${app.project.name}`), ...saved.map(x => h('option', { value: x.id }, `gespeichert: ${x.name} (${new Date(x.modified).toLocaleDateString('de-DE')})`)));
      let zipFile = null; const zipLbl = h('span', { class: 'wg-small' }, 'keine Datei gewählt');
      const el = h('div', { class: 'gt-startpick' },
        h('div', { class: 'wg-label' }, 'Starten mit'),
        radio('empty', 'leerem ' + L.project, true),
        h('div', { class: 'gt-radiorow' }, radio('copy', 'Kopie von'), copySel),
        h('div', { class: 'gt-radiorow' }, radio('zip', 'ZIP-Datei (BlueJ/Greenfoot)'), h('button', { class: 'wg-btn small', onClick: async () => { const f = (await ui.pickFile(app.zipAccept || '.zip'))[0]; if (f) { zipFile = f; zipLbl.textContent = f.name; el.querySelector('input[value=zip]').checked = true; if (!nameInp.value.trim()) { nameInp.value = f.name.replace(/\.(zip|gfar)$/i, '').replace(/[^\p{L}\p{N} _.()-]/gu, '-'); nameInp.dispatchEvent(new Event('input')); } } } }, 'ZIP wählen …'), zipLbl));
      copySel.addEventListener('change', () => { el.querySelector('input[value=copy]').checked = true; });
      return {
        el,
        value() { return { start: el.querySelector('input[name=gt-start]:checked').value, copy: copySel.value, zipFile }; },
        error() { const v = this.value(); return v.start === 'zip' && !zipFile ? 'Bitte eine ZIP-Datei wählen.' : null; },
      };
    },
    /** Projekt aus der Auswahl zusammenstellen; folder = Pfad im Repo (Name = letzter Teil) */
    async buildStartProject(sel, folder) {
      const app = this.app, kind = app.appKind;
      let proj;
      if (sel.start === 'empty') proj = app.emptyProject(basename(folder));
      else if (sel.start === 'zip') { proj = await Project.fromZip(await ui.readAsArrayBuffer(sel.zipFile), sel.zipFile.name); if (proj.kind !== kind) throw new Error(kind === 'bluej' ? 'Die ZIP-Datei enthält ein Greenfoot-Szenario – bitte in W9K Worlds anlegen.' : 'Die ZIP-Datei enthält ein BlueJ-Projekt – bitte in W9K Classes anlegen.'); }
      else {
        const src = sel.copy === 'current' ? app.project : await WG.storage.load(sel.copy);
        if (!src) throw new Error('Das gewählte Projekt wurde nicht gefunden.');
        await app.saveProject();
        proj = new Project(Object.assign(JSON.parse(JSON.stringify(src.toJSON())), { id: undefined, ext: {} }));
      }
      const pname = basename(folder);
      proj.name = pname; proj.ext = {}; proj.kind = kind;
      if (!(proj.readme || '').trim()) proj.readme = `PROJEKTBEZEICHNUNG: ${pname}\nAUTOR/IN: ${(this.client.s.user && (this.client.s.user.fullName || this.client.s.user.login)) || ''}\n`;
      return proj;
    },
    /** Projekt als einen Commit in den Ordner legen, danach öffnen */
    async commitNewProject(repoInfo, folder, proj) {
      const app = this.app, L = app.labels, kind = app.appKind;
      const ng = { folder, projectFile: kind === 'bluej' ? 'package.bluej' : 'project.greenfoot', crlf: {}, imagePaths: {}, readmeName: null, blobs: {} };
      const files = [];
      for (const [path, v] of serialize(proj, ng)) files.push({ operation: 'create', path, content: v.text !== undefined ? bytesToB64(encodeText(v.text, proj.props['project.charset'])) : v.b64 });
      await this.client.post(`/repos/${repoInfo.owner}/${repoInfo.repo}/contents`, { branch: repoInfo.branch, message: `Neues ${L.project} ${folder}`, files });
      const head2 = await this.fetchHead(repoInfo);
      const list = detectProjects(head2.tree); const target = list.find(p => p.folder === folder);
      this.busy(null);
      if (!target) throw new Error('Das neue Projekt wurde im Repo nicht gefunden.');
      const old = app.project.id;
      const wasGit = !!this.g;
      if (await this.loadFolder({ ...repoInfo, projects: list }, target, head2, { skipGuard: true, fromOutside: !wasGit })) { if (wasGit) await WG.storage.remove(old).catch(() => { }); this.loadHistory && this.loadHistory(); }
    },
    /** ctx: Repo-Angaben (wie repoInfo) – ohne ctx das gerade offene Repo */
    async newProjectInRepo(ctx) {
      const g = ctx || this.g; if (!g) return;
      if (g.readOnly) return ui.alert('Schreibgeschützt', 'In diesem Repo kannst du keine Projekte anlegen.');
      try { if (!(await this.ensureLogin())) return; } catch (e) { return ui.alert('Gitea', e.message); }
      const app = this.app, L = app.labels, kind = app.appKind;
      let head;
      try { this.busy('Lese Repo …'); head = await this.fetchHead(g); this.busy(null); } catch (e) { this.busy(null); return ui.alert('Gitea', e.message); }
      const projects = detectProjects(head.tree);
      if (projects.some(p => p.folder === '' && p.kind === kind)) {
        return ui.alert('Nicht möglich', `Im Hauptordner von „${g.fullName}“ liegt bereits ein ${kind === 'bluej' ? 'BlueJ-Projekt' : 'Greenfoot-Szenario'}. Ein neuer Ordner würde dort als Unterpaket dieses Projekts gelten.\n\nLege das neue ${L.project} in einem anderen Repo an (z. B. über „Neues privates Repo…“) oder frage deine Lehrkraft.`);
      }
      const nameInp = h('input', { class: 'wg-input', type: 'text', maxlength: '120', placeholder: kind === 'bluej' ? 'z. B. Aufgabe3-Bank oder Q1/Aufgabe3' : 'z. B. Labyrinth' });
      const picker = await this.startPicker(nameInp);
      const err = h('div', { class: 'wg-error-text' });
      const body = h('div', { class: 'gt-newdlg' },
        h('div', { class: 'gt-commit-to' }, `→ ${g.fullName} · ${g.branch}`),
        h('label', { class: 'wg-label' }, `Name des ${L.project}s (wird der Ordnername; mit / in Unterordner, z. B. Q1/Aufgabe1)`), nameInp,
        picker.el, err);
      const res = await ui.dialog({ title: `Neues ${L.project} im Repo`, width: '540px', body, buttons: [{ label: 'Abbrechen', cancel: true }, { label: 'Anlegen und öffnen', primary: true, action: () => {
        const chk = this.checkFolderPath(head.tree, nameInp.value); if (chk.error) { err.textContent = chk.error; return false; }
        const pe = picker.error(); if (pe) { err.textContent = pe; return false; }
        return { name: chk.path, sel: picker.value() };
      } }], ready: () => setTimeout(() => nameInp.focus(), 50) });
      if (!res) return;
      let proj;
      try { proj = await this.buildStartProject(res.sel, res.name); } catch (e) { return ui.alert('Anlegen nicht möglich', e.message || String(e)); }
      // offenes Projekt erst sichern (sonst gehen Änderungen beim Wechsel verloren)
      if (!(await this.guard('fortfahren'))) return;
      try {
        this.busy(`Lege „${res.name}“ an …`);
        await this.commitNewProject(this.repoInfoOf(g), res.name, proj);
        ui.toast(`„${res.name}“ im Repo angelegt`);
      } catch (e) { this.busy(null); ui.alert('Anlegen fehlgeschlagen', e.message || String(e)); }
    },
    // ---------- Neues privates Repo
    /** Gitea-Fehler „Token hat die Berechtigung nicht“ (alte Anmeldung ohne write:user / write:organization) */
    isScopeError(e) { return e && e.status === 403 && /required scope/i.test(String(e.body || e.message)); },
    async askReauth(what) {
      const ok = await ui.confirm('Neu anmelden', h('div', null, h('p', null, `Für „${what}“ braucht ${this.app.appName || 'die IDE'} eine erweiterte Berechtigung bei Gitea. Deine bisherige Anmeldung stammt noch aus einer älteren Version.`), h('p', null, 'Bitte melde dich einmal neu an – danach funktioniert es.')), 'Neu anmelden');
      if (!ok) return false;
      if (this.client) { this.client.s.token = null; this.client.save && this.client.save(); }
      return this.connectDialog('newrepo');
    },
    /** Gitea-Regeln für Repo-Namen: nur A–Z a–z 0–9 - _ . ; Umlaute werden umschrieben */
    toRepoName(s) {
      return String(s || '').trim().replace(/Ä/g, 'Ae').replace(/Ö/g, 'Oe').replace(/Ü/g, 'Ue').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
        .normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[\s/\\]+/g, '-').replace(/[^A-Za-z0-9_.-]/g, '').replace(/-{2,}/g, '-').replace(/^[.-]+/, '').slice(0, 100);
    },
    checkRepoName(n) {
      if (!n) return 'Bitte einen Namen für das Repo eingeben.';
      if (/^\.\.?$|^-$/.test(n) || /\.(git|wiki|rss|atom)$/i.test(n)) return `„${n}“ ist als Repo-Name nicht erlaubt.`;
      return null;
    },
    async newRepoDialog() {
      try { if (!(await this.ensureLogin('newrepo'))) return; } catch (e) { return ui.alert('Gitea', e.message); }
      const app = this.app, L = app.labels, kind = app.appKind;
      const login = this.client.s.user && this.client.s.user.login;
      // Besitzer: eigenes Konto und Organisationen, in denen man Repos anlegen darf
      const ownerSel = h('select', { class: 'wg-input gt-ownersel' }, h('option', { value: login }, login + ' (eigenes Konto)'));
      const repoInp = h('input', { class: 'wg-input', type: 'text', maxlength: '100', placeholder: 'z. B. Informatik-Q1', value: this.toRepoName(app.project && app.project.name) });
      const repoHint = h('div', { class: 'wg-small gt-repohint' });
      const descInp = h('input', { class: 'wg-input', type: 'text', maxlength: '255', placeholder: 'optional, z. B. Meine Aufgaben im Informatikkurs' });
      const nameInp = h('input', { class: 'wg-input', type: 'text', maxlength: '120', placeholder: 'z. B. Aufgabe1 oder Q1/Aufgabe1', value: app.project && app.project.name || '' });
      const teachInp = h('input', { class: 'wg-input', type: 'text', maxlength: '40', placeholder: 'Gitea-Benutzername, optional', autocapitalize: 'off', autocomplete: 'off', spellcheck: 'false' });
      const teachRow = h('div', { class: 'gt-teachrow' }, h('label', { class: 'wg-label' }, 'Lehrkraft darf mitlesen (Gitea-Benutzername)'), teachInp,
        h('div', { class: 'wg-small' }, 'Wird mit Leserecht als Mitarbeiter eingetragen. Ohne Eintrag siehst nur du das Repo.'));
      const picker = await this.startPicker(nameInp);
      const projBox = h('div', { class: 'gt-projbox' }, h('label', { class: 'wg-label' }, `Name des ${L.project}s im Repo (Ordner; mit / in Unterordner)`), nameInp, picker.el);
      const err = h('div', { class: 'wg-error-text' });
      const upd = () => { const n = this.toRepoName(repoInp.value); repoHint.textContent = n ? `wird angelegt als ${ownerSel.value}/${n} · privat` : ''; const org = ownerSel.value !== login; teachRow.style.display = org ? 'none' : ''; };
      repoInp.addEventListener('input', upd); ownerSel.addEventListener('change', upd); upd();
      const body = h('div', { class: 'gt-newdlg gt-newrepo' },
        h('div', { class: 'gt-forkinfo' }, 'Das neue Repo ist ', h('b', null, 'privat'), ': nur du und die Personen, die du einträgst, können es sehen. In einer Organisation sehen es die Mitglieder mit Zugriff auf alle Repos, z. B. die Lehrkraft.'),
        h('label', { class: 'wg-label' }, 'Besitzer'), ownerSel,
        h('label', { class: 'wg-label' }, 'Name des Repos'), repoInp, repoHint,
        h('label', { class: 'wg-label' }, 'Beschreibung'), descInp,
        teachRow, projBox, err);
      // Organisationen nachladen (braucht Berechtigung read:organization – ohne sie bleibt nur das eigene Konto)
      (async () => {
        try {
          const [orgs, me] = await Promise.all([this.client.paged('/user/orgs', 10), this.client.get('/user').catch(() => null)]);
          for (const o of orgs) {
            let ok = me && me.is_admin;
            if (!ok) { try { const pm = await this.client.get(`/users/${encodeURIComponent(login)}/orgs/${encodeURIComponent(o.username)}/permissions`); ok = pm && (pm.can_create_repository || pm.is_owner || pm.is_admin); } catch (e) { ok = false; } }
            if (ok) ownerSel.appendChild(h('option', { value: o.username }, o.username + ' (Organisation)'));
          }
        } catch (e) { /* ältere Anmeldung ohne Organisationsrecht: nur eigenes Konto */ }
      })();
      const collect = async (withProject) => {
        err.textContent = '';
        const owner = ownerSel.value, repo = this.toRepoName(repoInp.value);
        const bad = this.checkRepoName(repo); if (bad) { err.textContent = bad; return false; }
        let folder = null, sel = null;
        if (withProject) {
          const chk = this.checkFolderPath([], nameInp.value); if (chk.error) { err.textContent = chk.error; return false; }
          const pe = picker.error(); if (pe) { err.textContent = pe; return false; }
          folder = chk.path; sel = picker.value();
        }
        try { await this.client.get(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`); err.textContent = `Das Repo „${owner}/${repo}“ gibt es schon.`; return false; } catch (e) { if (e.status !== 404) { err.textContent = e.message; return false; } }
        const teacher = owner === login ? teachInp.value.trim().replace(/^@/, '') : '';
        if (teacher) {
          if (teacher.toLowerCase() === String(login).toLowerCase()) { err.textContent = 'Bei „Lehrkraft“ bitte nicht deinen eigenen Namen eintragen.'; return false; }
          try { await this.client.get(`/users/${encodeURIComponent(teacher)}`); } catch (e) { err.textContent = e.status === 404 ? `Den Gitea-Benutzer „${teacher}“ gibt es nicht.` : e.message; return false; }
        }
        return { owner, repo, desc: descInp.value.trim(), teacher, folder, sel };
      };
      const res = await ui.dialog({ title: 'Neues privates Repo', width: '560px', body, buttons: [
        { label: 'Abbrechen', cancel: true },
        { label: 'Nur Repo erstellen', action: () => collect(false) },
        { label: 'Erstellen und öffnen', primary: true, action: () => collect(true) },
      ], ready: () => setTimeout(() => { repoInp.focus(); repoInp.select(); }, 50) });
      if (!res) return;
      let proj = null;
      if (res.folder) {
        try { proj = await this.buildStartProject(res.sel, res.folder); } catch (e) { return ui.alert('Anlegen nicht möglich', e.message || String(e)); }
        if (!(await this.guard('fortfahren'))) return;
      }
      // 1. Repo anlegen (mit README.md, damit es sofort einen Branch hat)
      let r;
      try {
        this.busy(`Lege Repo „${res.repo}“ an …`);
        const opt = { name: res.repo, description: res.desc, private: true, auto_init: true, default_branch: 'main', readme: 'Default' };
        r = await this.client.post(res.owner === login ? '/user/repos' : `/orgs/${encodeURIComponent(res.owner)}/repos`, opt);
      } catch (e) {
        this.busy(null);
        if (this.isScopeError(e)) { if (await this.askReauth('Neues privates Repo')) setTimeout(() => this.newRepoDialog(), 50); return; }
        if (e.status === 409) return ui.alert('Repo vorhanden', `Das Repo „${res.owner}/${res.repo}“ gibt es schon.`);
        if (e.status === 403) return ui.alert('Nicht erlaubt', `Dein Gitea-Konto darf ${res.owner === login ? 'keine (weiteren) Repos' : `in „${res.owner}“ keine Repos`} anlegen. Frage deine Lehrkraft.\n\n(${e.message})`);
        if (e.status === 422) return ui.alert('Name nicht erlaubt', `Gitea lehnt den Namen „${res.repo}“ ab.\n\n(${e.message})`);
        return ui.alert('Anlegen fehlgeschlagen', e.message || String(e));
      }
      // 2. Lehrkraft als Mitarbeiter mit Leserecht
      let teachNote = '';
      if (res.teacher) {
        try { await this.client.put(`/repos/${encodeURIComponent(r.owner.login)}/${encodeURIComponent(r.name)}/collaborators/${encodeURIComponent(res.teacher)}`, { permission: 'read' }); }
        catch (e) { teachNote = `\n\nDie Lehrkraft „${res.teacher}“ konnte nicht eingetragen werden (${e.message}). Du kannst sie in Gitea unter Einstellungen → Mitarbeiter hinzufügen.`; }
      }
      const repoInfo = { url: this.client.s.url, owner: r.owner.login, repo: r.name, fullName: r.full_name, branch: r.default_branch || 'main', htmlUrl: r.html_url, readOnly: false, fork: null, projects: [] };
      // 3a. nur Repo
      if (!proj) {
        this.busy(null);
        await ui.dialog({ title: 'Repo angelegt', width: '480px', body: h('div', { class: 'wg-msg' }, h('p', null, `Das private Repo „${r.full_name}“ wurde angelegt.`), h('p', { class: 'wg-small' }, 'Du findest es unter „Git ▾ → Repo öffnen…“. Beim Öffnen kannst du ein Projekt darin anlegen.' + teachNote)),
          buttons: [{ label: 'In Gitea ansehen ↗', action: () => { window.open(r.html_url, '_blank', 'noopener'); return true; } }, { label: 'OK', primary: true, cancel: true }] });
        return;
      }
      // 3b. Projekt anlegen und öffnen
      try {
        this.busy(`Lege „${res.folder}“ an …`);
        await this.commitNewProject(repoInfo, res.folder, proj);
        ui.toast(`Repo „${r.full_name}“ mit „${res.folder}“ angelegt`);
        if (teachNote) ui.alert('Hinweis', teachNote.trim());
      } catch (e) {
        this.busy(null);
        ui.alert('Projekt nicht angelegt', `Das Repo „${r.full_name}“ wurde angelegt, das ${L.project} aber nicht:\n${e.message || e}\n\nÖffne das Repo über „Repo öffnen…“ und lege das ${L.project} dort erneut an.`);
      }
    },
    projectItemMenu(p, anchor) {
      const cur = this.g && p.folder === this.g.folder, other = p.kind !== this.app.appKind;
      const r = anchor.getBoundingClientRect();
      ui.showMenu([{ header: p.folder },
        !cur && !other ? { label: 'Öffnen', action: () => this.switchProject(p.folder) } : null,
        { label: 'Umbenennen / verschieben…', action: () => this.renameProjectFolder(p) },
        { label: 'Löschen…', action: () => this.deleteProjectFolder(p) },
      ].filter(Boolean), r.left, r.bottom + 2);
    },
    async renameProjectFolder(p) {
      const g = this.g; if (!g || g.readOnly || !p.folder) return;
      try { if (!(await this.ensureLogin())) return; } catch (e) { return ui.alert('Gitea', e.message); }
      const cur = p.folder === g.folder;
      let head = await this.fetchHead(g);
      const name = await ui.prompt('Umbenennen / verschieben', `Neuer Name für „${p.folder}“ – mit / in einen Unterordner verschieben, z. B. Q1/${basename(p.folder)}`, p.folder, v => this.checkFolderPath(head.tree, v, p.folder).error || null);
      if (!name) return;
      const to = this.checkFolderPath(head.tree, name, p.folder).path;
      if (cur && !(await this.guard('umbenennen'))) return;
      try {
        this.busy('Benenne um …');
        head = await this.fetchHead(g);
        const files = head.tree.filter(e => e.type === 'blob' && e.path.startsWith(p.folder + '/')).map(e => ({ operation: 'update', from_path: e.path, path: to + e.path.slice(p.folder.length), sha: e.sha }));
        if (!files.length) throw new Error('Der Ordner ist leer.');
        await this.client.post(`/repos/${g.owner}/${g.repo}/contents`, { branch: g.branch, message: `${this.app.labels.project} ${p.folder} umbenannt in ${to}`, files });
        const head2 = await this.fetchHead(g); const list = detectProjects(head2.tree);
        this.busy(null);
        if (cur) {
          const target = list.find(x => x.folder === to); const old = this.app.project.id;
          if (target && await this.loadFolder({ ...this.repoInfoOf(g), projects: list }, target, head2, { skipGuard: true })) await WG.storage.remove(old).catch(() => { });
        } else { g.projects = list; this.app.saveProject(); this.renderPanel(); }
        ui.toast(`Umbenannt in „${to}“`);
      } catch (e) { this.busy(null); ui.alert('Umbenennen fehlgeschlagen', e.message || String(e)); }
    },
    async deleteProjectFolder(p) {
      const g = this.g; if (!g || g.readOnly || !p.folder) return;
      try { if (!(await this.ensureLogin())) return; } catch (e) { return ui.alert('Gitea', e.message); }
      const cur = p.folder === g.folder; const L = this.app.labels;
      const inp = h('input', { class: 'wg-input', type: 'text', placeholder: basename(p.folder) }); const err = h('div', { class: 'wg-error-text' });
      const ok = await ui.dialog({ title: 'Projektordner löschen', width: '500px', body: h('div', { class: 'wg-msg' },
          h('p', null, `Der Ordner „${p.folder}“ wird mit allen Dateien aus dem Repo „${g.fullName}“ gelöscht.`),
          h('p', { class: 'wg-small' }, 'Über den Verlauf in Gitea lässt sich ein gelöschter Stand notfalls wiederherstellen. Zur Bestätigung den Namen eintippen:'), inp, err),
        buttons: [{ label: 'Abbrechen', cancel: true }, { label: 'Endgültig löschen', primary: true, action: () => { if (inp.value.trim() !== basename(p.folder)) { err.textContent = 'Der Name stimmt nicht.'; return false; } return true; } }], ready: () => setTimeout(() => inp.focus(), 50) });
      if (!ok) return;
      try {
        this.busy('Lösche …');
        const head = await this.fetchHead(g);
        const files = head.tree.filter(e => e.type === 'blob' && e.path.startsWith(p.folder + '/')).map(e => ({ operation: 'delete', path: e.path, sha: e.sha }));
        if (files.length) await this.client.post(`/repos/${g.owner}/${g.repo}/contents`, { branch: g.branch, message: `${L.project} ${p.folder} gelöscht`, files });
        const head2 = await this.fetchHead(g); const list = detectProjects(head2.tree);
        this.busy(null);
        if (cur) {
          const next = list.find(x => x.kind === this.app.appKind); const old = this.app.project.id;
          if (next) { if (await this.loadFolder({ ...this.repoInfoOf(g), projects: list }, next, head2, { skipGuard: true })) await WG.storage.remove(old).catch(() => { }); }
          else { const empty = this.app.emptyProject(L.defaultName || 'MeinProjekt'); await this.app.loadProject(empty, false, { skipPluginCheck: true }); await WG.storage.remove(old).catch(() => { }); }
        } else { g.projects = list; this.app.saveProject(); this.renderPanel(); }
        ui.toast(`„${p.folder}“ gelöscht`);
      } catch (e) { this.busy(null); ui.alert('Löschen fehlgeschlagen', e.message || String(e)); }
    },

    // ---------- Lehrervorlage forken
    /** Liste der für den Schüler schreibgeschützten Repos; Auswahl → Fork in das eigene Konto → klonen und öffnen.
     *  Gitea erlaubt pro Benutzer nur einen Fork je Vorlage (409 „already forked“) – dann wird der vorhandene Fork angeboten.
     *  Ein Fork ist privat, wenn die Vorlage nicht öffentlich ist (z. B. Organisation mit eingeschränkter Sichtbarkeit);
     *  einen Fork einer öffentlichen Vorlage lässt Gitea nicht privat stellen – dann gibt es einen Hinweis. */
    async forkTemplateDialog() {
      try { if (!(await this.ensureLogin('fork'))) return; } catch (e) { return ui.alert('Gitea', e.message); }
      const list = h('div', { class: 'gt-repolist' }, h('div', { class: 'wg-msg' }, 'Lade Vorlagen …'));
      const search = h('input', { class: 'wg-input', type: 'search', placeholder: 'Vorlage suchen …' });
      let templates = [], mine = [], closeFn = null, onlyRo = true, showWritable = null, adminNote = null;
      const body = h('div', { class: 'gt-repodlg' },
        h('div', { class: 'gt-forkinfo' }, h('b', null, 'Eigene Arbeitskopie erstellen'), h('br'), 'Wähle die Vorlage aus, die deine Lehrkraft angegeben hat. Sie wird als ', h('b', null, 'privates Repo in deinem Gitea-Konto'), ' kopiert („Fork“) und gleich hier geöffnet. Deine Änderungen sicherst du danach mit „Commit + Push“ – die Vorlage selbst bleibt unverändert.'),
        h('div', { class: 'gt-repotools' }, search, showWritable = h('label', { class: 'gt-rocheck', title: 'Auch Repos anzeigen, in die du schreiben darfst (z. B. Gruppenrepos deiner Klasse, als Lehrkraft oder Gitea-Administrator)' }, h('input', { type: 'checkbox', onChange: () => { onlyRo = !showWritable.firstChild.checked; render(); } }), ' auch mit Schreibrecht')),
        adminNote = h('div', { class: 'wg-small gt-adminnote', style: { display: 'none' } }, 'Als Gitea-Administrator hast du Schreibrecht auf alle Repos – deshalb werden alle fremden Repos angezeigt. Als „Vorlage“ markierte stehen oben.'),
        list);

      const forkOf = t => mine.find(r => r.fork && r.parent && r.parent.full_name === t.full_name);
      const render = () => {
        const q = search.value.trim().toLowerCase();
        const shown = templates.filter(r => (!onlyRo || !(r.permissions && r.permissions.push)) && (!q || r.full_name.toLowerCase().includes(q) || (r.description || '').toLowerCase().includes(q)));
        list.innerHTML = '';
        if (!shown.length) { list.appendChild(h('div', { class: 'wg-msg gt-empty' }, q ? 'Keine passende Vorlage gefunden.' : onlyRo && templates.length ? 'Es gibt keine Repos, die du nur lesen darfst. Hast du selbst Schreibrecht auf die Vorlage (z. B. als Lehrkraft), setze den Haken „auch mit Schreibrecht“.' : 'Es gibt keine Repos, die du nur lesen darfst. Frage deine Lehrkraft, ob die Vorlage für dich freigegeben ist.')); return; }
        for (const t of shown) {
          const f = forkOf(t);
          const pick = () => { closeFn && closeFn(null); this.forkTemplate(t, mine); };
          list.appendChild(h('div', { class: 'gt-repo' + (t.template ? ' tmpl' : ''), tabindex: '0', onClick: pick, onKeydown: e => { if (e.key === 'Enter') pick(); } },
            h('div', { class: 'gt-repo-head' }, h('span', { class: 'gt-repo-name' }, '📘 ' + t.full_name), t.template ? h('span', { class: 'gt-badge tmpl' }, 'Vorlage') : null, f ? h('span', { class: 'gt-badge done' }, 'bereits geforkt → öffnen') : null),
            t.description ? h('div', { class: 'gt-repo-desc' }, t.description) : null,
            h('div', { class: 'gt-repo-meta' }, (t.owner && t.owner.login ? 'von ' + t.owner.login + ' · ' : '') + 'geändert ' + relTime(t.updated_at))));
        }
      };
      search.addEventListener('input', render);
      const dlg = ui.dialog({ title: 'Lehrervorlage forken', width: '640px', body, buttons: [{ label: 'Abbrechen', cancel: true }], ready: c => { closeFn = c; } });
      try {
        const [all, own, me] = await Promise.all([this.client.paged('/repos/search?sort=updated&order=desc', 10, res => res.data), this.client.paged('/user/repos', 20), this.client.get('/user').catch(() => null)]);
        mine = own;
        const login = this.client.s.user && this.client.s.user.login;
        // Administratoren haben Schreibrecht auf alle Repos (Gitea meldet push=true) – dann auch beschreibbare fremde Repos zeigen
        if (me && me.is_admin) { onlyRo = false; showWritable.firstChild.checked = true; adminNote.style.display = ''; }
        templates = all.filter(r => !r.archived && !r.mirror && !(r.owner && r.owner.login === login))
          .sort((a, b) => (b.template ? 1 : 0) - (a.template ? 1 : 0) || String(b.updated_at).localeCompare(String(a.updated_at)));
      } catch (e) { list.innerHTML = ''; list.appendChild(h('div', { class: 'wg-error-text' }, e.message)); return; }
      render();
      await dlg;
    },
    async forkTemplate(t, mine) {
      const login = this.client.s.user && this.client.s.user.login;
      mine = mine.filter(r => r.owner && r.owner.login === login); // /user/repos enthält auch Repos aus Organisationen
      const existing = mine.find(r => r.fork && r.parent && r.parent.full_name === t.full_name);
      if (existing) {
        const r = await ui.dialog({ title: 'Bereits geforkt', width: '500px', body: h('div', { class: 'wg-msg' }, h('p', null, `Du hast die Vorlage „${t.full_name}“ bereits als „${existing.full_name}“ geforkt.`), h('p', { class: 'wg-small' }, 'Gitea erlaubt pro Vorlage nur eine eigene Kopie. Öffne deine vorhandene Arbeitskopie.')),
          buttons: [{ label: 'Abbrechen', cancel: true }, { label: 'Meinen Fork öffnen', primary: true }] });
        if (r === 'Meinen Fork öffnen') return this.openRepo(existing);
        return;
      }
      let name = t.name;
      const taken = n => mine.some(r => r.name.toLowerCase() === n.toLowerCase());
      if (taken(name)) {
        const other = mine.find(r => r.name.toLowerCase() === name.toLowerCase());
        let suggestion = name; for (let i = 2; taken(suggestion); i++) suggestion = `${name}-${i}`;
        const inp = h('input', { class: 'wg-input', type: 'text', value: suggestion, maxlength: '100' });
        const err = h('div', { class: 'wg-error-text' });
        const r = await ui.dialog({ title: 'Name schon vergeben', width: '540px',
          body: h('div', { class: 'wg-msg' }, h('p', null, `Du besitzt bereits ein Repo „${other.full_name}“ – es ist keine Kopie dieser Vorlage.`), h('p', null, 'Du kannst dieses Repo öffnen oder die Vorlage unter einem anderen Namen forken:'), h('label', { class: 'wg-label' }, 'Name der neuen Arbeitskopie'), inp, err),
          buttons: [{ label: 'Abbrechen', cancel: true }, { label: 'Dieses Repo öffnen' }, { label: 'Unter neuem Namen forken', primary: true, action: () => { const v = inp.value.trim(); if (!/^[A-Za-z0-9_.-]+$/.test(v)) { err.textContent = 'Nur Buchstaben (ohne Umlaute), Ziffern, - _ und .'; return false; } if (taken(v)) { err.textContent = 'Auch dieser Name ist schon vergeben.'; return false; } return 'fork:' + v; } }] });
        if (r === 'Dieses Repo öffnen') return this.openRepo(other);
        if (!r || !String(r).startsWith('fork:')) return;
        name = String(r).slice(5);
      }
      let fork;
      try {
        this.busy('Erstelle deine Arbeitskopie …');
        fork = await this.client.post(`/repos/${t.owner.login}/${t.name}/forks`, name === t.name ? {} : { name });
        if (fork && !fork.private) {
          // Versuch, privat zu stellen (Gitea lehnt das bei öffentlichen Vorlagen stillschweigend ab)
          try { const pr = await this.api('PATCH', `/repos/${fork.owner.login}/${fork.name}`, { private: true }); if (pr) fork.private = !!pr.private; } catch (e) { }
        }
        // Der Fork wird ggf. im Hintergrund angelegt: warten, bis der Branch lesbar ist
        const branch = fork.default_branch || t.default_branch || 'main';
        for (let i = 0; i < 8; i++) { try { await this.client.get(`/repos/${fork.owner.login}/${fork.name}/branches/${encodeURIComponent(branch)}`); break; } catch (e) { if (i === 7) throw e; await new Promise(r => setTimeout(r, 600)); } }
        if (!fork.permissions) fork.permissions = { push: true };
        if (!fork.parent) fork.parent = { full_name: t.full_name };
        fork.fork = true;
        this.busy(null);
      } catch (e) {
        this.busy(null);
        if (e.status === 409 && /already forked/i.test(e.message || '')) {
          try { const own = await this.client.paged('/user/repos', 20); return this.forkTemplate(t, own); } catch (e2) { }
        }
        return ui.alert('Forken nicht möglich', (e.message || String(e)) + (e.status === 403 ? '\n\nVermutlich erlaubt die Vorlage keine Forks oder du darfst keine eigenen Repos anlegen – bitte die Lehrkraft fragen.' : ''));
      }
      ui.toast(`Arbeitskopie ${fork.full_name || login + '/' + name} angelegt`);
      await this.openRepo(fork);
      if (!fork.private) ui.alert('Hinweis: Kopie ist öffentlich', `Deine Arbeitskopie „${fork.full_name}“ ist öffentlich sichtbar, weil die Vorlage öffentlich ist – Gitea erlaubt dann keine private Kopie.\n\nFür Lehrkräfte: Vorlagen in einer Organisation mit eingeschränkter oder privater Sichtbarkeit anlegen, dann werden die Kopien automatisch privat.`);
    },
    api(method, path, body) { return this.client.api(method, path, body); },
    async openRepo(r, readOnlyChosen) {
      const owner = r.owner.login, repo = r.name, branch = r.default_branch || 'main';
      try {
        this.busy('Lade Repo …');
        const br = await this.client.get(`/repos/${owner}/${repo}/branches/${encodeURIComponent(branch)}`);
        const canPush = !readOnlyChosen && !!(r.permissions && r.permissions.push) && br.user_can_push !== false;
        const tree = await this.client.tree(owner, repo, br.commit.id);
        const projects = detectProjects(tree);
        this.busy(null);
        const offerNew = async msg => {
          if (!canPush) return ui.alert('Kein passendes Projekt', msg);
          const L = this.app.labels;
          const a = await ui.dialog({ title: 'Kein passendes Projekt', width: '520px', body: h('div', { class: 'wg-msg' }, h('p', null, msg), h('p', null, `Du kannst hier ein neues ${L.project} als eigenen Ordner anlegen.`)), buttons: [{ label: 'Abbrechen', cancel: true }, { label: `Neues ${L.project} anlegen`, primary: true }] });
          if (a) return this.newProjectInRepo({ url: this.client.s.url, owner, repo, fullName: r.full_name, branch, htmlUrl: r.html_url, readOnly: false, fork: r.fork && r.parent ? r.parent.full_name : null, projects });
        };
        if (!projects.length) return offerNew(`Das Repo „${r.full_name}“ enthält noch kein BlueJ- oder Greenfoot-Projekt.`);
        if (!canPush && !readOnlyChosen) await ui.alert('Schreibgeschützt', `Der Branch „${branch}“ von „${r.full_name}“ ist geschützt – du kannst das Projekt ansehen, aber keine Änderungen übertragen.`);
        const repoInfo = { url: this.client.s.url, owner, repo, fullName: r.full_name, branch, htmlUrl: r.html_url, readOnly: !canPush, fork: r.fork && r.parent ? r.parent.full_name : null, projects };
        const mine = projects.filter(p => p.kind === this.app.appKind);
        if (!mine.length) return offerNew(`Das Repo enthält nur ${this.app.appKind === 'bluej' ? 'Greenfoot-Szenarien – diese bitte in W9K Worlds öffnen' : 'BlueJ-Projekte – diese bitte in W9K Classes öffnen'}.`);
        const target = mine.length === 1 ? mine[0] : await this.pickProject(repoInfo, mine);
        if (!target) return;
        await this.loadFolder(repoInfo, target, { commit: br.commit.id, tree }, { fromOutside: true });
      } catch (e) { this.busy(null); ui.alert('Repo konnte nicht geöffnet werden', e.message || String(e)); }
    },
    pickProject(repoInfo, list) {
      return new Promise(resolve => {
        let closeFn = null;
        const body = h('div', { class: 'gt-projlist' }, h('p', { class: 'wg-msg' }, `„${repoInfo.fullName}“ enthält ${list.length} Projekte. Welches möchtest du öffnen? (Wechseln geht später im Repo-Browser links.)`),
          ...list.map(p => h('div', { class: 'gt-proj', tabindex: '0', onClick: () => { resolve(p); closeFn(null); } }, '📁 ', h('b', null, p.folder || repoInfo.repo))));
        ui.dialog({ title: 'Projekt wählen', width: '460px', body, buttons: [{ label: 'Abbrechen', cancel: true }], ready: c => { closeFn = c; }, onClose: () => resolve(null) });
      });
    },

    // ---------- Projektordner laden („klonen“)
    async loadFolder(repoInfo, proj, head, opts) {
      opts = opts || {};
      this.busy('Lade Projekt …');
      try {
        const entries = projectEntries(head.tree, proj.folder);
        const zip = new JSZip(); const root = 'P/';
        const crlf = {}; const imagePaths = {}; let readmeName = null;
        let i = 0; const queue = entries.slice();
        const worker = async () => {
          while (queue.length) {
            const e = queue.shift();
            const blob = await this.client.get(`/repos/${repoInfo.owner}/${repoInfo.repo}/git/blobs/${e.sha}`);
            const bytes = b64ToBytes(blob.content || '');
            zip.file(root + e.rel, bytes);
            if (!Project.IMG_RE.test(e.rel) && !Project.SND_RE.test(e.rel)) { const head = bytes.subarray(0, 4000); for (let k = 0; k < head.length - 1; k++) if (head[k] === 13 && head[k + 1] === 10) { crlf[e.path] = true; break; } }
            if (Project.IMG_RE.test(e.rel)) imagePaths[basename(e.rel)] = e.rel;

            this.busy(`Lade Projekt … ${++i}/${entries.length}`);
          }
        };
        await Promise.all([worker(), worker(), worker(), worker()]);
        const ab = await zip.generateAsync({ type: 'arraybuffer', compression: 'STORE' });
        const p = await Project.fromZip(ab, proj.folder ? basename(proj.folder) : repoInfo.repo);
        p.kind = proj.kind; readmeName = p.readmeName && entries.some(e => e.rel === p.readmeName) ? p.readmeName : null;
        p.name = proj.folder ? basename(proj.folder) : repoInfo.repo;
        p.ext = { gitea: {
          ...repoInfo, folder: proj.folder, projectFile: proj.projectFile, projectId: p.id, transient: true,
          baseCommit: head.commit, blobs: folderBlobs(head.tree, proj.folder), crlf, imagePaths, readmeName, needSnap: true, loadedAt: Date.now(),
        } };
        this.busy(null);
        if (opts.fromOutside) { const cur = this.app.project; if (cur && !(cur.ext && cur.ext.gitea)) LS.set('wg.gitea.prevProject.' + this.app.appKind, cur.id); }
        const ok = await this.app.loadProject(p, false, { skipPluginCheck: !!opts.skipGuard });
        if (ok === false) return false;
        ui.toast(`„${p.name}“ aus ${repoInfo.fullName} geladen`);
        return true;
      } catch (e) { this.busy(null); throw e; }
    },
    /** anderes Projekt desselben Repos öffnen (aktueller Stand vom Server) */
    async switchProject(folder) {
      const g = this.g; if (!g || g.folder === folder) return;
      const target = g.projects.find(p => p.folder === folder); if (!target) return;
      if (target.kind !== this.app.appKind) return ui.alert('Anderes Projektformat', target.kind === 'greenfoot' ? 'Das ist ein Greenfoot-Szenario – bitte in W9K Worlds öffnen.' : 'Das ist ein BlueJ-Projekt – bitte in W9K Classes öffnen.');
      if (!(await this.guard('wechseln'))) return;
      try {
        if (!(await this.ensureLogin())) return;
        const head = await this.fetchHead(g);
        const old = this.app.project.id;
        const repoInfo = this.repoInfoOf(g);
        if (await this.loadFolder(repoInfo, target, head, { skipGuard: true })) await WG.storage.remove(old).catch(() => { });
      } catch (e) { ui.alert('Wechsel nicht möglich', e.message || String(e)); }
    },
    repoInfoOf(g) { return { url: g.url, owner: g.owner, repo: g.repo, fullName: g.fullName, branch: g.branch, htmlUrl: g.htmlUrl, readOnly: g.readOnly, fork: g.fork, projects: g.projects }; },
    async fetchHead(g) {
      const br = await this.client.get(`/repos/${g.owner}/${g.repo}/branches/${encodeURIComponent(g.branch)}`);
      const tree = await this.client.tree(g.owner, g.repo, br.commit.id);
      return { commit: br.commit.id, tree, canPush: br.user_can_push !== false };
    },
    /** Server-Stand neu laden, eigene Änderungen verwerfen */
    async discardAndReload(skipConfirm) {
      const g = this.g; if (!g) return;
      if (!skipConfirm && this.countChanges() && !(await ui.confirm('Änderungen verwerfen', 'Alle nicht übertragenen Änderungen an diesem Projekt gehen verloren und der aktuelle Stand vom Server wird geladen.', 'Verwerfen und neu laden'))) return false;
      if (!(await this.ensureLogin())) return false;
      const head = await this.fetchHead(g);
      const target = g.projects.find(p => p.folder === g.folder) || { folder: g.folder, kind: this.app.appKind, projectFile: g.projectFile };
      const old = this.app.project.id;
      const projects = detectProjects(head.tree);
      const ok = await this.loadFolder({ ...this.repoInfoOf(g), projects: projects.length ? projects : g.projects }, target, head, { skipGuard: true });
      if (ok) await WG.storage.remove(old).catch(() => { });
      return ok;
    },
    async closeRepo() {
      if (!this.g) return true;
      if (!(await this.guard('schließen'))) return false;
      const old = this.app.project.id;
      let next = null; const prevId = LS.get('wg.gitea.prevProject.' + this.app.appKind);
      if (prevId) next = await WG.storage.load(prevId).catch(() => null);
      if (!next || (next.ext && next.ext.gitea)) next = this.app.emptyProject(this.app.labels.defaultName || 'MeinProjekt');
      await this.app.loadProject(next, false, { skipPluginCheck: true });
      await WG.storage.remove(old).catch(() => { });
      ui.toast('Repo geschlossen – der temporäre Klon wurde gelöscht');
      return true;
    },

    // ---------- Updates der Lehrervorlage (Fork mit der Vorlage synchronisieren, Gitea ≥ 1.23: POST /merge-upstream)
    /* Bewusst unauffällig: kein Hinweis im Repo-Browser, nur ein Eintrag im Git-Menü, und nur wenn die Vorlage Commits hat,
     * die im Fork fehlen. Abschaltbar für die ganze Schule mit upstreamSync: false in config.js. */
    upstreamKey(g) { return g ? g.fullName + '@' + g.branch + '@' + g.baseCommit : ''; },
    async checkUpstream(force) {
      const g = this.g;
      if (!g || !g.fork || g.readOnly || !this.loggedIn() || config().upstreamSync === false) { this.upstream = null; return null; }
      const key = this.upstreamKey(g);
      if (!force && this.upstreamCheck && this.upstreamCheck.key === key && Date.now() - this.upstreamCheck.at < 120000) return this.upstream;
      this.upstreamCheck = { key, at: Date.now() };
      try {
        const [po, pr] = String(g.fork).split('/');
        const parent = await this.client.get(`/repos/${po}/${pr}`);
        // wie Gitea: gleichnamiger Branch der Vorlage, sonst deren Standard-Branch
        let pb = g.branch;
        try { await this.client.get(`/repos/${po}/${pr}/branches/${encodeURIComponent(pb)}`); } catch (e) { if (e.status !== 404) throw e; pb = parent.default_branch || 'main'; }
        const cs = await this.client.get(`/repos/${po}/${pr}/commits?sha=${encodeURIComponent(pb)}&limit=30&stat=false&verification=false&files=false`);
        const commits = []; let base = null;
        for (const c of cs || []) {
          try { await this.client.get(`/repos/${g.owner}/${g.repo}/git/commits/${c.sha}?stat=false&verification=false&files=false`); base = c.sha; break; }
          catch (e) { if (e.status !== 404) throw e; }
          commits.push({ sha: c.sha, msg: String(c.commit && c.commit.message || '').split('\n')[0], date: c.commit && c.commit.author && c.commit.author.date, who: (c.author && c.author.login) || (c.commit && c.commit.author && c.commit.author.name) || '' });
        }
        if (this.upstreamKey(this.g) !== key) return null; // inzwischen anderes Projekt/neuer Stand
        this.upstream = commits.length ? { key, owner: po, repo: pr, branch: pb, commits, base, complete: !!base } : null;
      } catch (e) { console.warn('Vorlage-Updates nicht prüfbar:', e.message || e); this.upstream = null; }
      return this.upstream;
    },
    /** Dateien als Map Pfad → Blob-SHA */
    async blobMap(owner, repo, sha) { const m = {}; for (const e of await this.client.tree(owner, repo, sha)) if (e.type === 'blob') m[e.path] = e.sha; return m; },
    async blobB64(owner, repo, sha) { const b = await this.client.get(`/repos/${owner}/${repo}/git/blobs/${sha}`); return String(b.content || '').replace(/\s+/g, ''); },
    async syncUpstream() {
      const g = this.g; let u = this.upstream; if (!g || !u) return;
      if (!(await this.guard('aktualisieren'))) return; // offene Änderungen erst übertragen oder verwerfen
      try { if (!(await this.ensureLogin())) return; } catch (e) { return ui.alert('Gitea', e.message); }
      let pt, ft, bt, forkHead;
      try {
        this.busy('Prüfe Updates der Vorlage …');
        u = await this.checkUpstream(true); if (!u) { this.busy(null); return ui.toast('Dein Repo ist schon auf dem Stand der Vorlage'); }
        const br = await this.client.get(`/repos/${g.owner}/${g.repo}/branches/${encodeURIComponent(g.branch)}`); forkHead = br.commit.id;
        [pt, ft, bt] = await Promise.all([this.blobMap(u.owner, u.repo, u.commits[0].sha), this.blobMap(g.owner, g.repo, forkHead), u.base ? this.blobMap(u.owner, u.repo, u.base) : Promise.resolve(null)]);
        this.busy(null);
      } catch (e) { this.busy(null); return ui.alert('Updates nicht abrufbar', e.message || String(e)); }
      // Was hat die Lehrkraft geändert, was davon hat auch der Schüler geändert (Konflikt)?
      const all = [...new Set([...Object.keys(pt), ...Object.keys(ft), ...Object.keys(bt || {})])].sort((a, b) => a.localeCompare(b, 'de'));
      const teacher = bt ? all.filter(p => pt[p] !== bt[p]) : [];
      const conflicts = bt ? teacher.filter(p => ft[p] !== bt[p] && ft[p] !== pt[p]) : [];
      const isProjFile = p => !!PROJECT_FILES[basename(p)];
      const choice = {}; // Pfad → 'mine' | 'theirs' (Projektdateien: 'merge')
      const icon = p => !bt ? '✎' : !bt[p] ? '＋' : !pt[p] ? '✕' : '✎', cls = p => !bt ? 'update' : !bt[p] ? 'create' : !pt[p] ? 'delete' : 'update';
      const rows = conflicts.filter(p => !isProjFile(p)).map(p => {
        choice[p] = 'mine';
        const sel = h('select', { class: 'wg-input gt-sync-sel', onChange: e => { choice[p] = e.target.value; } },
          h('option', { value: 'mine' }, 'meine Fassung behalten'), h('option', { value: 'theirs' }, 'Fassung der Lehrkraft übernehmen'));
        return h('div', { class: 'gt-change update gt-sync-conflict' }, h('span', { class: 'gt-change-ic' }, '⚠'), h('span', { class: 'gt-sync-path' }, p), sel);
      });
      for (const p of conflicts) if (isProjFile(p)) choice[p] = 'merge';
      const n = u.commits.length;
      const body = h('div', null,
        h('p', { class: 'wg-msg' }, `Deine Lehrkraft hat die Vorlage „${u.owner}/${u.repo}“ seit deiner Kopie ${n === 1 ? 'einmal' : n + (u.complete ? '' : '+') + '-mal'} ergänzt:`),
        h('div', { class: 'gt-changes' }, ...u.commits.slice(0, 8).map(c => h('div', { class: 'gt-change' }, h('span', { class: 'gt-change-ic' }, '•'), c.msg || '(ohne Beschreibung)', h('span', { class: 'wg-small' }, '  ' + [c.who, c.date ? relTime(c.date) : ''].filter(Boolean).join(' · ')))),
          n > 8 ? h('div', { class: 'wg-small' }, `… und ${n - 8} weitere`) : null),
        teacher.length ? h('div', null, h('div', { class: 'wg-label' }, 'Betroffene Dateien'),
          h('div', { class: 'gt-changes' }, ...teacher.slice(0, 20).map(p => h('div', { class: 'gt-change ' + cls(p) }, h('span', { class: 'gt-change-ic' }, icon(p)), p)), teacher.length > 20 ? h('div', { class: 'wg-small' }, `… und ${teacher.length - 20} weitere`) : null)) : null,
        rows.length ? h('div', null, h('div', { class: 'wg-label' }, 'Diese Dateien hast du auch geändert – welche Fassung soll gelten?'), h('div', { class: 'gt-changes' }, ...rows),
          h('p', { class: 'wg-small' }, 'Die andere Fassung geht nicht verloren: deine steht im Verlauf deines Repos, die der Lehrkraft in der Vorlage.')) : null,
        h('p', { class: 'wg-small' }, 'Deine übrigen Änderungen bleiben erhalten. Danach wird das Projekt neu vom Server geladen.'));
      const ok = await ui.dialog({ title: 'Updates der Lehrervorlage', width: '600px', body, buttons: [{ label: 'Abbrechen', cancel: true }, { label: '⬇ Updates übernehmen', primary: true, action: () => true }] });
      if (!ok) return;
      try { await this.doSyncUpstream(g, u, { pt, ft, bt, forkHead, conflicts, choice }); }
      catch (e) { this.busy(null); ui.alert('Aktualisieren nicht möglich', (e.message || String(e)) + '\n\nDein Repo ist unverändert.'); }
    },
    async doSyncUpstream(g, u, st) {
      const { pt, ft, bt, conflicts, choice } = st;
      const F = `/repos/${g.owner}/${g.repo}`;
      const commitOps = (ops, message) => ops.length ? this.client.post(`${F}/contents`, { branch: g.branch, message, files: ops }) : null;
      const curShas = async () => this.blobMap(g.owner, g.repo, (await this.client.get(`${F}/branches/${encodeURIComponent(g.branch)}`)).commit.id);
      // gewünschter Endstand der Konfliktdateien (b64 oder null = löschen)
      this.busy('Übernehme Updates …');
      const want = {}, mineB64 = {};
      for (const p of conflicts) {
        mineB64[p] = ft[p] ? await this.blobB64(g.owner, g.repo, ft[p]) : null;
        if (choice[p] === 'merge') want[p] = mergeProjectFile(ft[p] ? mineB64[p] : null, pt[p] ? await this.blobB64(u.owner, u.repo, pt[p]) : null, bt && bt[p] ? await this.blobB64(u.owner, u.repo, bt[p]) : null, p);
        else if (choice[p] === 'mine') want[p] = mineB64[p];
      }
      // 1) Konfliktdateien vorübergehend auf die Fassung der Lehrkraft setzen → Gitea kann ohne Konflikt zusammenführen
      let prepared = false;
      if (conflicts.length) {
        const ops = [];
        for (const p of conflicts) {
          if (pt[p]) { const content = await this.blobB64(u.owner, u.repo, pt[p]); ops.push(ft[p] ? { operation: 'update', path: p, sha: ft[p], content } : { operation: 'create', path: p, content }); }
          else if (ft[p]) ops.push({ operation: 'delete', path: p, sha: ft[p] });
        }
        await commitOps(ops, 'Vorbereitung: Updates der Lehrervorlage übernehmen'); prepared = true;
      }
      // 2) Vorlage zusammenführen (fast-forward oder Merge-Commit)
      let res;
      try { res = await this.client.post(`${F}/merge-upstream`, { branch: g.branch }); }
      catch (e) {
        if (prepared) { // Vorbereitung zurücknehmen
          try { const cur = await curShas(); const ops = []; for (const p of conflicts) { if (mineB64[p] !== null) ops.push(cur[p] ? { operation: 'update', path: p, sha: cur[p], content: mineB64[p] } : { operation: 'create', path: p, content: mineB64[p] }); else if (cur[p]) ops.push({ operation: 'delete', path: p, sha: cur[p] }); } await commitOps(ops, 'Vorbereitung zurückgenommen'); } catch (e2) { console.warn(e2); }
        }
        throw new GiteaError(e.status, e.status === 404 ? 'Diese Gitea-Version kann Forks noch nicht synchronisieren (nötig: Gitea 1.23 oder neuer).' : e.status === 403 ? e.message : 'Gitea konnte die Updates nicht automatisch zusammenführen (vermutlich wurden dieselben Stellen geändert). Bitte die Lehrkraft fragen.');
      }
      // 3) gewählte eigene Fassungen und zusammengeführte Projektdateien wiederherstellen
      const restore = conflicts.filter(p => choice[p] !== 'theirs');
      if (restore.length) {
        const cur = await curShas(); const ops = [];
        for (const p of restore) {
          const w = want[p];
          if (w !== null && w !== undefined) { if (!cur[p]) ops.push({ operation: 'create', path: p, content: w }); else if (pt[p] !== cur[p] || w !== (await this.blobB64(g.owner, g.repo, cur[p]))) ops.push({ operation: 'update', path: p, sha: cur[p], content: w }); }
          else if (cur[p]) ops.push({ operation: 'delete', path: p, sha: cur[p] });
        }
        const names = restore.filter(p => !PROJECT_FILES[basename(p)]).map(basename).join(', ');
        await commitOps(ops, names ? 'Eigene Fassung beibehalten: ' + names : 'Projektdatei mit der Vorlage zusammengeführt');
      }
      this.busy(null);
      this.upstream = null; this.upstreamCheck = null;
      await this.discardAndReload(true);
      ui.toast(res && res.merge_type === 'up-to-date' ? 'Schon auf dem Stand der Vorlage' : `Updates der Vorlage übernommen ✓ (${u.commits.length})`);
    },

    // ---------- Schutz vor Datenverlust
    /** Rückgabe true = es darf weitergehen (übertragen oder verworfen), false = abbrechen */
    async guard(what) {
      const g = this.g; if (!g) return true;
      await this.app.saveProject();
      const n = this.countChanges(); if (!n) return true;
      if (g.readOnly) return ui.confirm('Änderungen gehen verloren', `Dieses Repo ist schreibgeschützt. Deine ${n} Änderung(en) können nicht übertragen werden und gehen verloren.`, 'Trotzdem ' + what);
      const r = await ui.dialog({
        title: 'Änderungen noch nicht übertragen', width: '500px',
        body: h('div', { class: 'wg-msg' }, h('p', null, `Du hast ${n} Änderung(en) in „${this.app.project.name}“, die noch nicht an Gitea übertragen wurden.`), h('p', null, 'Ohne Commit + Push gehen sie verloren.')),
        buttons: [{ label: 'Abbrechen', cancel: true }, { label: 'Verwerfen und ' + what }, { label: 'Commit + Push und ' + what, primary: true }],
      });
      if (r === null) return false;
      if (r.startsWith('Verwerfen')) return true;
      return this.commitAndPush();
    },
    async handleNewSession() {
      const g = this.g; if (!g) return;
      const n = this.countChanges();
      if (n && !g.readOnly) {
        const r = await ui.dialog({
          title: 'Nicht übertragene Änderungen', width: '520px',
          body: h('div', { class: 'wg-msg' }, h('p', null, `In der letzten Sitzung wurden ${n} Änderung(en) an „${this.app.project.name}“ (${g.fullName}) nicht an Gitea übertragen.`), h('p', null, 'Jetzt übertragen oder verwerfen? Beim Verwerfen wird der aktuelle Stand vom Server geladen.')),
          buttons: [{ label: 'Verwerfen' }, { label: 'Jetzt Commit + Push', primary: true }],
        });
        if (r === 'Jetzt Commit + Push') { if (await this.commitAndPush()) { await this.discardAndReload(true).catch(() => { }); } return; }
        try { await this.discardAndReload(true); } catch (e) { ui.alert('Gitea', e.message); }
        return;
      }
      // neue Sitzung ohne Änderungen: frisch vom Server klonen
      try {
        if (!this.loggedIn()) { this.staleNote = 'Stand vom ' + new Date(g.loadedAt).toLocaleString('de-DE') + ' – zum Aktualisieren anmelden'; this.renderPanel(); return; }
        await this.discardAndReload(true);
      } catch (e) { this.staleNote = 'Nicht aktualisiert: ' + e.message; this.renderPanel(); }
    },

    // ---------- Commit + Push
    async commitAndPush() {
      const g = this.g; if (!g) return false;
      if (g.readOnly) { ui.alert('Schreibgeschützt', 'In dieses Repo kannst du keine Änderungen übertragen.'); return false; }
      await this.app.saveProject();
      let changes = computeChanges(this.app.project, g);
      if (!changes.length) { ui.toast('Keine Änderungen – nichts zu übertragen'); return true; }
      try { if (!(await this.ensureLogin())) return false; } catch (e) { ui.alert('Gitea', e.message); return false; }
      const rel = p => g.folder && p.startsWith(g.folder + '/') ? p.slice(g.folder.length + 1) : p;
      const icon = { create: '＋', update: '✎', delete: '✕' }, word = { create: 'neu', update: 'geändert', delete: 'gelöscht' };
      const msgInp = h('input', { class: 'wg-input', type: 'text', maxlength: '200', placeholder: 'z. B. Methode berechneFlaeche ergänzt' });
      const err = h('div', { class: 'wg-error-text' });
      const counts = ['create', 'update', 'delete'].map(o => [o, changes.filter(c => c.op === o).length]).filter(x => x[1]).map(([o, n]) => `${n} ${word[o]}`).join(', ');
      const msg = await ui.dialog({
        title: 'Commit + Push', width: '520px',
        body: h('div', null,
          h('div', { class: 'gt-commit-to' }, `→ ${g.fullName} · ${g.branch}${g.folder ? ' · ' + g.folder : ''}`),
          h('div', { class: 'gt-changes' }, h('div', { class: 'gt-changes-sum' }, counts), ...changes.map(c => h('div', { class: 'gt-change ' + c.op }, h('span', { class: 'gt-change-ic' }, icon[c.op]), rel(c.path)))),
          h('label', { class: 'wg-label' }, 'Kurzbeschreibung deiner Änderungen in dieser Sitzung'), msgInp, err),
        buttons: [{ label: 'Abbrechen', cancel: true }, { label: '⬆ Commit + Push', primary: true, action: () => { const v = msgInp.value.trim(); if (v.length < 3) { err.textContent = 'Bitte kurz beschreiben, was du geändert hast.'; return false; } return v; } }],
      });
      if (!msg) return false;
      try {
        this.busy('Übertrage …');
        let head = null;
        const br = await this.client.get(`/repos/${g.owner}/${g.repo}/branches/${encodeURIComponent(g.branch)}`);
        if (br.user_can_push === false) { this.busy(null); g.readOnly = true; this.updateDirty(); ui.alert('Schreibgeschützt', `Der Branch „${g.branch}“ ist geschützt – Übertragen nicht möglich.`); return false; }
        let blobs = g.blobs, overwrite = false;
        // aktuellen Server-Stand immer lesen: create/update/delete richten sich nach den Dateien, die dort wirklich liegen
        // (sonst z. B. „create“ für eine Datei, die schon existiert, aber beim Laden nicht übernommen wurde → 422)
        const headTree = await this.client.tree(g.owner, g.repo, br.commit.id);
        const serverSha = {}; for (const e of headTree) if (e.type === 'blob') serverSha[e.path] = e.sha;
        if (br.commit.id !== g.baseCommit) {
          const tree = headTree;
          const remote = folderBlobs(tree, g.folder);
          // Projektdatei (Layout) auf dem Server geändert: kein Konflikt – bleibt die eigene unverändert, gilt die vom Server
          const changed = [...new Set([...Object.keys(remote), ...Object.keys(g.blobs)])].filter(p => remote[p] !== g.blobs[p] && !projKind(g, p));
          head = { commit: br.commit.id, tree };
          if (changed.length) {
            this.busy(null);
            const choice = await this.conflictDialog(changed.map(rel));
            if (choice === 'discard') { await this.discardAndReload(true); return false; }
            if (choice !== 'overwrite') return false;
            overwrite = true; this.busy('Übertrage …');
          }
          blobs = remote;
        }
        // Operationen bezogen auf den aktuellen Server-Stand
        const cur = serialize(this.app.project, g); const ops = [];
        for (const [p, v] of cur) {
          const mine = g.snap[p] !== fpOf(v); const remoteChanged = overwrite && blobs[p] !== g.blobs[p];
          if (!mine && !remoteChanged) continue;
          const content = v.text !== undefined ? bytesToB64(encodeText(v.text, this.app.project.props['project.charset'])) : v.b64;
          const sha = serverSha[p];
          ops.push(sha ? { operation: 'update', path: p, sha, content } : { operation: 'create', path: p, content });
        }
        for (const p of Object.keys(g.snap)) if (!cur.has(p) && serverSha[p]) ops.push({ operation: 'delete', path: p, sha: serverSha[p] });
        if (!ops.length) { this.busy(null); g.baseCommit = br.commit.id; g.blobs = folderBlobs(headTree, g.folder); g.snap = snapshot(this.app.project, g); await this.app.saveProject(); this.updateDirty(); ui.toast('Nichts zu übertragen'); return true; }
        const res = await this.client.post(`/repos/${g.owner}/${g.repo}/contents`, { branch: g.branch, message: msg, files: ops });
        const newCommit = res && res.commit && res.commit.sha;
        // neuen Basis-Stand übernehmen
        const tree = await this.client.tree(g.owner, g.repo, newCommit || g.branch);
        g.baseCommit = newCommit || (await this.client.get(`/repos/${g.owner}/${g.repo}/branches/${encodeURIComponent(g.branch)}`)).commit.id;
        g.blobs = folderBlobs(tree, g.folder);
        g.snap = snapshot(this.app.project, g);
        g.loadedAt = Date.now();
        await this.app.saveProject();
        this.busy(null);
        this.updateDirty(); this.loadHistory();
        ui.toast(`Übertragen ✓ (${String(g.baseCommit).slice(0, 8)})`);
        return true;
      } catch (e) {
        this.busy(null);
        if (e.status === 409) { await ui.alert('Konflikt', 'Der Stand auf dem Server hat sich während des Übertragens geändert. Bitte noch einmal „Commit + Push“ wählen.'); return false; }
        if (e.status === 422) { await ui.alert('Übertragen nicht möglich', 'Gitea hat die Änderungen abgelehnt:\n' + (e.message || '').replace(/^Gitea-Fehler 422:\s*/, '') + '\n\nDeine Änderungen sind noch im Browser gespeichert.'); return false; }
        await ui.alert('Übertragen fehlgeschlagen', (e.message || String(e)) + '\n\nDeine Änderungen sind noch im Browser gespeichert.');
        return false;
      }
    },
    async conflictDialog(files) {
      const r = await ui.dialog({
        title: 'Konflikt: Projekt auf dem Server geändert', width: '540px',
        body: h('div', { class: 'wg-msg' },
          h('p', null, 'Seit du das Projekt geladen hast, wurde es auf dem Server verändert (z. B. von einem anderen Gerät aus). Betroffen:'),
          h('div', { class: 'gt-changes' }, ...files.slice(0, 12).map(f => h('div', { class: 'gt-change update' }, h('span', { class: 'gt-change-ic' }, '⚠'), f)), files.length > 12 ? h('div', null, `… und ${files.length - 12} weitere`) : null),
          h('p', null, h('b', null, 'Überschreiben'), ': Deine Fassung wird übertragen; die Änderungen vom Server an diesen Dateien gehen verloren.'),
          h('p', null, h('b', null, 'Eigene Änderungen verwerfen'), ': Der Stand vom Server wird geladen; deine Änderungen gehen verloren.')),
        buttons: [{ label: 'Abbrechen', cancel: true }, { label: 'Eigene Änderungen verwerfen', action: () => 'discard' }, { label: 'Überschreiben', primary: true, action: () => 'overwrite' }],
      });
      return r;
    },

    // ---------- Verlauf
    async loadHistory() {
      const g = this.g; if (!g || !this.loggedIn()) { this.history = []; this.renderPanel(); return; }
      const key = g.owner + '/' + g.repo + ':' + g.folder + ':' + g.baseCommit;
      if (this.historyKey === key && this.history.length) return;
      this.historyKey = key;
      try {
        const q = new URLSearchParams({ sha: g.branch, limit: '12', stat: 'false', verification: 'false', files: 'false' }); if (g.folder) q.set('path', g.folder);
        const list = await this.client.get(`/repos/${g.owner}/${g.repo}/commits?${q}`);
        this.history = (list || []).map(c => ({ sha: c.sha, url: c.html_url, msg: (c.commit && c.commit.message || '').split('\n')[0], full: c.commit && c.commit.message, author: (c.author && c.author.login) || (c.commit && c.commit.author && c.commit.author.name) || '', date: c.commit && c.commit.author && c.commit.author.date }));
      } catch (e) { this.history = []; this.historyError = e.message; }
      this.renderPanel();
    },

    // ---------- Repo-Browser (linke Spalte)
    renderPanel() {
      const app = this.app; if (!app || !app.setLeftPanel) return;
      const g = this.g;
      if (!g) { app.setLeftPanel(null); return; }
      const collapsed = !!LS.get(K_PANEL);
      const n = this.changes.length;
      if (collapsed) {
        const strip = h('div', { class: 'gt-panel collapsed' },
          h('button', { class: 'gt-icon', title: 'Repo-Browser ausklappen', onClick: () => { LS.set(K_PANEL, false); this.renderPanel(); } }, '»'),
          h('div', { class: 'gt-vert', title: g.fullName }, '⑂ ' + g.repo),
          !g.readOnly ? h('button', { class: 'gt-icon' + (n ? ' dirty' : ''), title: n ? `${n} Änderung(en) – Commit + Push` : 'Commit + Push', onClick: () => this.commitAndPush() }, '⬆') : null);
        app.setLeftPanel(strip, 38); return;
      }
      const rel = p => g.folder && p.startsWith(g.folder + '/') ? p.slice(g.folder.length + 1) : p;
      const panel = h('div', { class: 'gt-panel' },
        h('div', { class: 'gt-head' }, h('span', null, 'Repository'), h('span', { class: 'wg-spacer' }), h('button', { class: 'gt-icon', title: 'Einklappen', onClick: () => { LS.set(K_PANEL, true); this.renderPanel(); } }, '«')),
        h('div', { class: 'gt-section gt-repoinfo' },
          h('a', { class: 'gt-reponame', href: g.htmlUrl, target: '_blank', rel: 'noopener', title: 'In Gitea öffnen' }, g.fullName),
          h('div', { class: 'gt-status ' + (g.readOnly ? 'ro' : 'rw') }, g.readOnly ? '🔒 nur ansehen' : '✎ beschreibbar', ' · ', g.branch),
          g.fork ? h('div', { class: 'gt-fork' }, h('a', { href: (g.url || '') + '/' + g.fork, target: '_blank', rel: 'noopener', title: 'Fork von ' + g.fork + ' – Ursprungsrepo in Gitea öffnen' }, forkLabel(g.repo, g.fork))) : null,
          this.staleNote ? h('div', { class: 'gt-stale' }, this.staleNote) : null,
          !g.readOnly ? h('button', { class: 'wg-btn primary wide gt-push' + (n ? ' dirty' : ''), onClick: () => this.commitAndPush() }, '⬆ Commit + Push', n ? h('span', { class: 'gt-count' }, String(n)) : null) : null,
          n ? h('div', { class: 'gt-changes small' }, ...this.changes.slice(0, 8).map(c => h('div', { class: 'gt-change ' + c.op }, h('span', { class: 'gt-change-ic' }, { create: '＋', update: '✎', delete: '✕' }[c.op]), rel(c.path))), n > 8 ? h('div', { class: 'gt-more' }, `… ${n - 8} weitere`) : null)
            : h('div', { class: 'gt-clean' }, '✓ alles übertragen')),
        h('div', { class: 'gt-section-title' }, 'Projekte im Repo'),
        h('div', { class: 'gt-section gt-projects' }, ...g.projects.map(p => {
          const other = p.kind !== app.appKind, cur = p.folder === g.folder;
          return h('div', { class: 'gt-pitem' + (cur ? ' current' : '') + (other ? ' other' : ''), title: other ? (p.kind === 'greenfoot' ? 'Greenfoot-Szenario – in W9K Worlds öffnen' : 'BlueJ-Projekt – in W9K Classes öffnen') : cur ? 'Geöffnet' : 'Dieses Projekt öffnen', onClick: () => { if (!cur) this.switchProject(p.folder); } },
            h('span', { class: 'gt-pic' }, cur ? '▶' : other ? '○' : '📁'), h('span', { class: 'gt-pname' }, p.folder || g.repo), cur && n ? h('span', { class: 'gt-dot', title: n + ' Änderung(en)' }, '● ' + n) : null,
            !g.readOnly && p.folder ? h('button', { class: 'gt-icon gt-pmenu', title: 'Umbenennen, löschen …', onClick: e => { e.stopPropagation(); this.projectItemMenu(p, e.currentTarget); } }, '⋯') : null);
        }),
          !g.readOnly ? h('button', { class: 'gt-newproj', title: 'Neues ' + (app.appKind === 'bluej' ? 'BlueJ-Projekt' : 'Greenfoot-Szenario') + ' als eigenen Ordner in diesem Repo anlegen', onClick: () => this.newProjectInRepo() }, '＋ Neues ' + app.labels.project + '…') : null),
        h('div', { class: 'gt-section-title' }, 'Verlauf' + (g.folder ? ' – ' + basename(g.folder) : '')),
        h('div', { class: 'gt-section gt-history' },
          !this.loggedIn() ? h('div', { class: 'gt-more' }, 'Zum Anzeigen anmelden.') : !this.history.length ? h('div', { class: 'gt-more' }, this.historyError || 'Noch keine Commits.') : null,
          ...this.history.map(c => h('a', { class: 'gt-commit', href: c.url, target: '_blank', rel: 'noopener', title: `${c.full || c.msg}\n${c.author} · ${c.date ? new Date(c.date).toLocaleString('de-DE') : ''}\n${c.sha.slice(0, 10)}` },
            h('span', { class: 'gt-cdate' }, c.date ? shortDate(c.date) : ''), h('span', { class: 'gt-cmsg' }, c.msg))),
          this.history.length ? h('a', { class: 'gt-more gt-alllink', href: `${g.htmlUrl}/commits/branch/${encodeURIComponent(g.branch)}${g.folder ? '/' + g.folder.split('/').map(encodeURIComponent).join('/') : ''}`, target: '_blank', rel: 'noopener' }, 'Alle Commits in Gitea ↗') : null),
        h('span', { class: 'wg-spacer' }),
        h('div', { class: 'gt-foot' },
          h('button', { class: 'wg-btn small', title: 'Eigene Änderungen verwerfen und den aktuellen Stand vom Server laden', onClick: () => this.discardAndReload() }, '↻ Vom Server laden'),
          h('button', { class: 'wg-btn small', title: 'Repo schließen (der temporäre Klon wird gelöscht)', onClick: () => this.closeRepo() }, 'Repo schließen')));
      app.setLeftPanel(panel, 250);
    },

    // ---------- Fortschritt
    busy(text) {
      if (!text) { if (this.busyEl) { this.busyEl.remove(); this.busyEl = null; } return; }
      if (!this.busyEl) { this.busyEl = h('div', { class: 'gt-busy' }, h('div', { class: 'gt-spinner' }), h('span', null, '')); document.body.appendChild(this.busyEl); }
      this.busyEl.lastChild.textContent = text;
    },
  };

  // für Tests/Fehlersuche
  plugin._internals = { GiteaClient, detectProjects, projectEntries, serialize, computeChanges, snapshot, encodeText, fp };
  WG.plugins.register(plugin);
})();
