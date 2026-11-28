/* W9K Worlds – Projektmodell, Greenfoot-ZIP-Import/-Export, IndexedDB-Speicherung */
(function () {
  'use strict';
  window.WG = window.WG || {};

  const IMG_RE = /\.(png|jpe?g|gif|bmp|webp)$/i, SND_RE = /\.(wav|mp3|ogg|m4a|aiff?|flac)$/i;
  const TEXT_RE = /\.(txt|md|markdown|org|csv|json|xml|properties|html?|css|js)$/i;
  /** Dateien, die BlueJ/Greenfoot selbst erzeugen und die beim Import/Export bewusst nicht mitgenommen werden */
  const SKIP_RE = /(^|\/)(__MACOSX|\.[^/]*)(\/|$)|\.(class|ctxt)$|~$/;
  /** Block mit eingebetteten Arbeitsblatt-Eingaben (nur im ZIP-Download, siehe WG.worksheet.zipText) – beim Import wieder entfernen */
  const INPUTS_BEGIN = '<!--WG-EINGABEN-->', INPUTS_END = '<!--/WG-EINGABEN-->';
  const stripInputs = t => String(t).replace(/<!--WG-EINGABEN-->[\s\S]*?<!--\/WG-EINGABEN-->/g, '');
  const isHtml = n => /\.x?html?$/i.test(n);
  const mimeOf = n => ({ pdf: 'application/pdf', md: 'text/markdown', org: 'text/plain', txt: 'text/plain', html: 'text/html', htm: 'text/html', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', odt: 'application/vnd.oasis.opendocument.text', jar: 'application/java-archive', zip: 'application/zip', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', webp: 'image/webp', wav: 'audio/wav', mp3: 'audio/mpeg', ogg: 'audio/ogg', m4a: 'audio/mp4', aif: 'audio/aiff', aiff: 'audio/aiff', flac: 'audio/flac' })[n.split('.').pop().toLowerCase()] || 'application/octet-stream';

  function parseProps(text) {
    const props = {};
    for (let line of (text || '').split(/\r?\n/)) {
      if (!line.trim() || line.startsWith('#') || line.startsWith('!')) continue;
      const m = /^([^=:]+?)\s*[=:]\s*(.*)$/.exec(line);
      if (!m) continue;
      props[m[1].trim()] = m[2].replace(/\\(.)/g, (x, c) => c === 'n' ? '\n' : c === 't' ? '\t' : c);
    }
    return props;
  }
  function writeProps(props, header) {
    const esc = v => String(v).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([ :=#!])/g, (m, c) => c === ' ' ? '\\ ' : '\\' + c);
    return (header || '#Greenfoot project file\n#W9K Worlds\n') + Object.keys(props).sort().map(k => k + '=' + esc(props[k]).replace(/\\ /g, ' ').replace(/^\\ /, '\\ ')).join('\n') + '\n';
  }

  class Project {
    constructor(data) {
      data = data || {};
      this.id = data.id || ('p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
      this.name = data.name || 'Neues Szenario';
      this.files = data.files || {};     // Name.java -> source
      this.images = data.images || {};   // name -> dataURL
      this.sounds = data.sounds || {};   // name -> dataURL
      this.props = data.props || {};     // project.greenfoot
      this.readme = data.readme || '';
      this.modified = data.modified || Date.now();
      this.kind = data.kind || 'greenfoot'; // 'greenfoot' | 'bluej'
      this.texts = data.texts || {};        // weitere Textdateien (BlueJ: Textdatei-Targets)
      this.ext = data.ext || {};            // Daten von Erweiterungen (z. B. Gitea: Repo, Ordner, Basis-Stand)
      this.assets = data.assets || {};      // alle übrigen Dateien (PDF, .org, doc/, Unterpakete, +libs …): relativer Pfad -> dataURL (byte-genau)
      this.readmeName = data.readmeName || 'README.TXT';
    }
    toJSON() { return { id: this.id, name: this.name, kind: this.kind, files: this.files, images: this.images, sounds: this.sounds, props: this.props, readme: this.readme, readmeName: this.readmeName, texts: this.texts, assets: this.assets, ext: this.ext, modified: this.modified }; }
    /** Datei des Projekts als Blob (Assets, Texte, Bilder) – für Betrachter und Download */
    fileBlob(path) {
      if (this.assets[path]) return dataUrlToBlob(this.assets[path]);
      if (this.texts[path] !== undefined) return new Blob([this.texts[path]], { type: (mimeOf(path) || 'text/plain') + ';charset=utf-8' });
      if (path === this.readmeName) return new Blob([this.readme || ''], { type: 'text/plain;charset=utf-8' });
      if (this.images[path]) return dataUrlToBlob(this.images[path]);
      if (path.startsWith('images/') && this.images[path.slice(7)]) return dataUrlToBlob(this.images[path.slice(7)]);
      if (path.startsWith('sounds/') && this.sounds[path.slice(7)]) return dataUrlToBlob(this.sounds[path.slice(7)]);
      return null;
    }
    /** alle Dateien außer Quelltexten: [{path, kind: 'asset'|'text'|'image'|'sound'|'readme', size}] */
    listFiles() {
      const b64size = u => Math.floor(((String(u).split(',')[1] || '').length) * 3 / 4);
      const out = [];
      out.push({ path: this.readmeName, kind: 'readme', size: (this.readme || '').length });
      for (const [n, t] of Object.entries(this.texts || {})) out.push({ path: n, kind: 'text', size: t.length });
      for (const [n, u] of Object.entries(this.assets || {})) out.push({ path: n, kind: 'asset', size: b64size(u) });
      for (const [n, u] of Object.entries(this.images || {})) out.push({ path: (this.kind === 'greenfoot' ? 'images/' : '') + n, kind: 'image', size: b64size(u), name: n });
      for (const [n, u] of Object.entries(this.sounds || {})) out.push({ path: 'sounds/' + n, kind: 'sound', size: b64size(u), name: n });
      return out.sort((a, b) => a.path.localeCompare(b.path, 'de'));
    }
    classNames() { return Object.keys(this.files).filter(f => f.endsWith('.java')).map(f => f.slice(0, -5)); }
    classImage(cls) { return this.props['class.' + cls + '.image'] || null; }
    setClassImage(cls, file) { if (file) this.props['class.' + cls + '.image'] = file; else delete this.props['class.' + cls + '.image']; }
    removeClass(cls) { delete this.files[cls + '.java']; for (const k of Object.keys(this.props)) if (k.startsWith('class.' + cls + '.') || (k.startsWith('target') && this.props[k] === cls)) delete this.props[k]; }
    static fromBundled(sc) {
      const p = new Project({ name: sc.name, kind: sc.kind || 'greenfoot', files: Object.assign({}, sc.files), images: Object.assign({}, sc.images), sounds: Object.assign({}, sc.sounds), props: parseProps(sc.project || ''), readme: sc.readme || '', readmeName: sc.readmeName, texts: Object.assign({}, sc.texts || {}), assets: Object.assign({}, sc.assets || {}) });
      p.bundledId = sc.id;
      return p;
    }

    // ---------- ZIP import ----------
    static async fromZip(arrayBuffer, fallbackName) {
      const zip = await JSZip.loadAsync(arrayBuffer);
      const paths = Object.keys(zip.files).filter(p => !zip.files[p].dir && !SKIP_RE.test(p));
      // find project root = directory containing project.greenfoot (or most .java files)
      let root = null;
      // Projektdatei mit der geringsten Ordnertiefe (Unterpakete haben eigene package.bluej)
      const top = name => paths.filter(p => p === name || p.endsWith('/' + name)).sort((a, b) => a.split('/').length - b.split('/').length || a.length - b.length)[0];
      let pg = top('project.greenfoot'); let pgName = 'project.greenfoot';
      if (!pg) { pg = top('package.bluej'); pgName = 'package.bluej'; }
      if (!pg) { pg = top('bluej.pkg'); pgName = 'bluej.pkg'; }
      if (pg) root = pg.slice(0, pg.length - pgName.length);
      else { const javas = paths.filter(p => p.endsWith('.java')); if (!javas.length) throw new Error('Die ZIP-Datei enthält kein Greenfoot-/BlueJ-Projekt (keine .java-Dateien gefunden).'); const dirs = javas.map(p => p.slice(0, p.lastIndexOf('/') + 1)); root = dirs.sort((a, b) => dirs.filter(d => d === a).length - dirs.filter(d => d === b).length).pop(); }
      const p = new Project({ name: (root.replace(/\/$/, '').split('/').pop() || fallbackName || 'Projekt').replace(/\.(zip|gfar|jar)$/i, '').replace(/-\d{4}-\d{2}-\d{2}-\d{2}-\d{2}$/, ''), kind: pgName === 'project.greenfoot' ? 'greenfoot' : 'bluej' });
      // Zeichensatz der Quelltexte aus project.greenfoot (Greenfoot speichert z. B. x-MacRoman oder ISO-8859-1)
      let charset = 'utf-8';
      if (pg) { try { const props = parseProps(await zip.files[pg].async('string')); const cs = (props['project.charset'] || '').toLowerCase(); if (cs && cs !== 'utf-8' && cs !== 'utf8') charset = ({ 'x-macroman': 'macintosh', 'macroman': 'macintosh' })[cs] || cs; } catch (e) { } }
      const decodeText = async f => { const bytes = await f.async('uint8array'); try { return new TextDecoder(charset, { fatal: charset === 'utf-8' }).decode(bytes); } catch (e) { try { return new TextDecoder('windows-1252').decode(bytes); } catch (e2) { return new TextDecoder().decode(bytes); } } };
      // README: README.TXT hat Vorrang (so liest es BlueJ); der Dateiname bleibt beim Export erhalten
      const rels = paths.filter(x => x.startsWith(root)).map(x => x.slice(root.length));
      const readmeRel = rels.find(r => /^readme\.txt$/i.test(r)) || rels.find(r => /^readme(\.[^/]*)?$/i.test(r) && TEXT_RE.test(r + (r.includes('.') ? '' : '.txt'))) || null;
      if (readmeRel) p.readmeName = readmeRel;
      for (const path of paths) {
        if (!path.startsWith(root)) continue;
        const rel = path.slice(root.length);
        const f = zip.files[path];
        const asAsset = async () => {
          if (isHtml(rel)) { const s = await decodeText(f); if (s.includes(INPUTS_BEGIN)) { p.assets[rel] = 'data:' + mimeOf(rel) + ';base64,' + utf8ToB64(stripInputs(s)); return; } }
          p.assets[rel] = 'data:' + mimeOf(rel) + ';base64,' + await f.async('base64');
        };
        if (!rel.includes('/')) {
          if (rel.endsWith('.java')) p.files[rel] = await decodeText(f);
          else if (rel === 'project.greenfoot' || rel === 'package.bluej' || rel === 'bluej.pkg') p.props = parseProps(await f.async('string'));
          else if (rel === readmeRel) p.readme = await decodeText(f);
          else if (TEXT_RE.test(rel)) { const s = await decodeText(f); p.texts[rel] = isHtml(rel) ? stripInputs(s) : s; }
          else if (IMG_RE.test(rel)) p.images[rel] = 'data:' + mimeOf(rel) + ';base64,' + await f.async('base64'); // Bilder im Projektordner (BlueJ: new ImageIcon("bild.png"))
          else await asAsset(); // PDF, Word, Jar … unverändert behalten
        } else if (rel.startsWith('images/') && IMG_RE.test(rel) && rel.split('/').length === 2) {
          p.images[rel.slice(7)] = 'data:' + mimeOf(rel) + ';base64,' + await f.async('base64');
        } else if (rel.startsWith('sounds/') && SND_RE.test(rel) && rel.split('/').length === 2) {
          p.sounds[rel.slice(7)] = 'data:' + mimeOf(rel) + ';base64,' + await f.async('base64');
        } else await asAsset(); // Unterordner (doc/, Arbeitsblaetter/, Unterpakete, +libs …) verlustfrei mitnehmen
      }
      if (!Object.keys(p.files).length && !pg) throw new Error('Keine Java-Dateien im Szenario gefunden.'); // mit Projektdatei ist auch ein leeres Projekt gültig
      // charset: Greenfoot stores sources in platform charset; we assume UTF-8. Fix common mojibake for x-MacRoman/ISO-8859-1 is not attempted.
      return p;
    }
    // ---------- ZIP export ----------
    /** opts.transformText(pfad, text) → text: z. B. Arbeitsblatt-Eingaben in HTML-Dateien einbetten (nur beim ZIP-Download) */
    async toZipBlob(opts) {
      const tx = (opts && opts.transformText) || ((n, t) => t);
      const zip = new JSZip();
      const folder = zip.folder(this.name.replace(/[\\/:*?"<>|]/g, '_'));
      for (const [n, src] of Object.entries(this.files)) folder.file(n, src);
      const props = Object.assign({}, this.props);
      props['project.charset'] = 'UTF-8';
      if (this.kind === 'bluej') { folder.file('package.bluej', writeProps(props, '#BlueJ package file\n#W9K Classes\n')); }
      else { props['version'] = props['version'] || '3.9.0'; folder.file('project.greenfoot', writeProps(props)); }
      for (const [n, t] of Object.entries(this.texts || {})) folder.file(n, tx(n, t));
      folder.file(this.readmeName || 'README.TXT', this.readme || ('PROJEKTNAME: ' + this.name + '\nAUTOR/IN:\nERSTELLT MIT: ' + (this.kind === 'bluej' ? 'W9K Classes' : 'W9K Worlds') + '\n'));
      for (const [n, url] of Object.entries(this.assets || {})) {
        if (isHtml(n) && opts && opts.transformText) { const t = b64ToUtf8(String(url).split(',')[1] || ''); const u = tx(n, t); if (u !== t) { folder.file(n, u); continue; } }
        folder.file(n, String(url).split(',')[1] || '', { base64: true });
      }
      const img = folder.folder('images'), snd = folder.folder('sounds');
      for (const [n, url] of Object.entries(this.images)) (this.kind === 'bluej' ? folder : img).file(n, url.split(',')[1], { base64: true });
      for (const [n, url] of Object.entries(this.sounds)) snd.file(n, url.split(',')[1], { base64: true });
      return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
    }
  }
  function dataUrlToBlob(url) {
    const m = /^data:([^;,]*)(;base64)?,(.*)$/s.exec(String(url)); if (!m) return null;
    if (!m[2]) return new Blob([decodeURIComponent(m[3])], { type: m[1] });
    const bin = atob(m[3]); const a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    return new Blob([a], { type: m[1] || 'application/octet-stream' });
  }
  Project.parseProps = parseProps; Project.writeProps = writeProps;
  function utf8ToB64(s) { const u = new TextEncoder().encode(s); let b = ''; for (let i = 0; i < u.length; i += 0x8000) b += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(b); }
  function b64ToUtf8(b64) { const b = atob(b64), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new TextDecoder().decode(u); }
  Project.INPUTS_BEGIN = INPUTS_BEGIN; Project.INPUTS_END = INPUTS_END; Project.stripInputs = stripInputs;
  Project.IMG_RE = IMG_RE; Project.SND_RE = SND_RE; Project.TEXT_RE = TEXT_RE; Project.SKIP_RE = SKIP_RE; Project.mimeOf = mimeOf; Project.dataUrlToBlob = dataUrlToBlob;
  WG.Project = Project;

  // ---------- IndexedDB storage ----------
  const DB_NAME = 'webgreenfoot', STORE = 'projects', META = 'meta';
  function openDb() {
    return new Promise((res, rej) => {
      const r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = () => { const db = r.result; if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' }); if (!db.objectStoreNames.contains(META)) db.createObjectStore(META); };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
  }
  const storage = {
    db: null,
    async init() { try { this.db = await openDb(); return true; } catch (e) { console.warn('IndexedDB nicht verfügbar', e); return false; } },
    tx(store, mode) { return this.db.transaction(store, mode).objectStore(store); },
    req(r) { return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); },
    async save(project) { if (!this.db) return; project.modified = Date.now(); await this.req(this.tx(STORE, 'readwrite').put(project.toJSON())); },
    async load(id) { if (!this.db) return null; const d = await this.req(this.tx(STORE, 'readonly').get(id)); return d ? new Project(d) : null; },
    async list(kind) { if (!this.db) return []; const all = await this.req(this.tx(STORE, 'readonly').getAll()); return all.filter(d => !kind || (d.kind || 'greenfoot') === kind).map(d => ({ id: d.id, name: d.name, kind: d.kind || 'greenfoot', modified: d.modified, classes: Object.keys(d.files || {}).length, ext: d.ext || {} })).sort((a, b) => b.modified - a.modified); },
    async remove(id) { if (!this.db) return; await this.req(this.tx(STORE, 'readwrite').delete(id)); },
    async getMeta(k) { if (!this.db) return null; return this.req(this.tx(META, 'readonly').get(k)); },
    async setMeta(k, v) { if (!this.db) return; await this.req(this.tx(META, 'readwrite').put(v, k)); },
  };
  WG.storage = storage;
})();
