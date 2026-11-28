/* W9K Worlds/W9K Classes – Arbeitsblätter (PDF, Markdown, Org) und Projektdateien.
 *
 * Verknüpfung (kompatibel mit Java-BlueJ): eine Zeile in README.TXT, z. B.
 *     ARBEITSBLATT: Aufgabe1.pdf          (auch WORKSHEET:, mehrere Zeilen möglich, auch https://-Links)
 * Ohne Zeile gilt eine einzelne Datei „Arbeitsblatt*.pdf/.md/.org“ im Projekt als Arbeitsblatt.
 * Anzeige: PDF mit PDF.js (lokal unter core/vendor/pdfjs, wird erst bei Bedarf geladen), Markdown und Org mit
 * eigenen kleinen Renderern (bereinigtes HTML), alles in einem verschiebbaren Fenster neben dem Code.
 */
(function () {
  'use strict';
  const { h } = WG.ui; const ui = WG.ui;
  const LINK_RE = /^[ \t]*(ARBEITSBLATT|ARBEITSBL(?:Ä|AE)TTER|WORKSHEETS?)[ \t]*:[ \t]*(.+?)[ \t]*$/gim;
  const WS_EXT = /\.(pdf|md|markdown|org)$/i;
  const VIEW_EXT = /\.(pdf|md|markdown|org|txt|html?|png|jpe?g|gif|svg|webp)$/i;
  const base = p => p.slice(p.lastIndexOf('/') + 1);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const isUrl = s => /^https?:\/\//i.test(s);
  /** Anzeigename im Menü: Datei → 📄 name, Link → 🌐 host/pfad */
  function linkLabel(t, plain) {
    if (!isUrl(t)) return (plain ? '' : '📄 ') + base(t);
    let s = t.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, ''); if (s.length > 48) s = s.slice(0, 45) + '…';
    return (plain ? '' : '🌐 ') + s;
  }

  // ------------------------------------------------------------------ Verknüpfungen
  function links(project) {
    const out = []; const text = (project && project.readme) || '';
    LINK_RE.lastIndex = 0; let m;
    while ((m = LINK_RE.exec(text))) out.push({ target: m[2].trim(), explicit: true });
    if (out.length) return out;
    const cands = (project ? project.listFiles() : []).filter(f => /^arbeitsbl(a|ä|ae)tt/i.test(base(f.path)) && WS_EXT.test(f.path));
    return cands.length === 1 ? [{ target: cands[0].path, explicit: false }] : [];
  }
  function addLink(project, target) {
    let t = project.readme || '';
    if (links(project).some(l => l.explicit && l.target === target)) return;
    const line = 'ARBEITSBLATT: ' + target;
    const lines = t.split('\n');
    let at = -1;
    for (let i = 0; i < lines.length; i++) { LINK_RE.lastIndex = 0; if (LINK_RE.test(lines[i])) at = i; }
    if (at < 0) at = lines.findIndex(l => /^\s*(PROJEKTBEZEICHNUNG|PROJEKTNAME|PROJECT TITLE)\s*:/i.test(l));
    if (!t.trim()) t = 'PROJEKTBEZEICHNUNG: ' + project.name + '\n' + line + '\n';
    else if (at >= 0) { lines.splice(at + 1, 0, line); t = lines.join('\n'); }
    else t = line + '\n' + t;
    project.readme = t;
  }
  function removeLink(project, target) {
    project.readme = (project.readme || '').split('\n').filter(l => { LINK_RE.lastIndex = 0; const m = LINK_RE.exec(l); return !(m && m[2].trim() === target); }).join('\n');
  }
  /** Projektpfad (case-insensitiv, mit/ohne „./“) auflösen */
  function resolve(project, target) {
    if (isUrl(target)) return { url: target };
    const t = target.replace(/^\.\//, '').replace(/\\/g, '/');
    const f = project.listFiles().find(x => x.path === t) || project.listFiles().find(x => x.path.toLowerCase() === t.toLowerCase());
    return f ? { path: f.path } : null;
  }

  // ------------------------------------------------------------------ Markdown
  function inline(s, ctx) {
    // Code-Spans zuerst schützen
    const codes = [];
    s = s.replace(/`([^`]+)`/g, (m, c) => { codes.push('<code>' + esc(c) + '</code>'); return '\u0000' + (codes.length - 1) + '\u0000'; });
    s = esc(s);
    // Ziel auch in spitzen Klammern (CommonMark, für Pfade mit Leerzeichen): ![Bild](<bilder/mein bild.png>)
    const T = '(?:&lt;([^&]+?)&gt;|([^)\\s]+))(?:\\s+&quot;[^&]*&quot;)?';
    s = s.replace(new RegExp('!\\[([^\\]]*)\\]\\(' + T + '\\)', 'g'), (m, alt, a, b) => ctx.img((a || b).replace(/&amp;/g, '&'), alt));
    s = s.replace(new RegExp('\\[([^\\]]+)\\]\\(' + T + '\\)', 'g'), (m, txt, a, b) => ctx.link((a || b).replace(/&amp;/g, '&'), txt));
    s = s.replace(/&lt;(https?:\/\/[^\s&]+)&gt;/g, (m, u) => ctx.link(u, esc(u)));
    s = s.replace(/\*\*([^*]+)\*\*|__([^_]+)__/g, (m, a, b) => '<strong>' + (a || b) + '</strong>');
    s = s.replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\w)/g, '$1<em>$2</em>').replace(/(^|[^_\w])_([^_\s][^_]*?)_(?!\w)/g, '$1<em>$2</em>');
    s = s.replace(/~~([^~]+)~~/g, '<del>$1</del>');
    return s.replace(/\u0000(\d+)\u0000/g, (m, i) => codes[+i]);
  }
  function markdown(src, ctx) {
    const lines = src.replace(/\r\n?/g, '\n').split('\n'); const out = []; let i = 0;
    const para = [];
    const flush = () => { if (para.length) { out.push('<p>' + inline(para.join(' '), ctx) + '</p>'); para.length = 0; } };
    while (i < lines.length) {
      const l = lines[i];
      let m;
      if ((m = /^\s*(```|~~~)\s*([\w+-]*)/.exec(l))) { flush(); const fence = m[1], lang = m[2]; const code = []; i++; while (i < lines.length && !lines[i].trim().startsWith(fence)) code.push(lines[i++]); i++; out.push(ctx.code(code.join('\n'), lang)); continue; }
      if (!l.trim()) { flush(); i++; continue; }
      if ((m = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(l))) { flush(); out.push(`<h${m[1].length}>${inline(m[2], ctx)}</h${m[1].length}>`); i++; continue; }
      if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) { flush(); out.push('<hr>'); i++; continue; }
      if (/^\s*>/.test(l)) { flush(); const q = []; while (i < lines.length && /^\s*>/.test(lines[i])) q.push(lines[i++].replace(/^\s*>\s?/, '')); out.push('<blockquote>' + markdown(q.join('\n'), ctx) + '</blockquote>'); continue; }
      if (/^\s*\|.*\|\s*$/.test(l) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
        flush(); const row = r => r.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
        const head = row(l); i += 2; const body = [];
        while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) body.push(row(lines[i++]));
        out.push('<table><thead><tr>' + head.map(c => '<th>' + inline(c, ctx) + '</th>').join('') + '</tr></thead><tbody>' + body.map(r => '<tr>' + r.map(c => '<td>' + inline(c, ctx) + '</td>').join('') + '</tr>').join('') + '</tbody></table>');
        continue;
      }
      if ((m = /^(\s*)([-*+]|\d+[.)])\s+/.exec(l))) { flush(); const r = list(lines, i, ctx); out.push(r.html); i = r.next; continue; }
      if (/^ {4,}\S/.test(l) && !para.length) { const code = []; while (i < lines.length && (/^ {4,}/.test(lines[i]) || !lines[i].trim())) code.push(lines[i++].slice(4)); out.push(ctx.code(code.join('\n').replace(/\n+$/, ''), 'java')); continue; }
      para.push(l.trim()); i++;
    }
    flush();
    return out.join('\n');
  }
  function list(lines, i, ctx, inl) {
    inl = inl || inline;
    const ind = /^(\s*)/.exec(lines[i])[1].length; const ordered = /^\s*\d/.test(lines[i]);
    const items = [];
    while (i < lines.length) {
      const l = lines[i]; const m = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(l);
      if (m && m[1].length === ind) { items.push([m[3]]); i++; continue; }
      if (m && m[1].length > ind) { const r = list(lines, i, ctx, inl); items[items.length - 1].push({ html: r.html }); i = r.next; continue; }
      if (l.trim() && /^\s+/.test(l) && items.length && !m) { items[items.length - 1][0] += ' ' + l.trim(); i++; continue; }
      break;
    }
    const li = it => {
      let first = it[0]; let cb = '';
      const c = /^\[([ xX])\]\s+(.*)$/.exec(first); if (c) { cb = `<input type="checkbox" disabled${c[1] !== ' ' ? ' checked' : ''}> `; first = c[2]; }
      return '<li>' + cb + inl(first, ctx) + it.slice(1).map(x => x.html).join('') + '</li>';
    };
    return { html: (ordered ? '<ol>' : '<ul>') + items.map(li).join('') + (ordered ? '</ol>' : '</ul>'), next: i };
  }

  // ------------------------------------------------------------------ Org-Mode (in der Schule übliche Teilmenge)
  function orgInline(s, ctx) {
    const codes = [];
    s = s.replace(/(^|[\s(])[=~]([^\s=~](?:[^=~]*[^\s=~])?)[=~](?=[\s.,;:!?)]|$)/g, (m, pre, c) => { codes.push('<code>' + esc(c) + '</code>'); return pre + '\u0000' + (codes.length - 1) + '\u0000'; });
    s = esc(s);
    s = s.replace(/\[\[([^\]]+)\](?:\[([^\]]+)\])?\]/g, (m, href, txt) => { href = href.replace(/&amp;/g, '&').replace(/^file:/, ''); return /\.(png|jpe?g|gif|svg|webp)$/i.test(href) && !txt ? ctx.img(href, '') : ctx.link(href, txt || esc(href)); });
    s = s.replace(/(^|[\s(])\*([^\s*](?:[^*]*[^\s*])?)\*(?=[\s.,;:!?)]|$)/g, '$1<strong>$2</strong>');
    s = s.replace(/(^|[\s(])\/([^\s/](?:[^/]*[^\s/])?)\/(?=[\s.,;:!?)]|$)/g, '$1<em>$2</em>');
    s = s.replace(/(^|[\s(])_([^\s_](?:[^_]*[^\s_])?)_(?=[\s.,;:!?)]|$)/g, '$1<u>$2</u>');
    s = s.replace(/(^|[\s(])\+([^\s+](?:[^+]*[^\s+])?)\+(?=[\s.,;:!?)]|$)/g, '$1<del>$2</del>');
    return s.replace(/\u0000(\d+)\u0000/g, (m, i) => codes[+i]);
  }
  function org(src, ctx) {
    const lines = src.replace(/\r\n?/g, '\n').split('\n'); const out = []; const para = []; let i = 0; let title = '', author = '', unsupported = false;
    const flush = () => { if (para.length) { out.push('<p>' + orgInline(para.join(' '), ctx) + '</p>'); para.length = 0; } };
    while (i < lines.length) {
      const l = lines[i]; let m;
      if ((m = /^#\+TITLE:\s*(.*)$/i.exec(l))) { title = m[1]; i++; continue; }
      if ((m = /^#\+AUTHOR:\s*(.*)$/i.exec(l))) { author = m[1]; i++; continue; }
      if ((m = /^\s*#\+BEGIN_(SRC|EXAMPLE|QUOTE|CENTER)\b\s*(\S*)/i.exec(l))) {
        flush(); const kind = m[1].toUpperCase(), lang = m[2]; const body = []; i++;
        while (i < lines.length && !new RegExp('^\\s*#\\+END_' + kind, 'i').test(lines[i])) body.push(lines[i++]); i++;
        if (kind === 'SRC' || kind === 'EXAMPLE') out.push(ctx.code(body.join('\n'), kind === 'SRC' ? lang : ''));
        else if (kind === 'QUOTE') out.push('<blockquote>' + org(body.join('\n'), ctx) + '</blockquote>');
        else out.push('<div style="text-align:center">' + org(body.join('\n'), ctx) + '</div>');
        continue;
      }
      if (/^\s*#\+/.test(l)) { if (/^\s*#\+(BEGIN_|INCLUDE|MACRO|CALL)/i.test(l)) unsupported = true; i++; continue; }
      if (/^\s*#(\s|$)/.test(l)) { i++; continue; } // Kommentarzeile
      if (/^\s*:PROPERTIES:\s*$/i.test(l)) { while (i < lines.length && !/^\s*:END:\s*$/i.test(lines[i])) i++; i++; continue; }
      if (!l.trim()) { flush(); i++; continue; }
      if ((m = /^(\*+)\s+(?:(TODO|DONE)\s+)?(.*?)(\s+:[\w:@]+:)?\s*$/.exec(l))) { flush(); const n = Math.min(6, m[1].length); out.push(`<h${n}>${m[2] ? `<span class="ws-todo ${m[2].toLowerCase()}">${m[2]}</span> ` : ''}${orgInline(m[3], ctx)}</h${n}>`); i++; continue; }
      if (/^\s*-{5,}\s*$/.test(l)) { flush(); out.push('<hr>'); i++; continue; }
      if (/^\s*\|/.test(l)) {
        flush(); const rows = []; let headEnd = -1;
        while (i < lines.length && /^\s*\|/.test(lines[i])) { if (/^\s*\|[-+]+\|?\s*$/.test(lines[i])) { if (headEnd < 0) headEnd = rows.length; } else rows.push(lines[i].trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim())); i++; }
        const cell = (c, t) => `<${t}>${orgInline(c, ctx)}</${t}>`;
        out.push('<table>' + (headEnd > 0 ? '<thead>' + rows.slice(0, headEnd).map(r => '<tr>' + r.map(c => cell(c, 'th')).join('') + '</tr>').join('') + '</thead>' : '') + '<tbody>' + rows.slice(Math.max(0, headEnd)).map(r => '<tr>' + r.map(c => cell(c, 'td')).join('') + '</tr>').join('') + '</tbody></table>');
        continue;
      }
      if (/^(\s*)([-+]|\d+[.)])\s+/.test(l) && !/^\s*\*/.test(l)) {
        flush();
        // Org-Listen auf Markdown-Listen abbilden (gleiche Struktur), Inhalte mit Org-Inline-Regeln
        const block = []; while (i < lines.length && (lines[i].trim() === '' ? false : /^(\s*)([-+]|\d+[.)])\s+|^\s+\S/.test(lines[i]))) block.push(lines[i++].replace(/^(\s*)\+(\s)/, '$1-$2'));
        out.push(list(block, 0, ctx, orgInline).html);
        continue;
      }
      para.push(l.trim()); i++;
    }
    flush();
    let head = '';
    if (title) head += '<h1 class="ws-title">' + orgInline(title, ctx) + '</h1>';
    if (author) head += '<p class="ws-author">' + esc(author) + '</p>';
    if (unsupported) head += '<p class="ws-note">Hinweis: Einige Org-Funktionen (Includes, Makros, Code-Ausführung) werden hier nicht dargestellt.</p>';
    return head + out.join('\n');
  }

  // ------------------------------------------------------------------ PDF.js (lokal, bei Bedarf)
  let pdfjsPromise = null;
  function loadPdfJs() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    if (pdfjsPromise) return pdfjsPromise;
    const baseUrl = new URL('core/vendor/pdfjs/', document.baseURI).href;
    pdfjsPromise = new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = baseUrl + 'pdf.min.js';
      s.onload = () => { const lib = window.pdfjsLib || window['pdfjs-dist/build/pdf']; if (!lib) return rej(new Error('PDF.js nicht geladen')); lib.GlobalWorkerOptions.workerSrc = baseUrl + 'pdf.worker.min.js'; window.pdfjsLib = lib; res(lib); };
      s.onerror = () => { pdfjsPromise = null; rej(new Error('PDF.js konnte nicht geladen werden (core/vendor/pdfjs).')); };
      document.head.appendChild(s);
    });
    return pdfjsPromise;
  }
  async function renderPdf(host, blob, state) {
    const lib = await loadPdfJs();
    const data = new Uint8Array(await blob.arrayBuffer());
    const doc = await lib.getDocument({ data, standardFontDataUrl: new URL('core/vendor/pdfjs/standard_fonts/', document.baseURI).href, isEvalSupported: false }).promise;
    state.doc = doc; state.pages = [];
    host.innerHTML = '';
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) draw(e.target._page); }, { root: host.closest('.ws-body'), rootMargin: '400px 0px' }) : null;
    const width = () => Math.max(200, host.clientWidth - 24);
    state.zoomKey = String(state.zoom) + ':' + width();
    async function draw(pg) {
      if (pg.drawn === state.zoomKey) return; pg.drawn = state.zoomKey;
      // nie zwei Rendervorgänge gleichzeitig auf derselben Zeichenfläche (sonst gespiegelte/zerstörte Seiten)
      if (pg.task) { try { pg.task.cancel(); } catch (e) { } await pg.task.promise.catch(() => { }); }
      if (pg.drawn !== state.zoomKey) return;
      const page = await doc.getPage(pg.n);
      const vp0 = page.getViewport({ scale: 1 });
      const scale = state.zoom === 'fit' ? width() / vp0.width : state.zoom;
      if (pg.n === 1 && state.zoom === 'fit') state.fitScale = scale;
      const vp = page.getViewport({ scale: scale * dpr });
      const c = pg.canvas; c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
      c.style.width = Math.floor(vp.width / dpr) + 'px'; c.style.height = Math.floor(vp.height / dpr) + 'px';
      pg.task = page.render({ canvasContext: c.getContext('2d'), viewport: vp });
      await pg.task.promise.catch(() => { }); pg.task = null;
    }
    for (let n = 1; n <= doc.numPages; n++) {
      const canvas = h('canvas', { class: 'ws-page' }); const wrap = h('div', { class: 'ws-pagewrap' }, canvas);
      const pg = { n, canvas, drawn: null }; wrap._page = pg; state.pages.push(pg); host.appendChild(wrap);
      // Platzhaltergröße, damit Scrollen und Lazy-Rendering funktionieren
      const first = await doc.getPage(n); const vp = first.getViewport({ scale: 1 }); const sc = state.zoom === 'fit' ? width() / vp.width : state.zoom;
      canvas.style.width = Math.floor(vp.width * sc) + 'px'; canvas.style.height = Math.floor(vp.height * sc) + 'px';
      if (io) io.observe(wrap); else draw(pg);
    }
    state.redraw = () => { state.zoomKey = String(state.zoom) + ':' + width(); for (const pg of state.pages) { pg.drawn = null; } for (const w of host.children) { const pg = w._page; const r = w.getBoundingClientRect(), hr = host.closest('.ws-body').getBoundingClientRect(); if (r.bottom > hr.top - 400 && r.top < hr.bottom + 400) draw(pg); else { doc.getPage(pg.n).then(p => { const v = p.getViewport({ scale: 1 }); const sc = state.zoom === 'fit' ? width() / v.width : state.zoom; pg.canvas.style.width = Math.floor(v.width * sc) + 'px'; pg.canvas.style.height = Math.floor(v.height * sc) + 'px'; }); } } };
    return doc.numPages;
  }

  // ------------------------------------------------------------------ Betrachterfenster
  const viewer = { el: null, urls: [], current: null, frame: null, scrollKey: null, flush: null, tabHtml: null };
  function closeViewer() {
    if (viewer.flush) viewer.flush();
    if (viewer.el) { viewer.el.remove(); viewer.el = null; } viewer.current = null; for (const u of viewer.urls) URL.revokeObjectURL(u); viewer.urls = [];
    viewer.frame = null; viewer.scrollKey = null; viewer.flush = null; viewer.tabHtml = null; viewer.app = null; viewer.htmlPath = null;
  }

  // ------------------------------------------------------------------ Leseposition je Projekt und Datei merken
  const SCROLL_KEY = 'wg.ws.scroll', SCROLL_MAX = 200;
  function scrollMap() { try { return JSON.parse(localStorage.getItem(SCROLL_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function loadScroll(key) { const e = key && scrollMap()[key]; return e && Number.isFinite(e.y) ? e.y : 0; }
  function saveScroll(key, y) {
    if (!key || !Number.isFinite(y) || y < 0) return;
    const m = scrollMap(); m[key] = { y: Math.round(y), t: Date.now() };
    const keys = Object.keys(m);
    if (keys.length > SCROLL_MAX) keys.sort((a, b) => m[a].t - m[b].t).slice(0, keys.length - SCROLL_MAX).forEach(k => delete m[k]);
    try { localStorage.setItem(SCROLL_KEY, JSON.stringify(m)); } catch (e) { }
  }
  /** Fenster mit eigenem Inhalt (PDF, Markdown, Bild): Position des Fensterinhalts merken und wiederherstellen */
  function trackScroll(el, key) {
    let t = null;
    const save = () => { clearTimeout(t); t = null; saveScroll(key, el.scrollTop); };
    el.addEventListener('scroll', () => { clearTimeout(t); t = setTimeout(save, 250); }, { passive: true });
    viewer.flush = () => { if (t) save(); };
    const y = loadScroll(key); if (y) el.scrollTop = y;
  }
  /** HTML-Arbeitsblätter laufen abgeschottet (eigene, leere Herkunft): Die IDE kann nicht hineinsehen. Ein kleines Hilfsskript
   *  meldet deshalb die Leseposition per postMessage (nur eine Zahl) und stellt sie beim Öffnen wieder her. Außerdem führt es
   *  Sprungmarken (href="#id") selbst aus – Chrome behandelt sie in einem abgeschotteten blob:-Rahmen sonst als neue Navigation
   *  und blockiert sie („Not allowed to load local resource“), z. B. Inhaltsverzeichnis und „→ üben“ der Checklisten. */
  function frameHelper(y, store) {
    y = Math.max(0, Math.round(y || 0));
    // Speicher-Brücke: Im Rahmen wirft localStorage einen SecurityError. Dann ersetzt das Skript window.localStorage durch einen
    // Speicher im Arbeitsspeicher, vorbelegt mit den Daten, die die IDE für genau dieses Blatt (Projekt + Datei) aufbewahrt;
    // jede Änderung geht als Ganzes per postMessage an die IDE, die sie als <Blatt>.eingaben.json ins Projekt schreibt (saveStore).
    // Auto-Save, Checklisten usw. laufen so unverändert, und der Stand wird mit Commit + Push übertragen.
    const S = store ? JSON.stringify(store).replace(/</g, '\\u003c') : 'null';
    return '<script>/* W9K Classes: Speicher, Leseposition, Sprungmarken */(function(){var S=' + S + ';'
      + 'if(S){var real=true;try{window.localStorage.getItem("x")}catch(e){real=false}'
      + 'if(!real){var H=Object.prototype.hasOwnProperty,m={},k,pt=null,MAX=' + STORE_MAX + ';for(k in S)if(H.call(S,k))m[k]=String(S[k]);'
      + 'var send=function(){clearTimeout(pt);pt=null;try{parent.postMessage({wgWorksheet:"store",data:m},"*")}catch(e){}};'
      + 'var push=function(){clearTimeout(pt);pt=setTimeout(send,150)};'
      + 'var st={getItem:function(k){k=String(k);return H.call(m,k)?m[k]:null},'
      + 'setItem:function(k,v){k=String(k);v=String(v);var o=H.call(m,k)?m[k]:null;m[k]=v;if(JSON.stringify(m).length>MAX){if(o===null)delete m[k];else m[k]=o;throw new DOMException("Speicher voll","QuotaExceededError")}push()},'
      + 'removeItem:function(k){delete m[String(k)];push()},clear:function(){m={};push()},key:function(i){return Object.keys(m)[i]||null}};'
      + 'Object.defineProperty(st,"length",{get:function(){return Object.keys(m).length}});'
      + 'try{Object.defineProperty(window,"localStorage",{value:st,configurable:true})}catch(e){}'
      + 'addEventListener("pagehide",function(){if(pt)send()})}}'
      + '})();'
      + '(function(){var Y=' + y + ',ready=!Y,moved=false,t=null;'
      + 'function rep(){if(ready)try{parent.postMessage({wgWorksheet:"scroll",y:window.scrollY||0},"*")}catch(e){}}'
      + 'addEventListener("scroll",function(){clearTimeout(t);t=setTimeout(rep,200)},{passive:true});'
      + '["wheel","touchstart","keydown","mousedown"].forEach(function(n){addEventListener(n,function(){moved=true;ready=true},{passive:true,capture:true})});'
      + 'function go(){if(!moved&&Y)scrollTo(0,Y)}'
      + 'addEventListener("load",function(){go();setTimeout(go,300);setTimeout(function(){go();ready=true},900)});'
      + 'addEventListener("click",function(e){if(e.defaultPrevented||e.button)return;var a=e.target&&e.target.closest&&e.target.closest("a[href]");if(!a)return;'
      + 'var h=a.getAttribute("href");if(!h||h.charAt(0)!=="#"||(a.target&&a.target!=="_self"))return;e.preventDefault();'
      + 'var id=h.slice(1);try{id=decodeURIComponent(id)}catch(x){}var el=id&&(document.getElementById(id)||document.getElementsByName(id)[0]);'
      + 'if(el)el.scrollIntoView();else if(!id||id==="top")scrollTo(0,0)});'
      + '})();<\/script>';
  }
  /** Hilfsskript als erstes Skript einsetzen (direkt nach <head>), damit der Speicher vor den Skripten des Blatts bereitsteht.
   *  Der blob bekommt charset=utf-8 im Typ, deshalb darf <meta charset> dahinter rutschen. */
  function withHelper(html, y, store) {
    const s = frameHelper(y, store);
    let m = /<head(\s[^>]*)?>/i.exec(html); if (m) return html.slice(0, m.index + m[0].length) + s + html.slice(m.index + m[0].length);
    m = /<body[^>]*>/i.exec(html); if (m) return html.slice(0, m.index + m[0].length) + s + html.slice(m.index + m[0].length);
    return s + html;
  }

  // ------------------------------------------------------------------ Eingaben der HTML-Arbeitsblätter: Datei im Projekt
  // Was ein Blatt in „localStorage“ ablegt (Auto-Save, Checkliste …), landet als <Blatt>.eingaben.json neben dem Blatt im Projekt.
  // Damit wandert der Bearbeitungsstand mit dem Projekt: ZIP-Export, Commit + Push (Gitea zeigt ihn als Änderung), anderes Gerät.
  // Format (ab 10/2026) = das der Blätter selbst („⬇ JSON sichern“, Skill E8): {format:"arbeitsblatt-eingaben", blatt, titel, name,
  // felder, checkliste, …}. So lädt „⬆ JSON laden“ jedes Blatts die Projektdatei direkt – auch ältere Blätter ohne Neubau.
  // Übrige Schlüssel des Blatts stehen unter „speicher“ (lesbar eingebettet, wenn sie JSON sind). Blätter ohne erkennbare Kennung
  // (fremdes HTML) behalten das ältere Format {format:"webbluej-arbeitsblatt-eingaben", speicher}; gelesen werden beide.
  const STORE_MAX = 1000000, SHEET_FORMAT = 'arbeitsblatt-eingaben', RAW_FORMAT = 'webbluej-arbeitsblatt-eingaben';
  const STORE_HINT = 'Eingaben im Arbeitsblatt, automatisch gespeichert (gehören zum Projekt, Commit + Push überträgt sie). '
    + 'Lässt sich im Blatt mit „⬆ JSON laden“ einlesen.';
  const storePath = path => path.replace(/\.x?html?$/i, '') + '.eingaben.json';
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const asJson = v => { if (typeof v !== 'string' || !/^\s*[[{]/.test(v)) return v; try { return JSON.parse(v); } catch (e) { return v; } };
  /** Textdatei des Projekts – auch aus einem Unterordner (dort liegt sie nach ZIP-Import/Klonen als Asset) */
  function projectText(project, p) {
    if (!project) return null;
    if (project.texts && project.texts[p] !== undefined) return project.texts[p];
    const a = project.assets && project.assets[p]; if (!a) return null;
    try { const b = atob(String(a).split(',')[1] || ''), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new TextDecoder().decode(u); } catch (e) { return null; }
  }
  const unent = t => String(t).replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  /** Kennung und Titel des Blatts aus <body data-blatt data-titel> (sonst <title>) */
  function sheetMeta(project, path) {
    const html = projectText(project, path) || '';
    const b = /<body\b[^>]*>/i.exec(html), attr = n => { const m = b && new RegExp('\\s' + n + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')', 'i').exec(b[0]); return m ? unent(m[1] !== undefined ? m[1] : m[2]) : ''; };
    const t = /<title[^>]*>([^<]*)<\/title>/i.exec(html);
    return { blatt: attr('data-blatt'), titel: attr('data-titel') || (t ? unent(t[1]).trim() : '') };
  }
  /** Datei → Speicher des Blatts (Schlüssel → Zeichenkette), beide Formate; null = keine Eingaben-Datei */
  function readStoreFile(text) {
    let j; try { j = JSON.parse(text); } catch (e) { return null; }
    if (!isObj(j)) return null;
    const out = {}, str = v => typeof v === 'string' ? v : JSON.stringify(v);
    if (j.format === RAW_FORMAT) { if (!isObj(j.speicher)) return null; for (const k of Object.keys(j.speicher)) out[k] = str(j.speicher[k]); return out; }
    if (j.format !== SHEET_FORMAT || !isObj(j.felder)) return null;
    if (isObj(j.speicher)) for (const k of Object.keys(j.speicher)) out[k] = str(j.speicher[k]);
    const blatt = typeof j.blatt === 'string' && j.blatt ? j.blatt : 'arbeitsblatt-v1';
    if (Object.keys(j.felder).length) out[blatt + '-eingaben'] = JSON.stringify(j.felder);
    if (isObj(j.checkliste) && Object.keys(j.checkliste).length) out[blatt + '-checkliste'] = JSON.stringify(j.checkliste);
    return out;
  }
  function loadStore(project, path) { const t = projectText(project, storePath(path)); return (t && readStoreFile(t)) || {}; }
  /** Speicher → Dateiinhalt (ohne Zeitstempel; der kommt erst beim Schreiben dazu, damit unveränderte Stände die Datei nicht anfassen) */
  function storeFile(project, path, data, appName) {
    const speicher = {}; for (const k of Object.keys(data)) speicher[k] = asJson(data[k]);
    const meta = sheetMeta(project, path);
    let blatt = meta.blatt && (has(speicher, meta.blatt + '-eingaben') || has(speicher, meta.blatt + '-checkliste')) ? meta.blatt : '';
    if (!blatt) { const ks = Object.keys(speicher).filter(k => /-eingaben$/.test(k) && isObj(speicher[k])); if (ks.length === 1) blatt = ks[0].slice(0, -9); }
    if (!blatt) return { format: RAW_FORMAT, version: 1, arbeitsblatt: base(path), hinweis: STORE_HINT, speicher };
    const kf = blatt + '-eingaben', kc = blatt + '-checkliste';
    const felder = isObj(speicher[kf]) ? speicher[kf] : {}, checkliste = isObj(speicher[kc]) ? speicher[kc] : {};
    const rest = {}; for (const k of Object.keys(speicher)) if (!((k === kf && isObj(speicher[k])) || (k === kc && isObj(speicher[k])))) rest[k] = speicher[k];
    const f = { format: SHEET_FORMAT, version: 1, blatt, titel: meta.titel || base(path), name: typeof felder.sName === 'string' ? felder.sName.trim() : '',
      exportiert: '', felder, checkliste, quelle: appName || 'W9K Classes', arbeitsblatt: base(path), hinweis: STORE_HINT };
    if (Object.keys(rest).length) f.speicher = rest;
    return f;
  }
  const sameFile = (a, b) => { const x = Object.assign({}, a), y = Object.assign({}, b); for (const o of [x, y]) { delete o.exportiert; delete o.gespeichert; } return JSON.stringify(x) === JSON.stringify(y); };
  /** Ergebnis: null = gespeichert (oder unverändert), sonst Grund, warum nicht */
  function saveStore(app, path, data) {
    const project = app && app.project;
    if (!project || !path || !isObj(data)) return 'kein Projekt';
    for (const k of Object.keys(data)) if (typeof data[k] !== 'string') return 'ungültige Daten';
    const sp = storePath(path), oldText = projectText(project, sp);
    if (!Object.keys(data).length) {                                                 // „Eingaben löschen“ → Datei entfernen
      if (oldText === null) return null; delete project.texts[sp]; if (project.assets) delete project.assets[sp];
    } else {
      const f = storeFile(project, path, data, app.appName);
      let old = null; try { old = oldText !== null ? JSON.parse(oldText) : null; } catch (e) { old = null; }
      if (old && sameFile(old, f)) return null;                                      // nichts geändert → Datei nicht anfassen
      if (f.format === SHEET_FORMAT) f.exportiert = new Date().toISOString(); else f.gespeichert = new Date().toISOString();
      const file = JSON.stringify(f, null, 2) + '\n';
      if (file.length > STORE_MAX) return 'Eingaben zu groß (mehr als 1 MB)';
      project.texts[sp] = file; if (project.assets) delete project.assets[sp];        // Unterordner: Asset durch Text ersetzen
    }
    if (app.scheduleSave) app.scheduleSave(); else app.saveProject();
    return null;
  }
  /** ZIP-Download: Eingaben in die Kopie des Blatts einbetten. Ein lokal geöffnetes Blatt (file://) darf die Nachbardatei
   *  <Blatt>.eingaben.json nicht lesen; das eingesetzte Skript legt die Werte deshalb vor den Skripten des Blatts in dessen
   *  Speicher – nur, wenn der Browser für diese Schlüssel noch nichts hat (eigene Eingaben im Browser gewinnen). Funktioniert mit
   *  jedem Blatt, das localStorage nutzt. Der Block ist markiert; der ZIP-Import (Project.fromZip) entfernt ihn wieder. */
  function zipText(project, path, text) {
    if (!/\.x?html?$/i.test(path)) return text;
    const t = projectText(project, storePath(path)); const S = t && readStoreFile(t);
    if (!S || !Object.keys(S).length) return text;
    const js = JSON.stringify(S).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
    const block = WG.Project.INPUTS_BEGIN + '<script>/* Eingaben aus ' + base(storePath(path)).replace(/\*\//g, '') + ' (beim ZIP-Download eingesetzt) */'
      + '(function(){var S=' + js + ',L,k,H=Object.prototype.hasOwnProperty;try{L=window.localStorage;'
      + 'for(k in S)if(H.call(S,k)&&L.getItem(k)!==null)return;for(k in S)if(H.call(S,k))L.setItem(k,S[k])}catch(e){}})();<\/script>'
      + WG.Project.INPUTS_END;
    const html = WG.Project.stripInputs(text);
    const m = /<head(\s[^>]*)?>/i.exec(html) || /<body[^>]*>/i.exec(html);
    return m ? html.slice(0, m.index + m[0].length) + block + html.slice(m.index + m[0].length) : block + html;
  }
  // ------------------------------------------------------------------ Blatt in neuem Tab: Eingaben weiter im Projekt speichern
  // Der Tab ist eine Hülle mit gleicher Herkunft (blob: der IDE) und einem abgeschotteten Rahmen fürs Blatt (openIsolatedTab).
  // Die Speicher-Brücke im Rahmen meldet an die Hülle; die Hülle reicht mit einem Zufallsschlüssel an window.opener (die IDE) weiter.
  // Das Blatt selbst kennt den Schlüssel nicht (andere, leere Herkunft) und kann deshalb nichts in die IDE schreiben.
  // Je Blatt ist immer nur ein Ort verbunden: neuer Tab oder erneutes Öffnen in der IDE trennt den alten Tab.
  // Die Schlüssel stehen in sessionStorage – nach einem Neuladen der IDE bleibt der Tab verbunden (gleiches Projekt vorausgesetzt).
  const TABS_KEY = 'wg.ws.tabs';
  let lastApp = null;
  function tabsLoad() { try { const o = JSON.parse(sessionStorage.getItem(TABS_KEY) || '{}'); return isObj(o) ? o : {}; } catch (e) { return {}; } }
  function tabsSave(o) { try { const ks = Object.keys(o).sort((a, b) => o[a].t - o[b].t); while (ks.length > 20) delete o[ks.shift()]; sessionStorage.setItem(TABS_KEY, JSON.stringify(o)); } catch (e) { } }
  const tabWins = {};                                                                  // Schlüssel → Fenster der Hülle (nur in dieser Sitzung)
  function tabPost(token, msg) { const w = tabWins[token]; if (w) try { w.postMessage(Object.assign({ token }, msg), location.origin); } catch (e) { } }
  /** alle Tabs dieses Blatts trennen (außer keep) */
  function disconnectTabs(projectId, path, keep, reason) {
    const o = tabsLoad(); let ch = false;
    for (const [k, v] of Object.entries(o)) if (k !== keep && v.projectId === projectId && v.path === path) { tabPost(k, { wgWorksheetTab: 'disconnect', reason }); delete o[k]; delete tabWins[k]; ch = true; }
    if (ch) tabsSave(o);
  }
  function onTabMessage(e, d) {
    const token = d.token, o = tabsLoad(), t = o[token];
    tabWins[token] = e.source;
    const app = viewer.app || lastApp || window.wgApp;
    const cut = reason => { tabPost(token, { wgWorksheetTab: 'disconnect', reason }); if (t) { delete o[token]; tabsSave(o); } delete tabWins[token]; };
    if (!t) return cut('Dieser Tab ist nicht mehr mit ' + ((app && app.appName) || 'der IDE') + ' verbunden.');
    if (!app || !app.project) return;                                                  // IDE lädt gerade (Neuladen) – der Tab sendet erneut
    if (app.project.id !== t.projectId) return cut('In ' + ((app && app.appName) || 'der IDE') + ' ist inzwischen ein anderes Projekt geöffnet.');
    if (projectText(app.project, t.path) === null && !app.project.fileBlob(t.path)) return cut('Das Blatt gibt es im Projekt nicht mehr.');
    if (d.wgWorksheetTab === 'hello') return tabPost(token, { wgWorksheetTab: 'ack', project: app.project.name, app: app.appName || 'W9K Classes' });
    if (d.wgWorksheetTab === 'store') {
      const err = saveStore(app, t.path, d.data);
      t.t = Date.now(); tabsSave(o);
      tabPost(token, err ? { wgWorksheetTab: 'ack', ok: false, reason: err } : { wgWorksheetTab: 'ack', project: app.project.name, app: app.appName || 'W9K Classes', saved: true });
    }
  }
  /** HTML-Blatt des Projekts in neuem Tab – mit Speicher-Brücke, Stand von jetzt; das Fenster in der IDE schließt sich */
  function openSheetTab(app, path, html) {
    const project = app.project, token = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
    const o = tabsLoad(); o[token] = { projectId: project.id, path, t: Date.now() }; tabsSave(o);
    disconnectTabs(project.id, path, token, 'Das Blatt wurde in einem weiteren Tab geöffnet.');
    const blob = new Blob([withHelper(html, 0, loadStore(project, path))], { type: 'text/html;charset=utf-8' });
    if (viewer.htmlPath === path) closeViewer();
    openIsolatedTab(path, blob, { token, app: app.appName || 'W9K Classes' });
  }
  window.addEventListener('message', e => {
    const d = e.data;
    if (d && d.wgWorksheetTab && e.origin === location.origin && typeof d.token === 'string' && /^[0-9a-f]{32}$/.test(d.token)) return onTabMessage(e, d);
    if (!d || !viewer.frame || e.source !== viewer.frame.contentWindow) return;
    if (d.wgWorksheet === 'scroll') saveScroll(viewer.scrollKey, Number(d.y));
    else if (d.wgWorksheet === 'store') saveStore(viewer.app, viewer.htmlPath, d.data);
  });
  /** Rechte für HTML-Dateien des Projekts: Skripte, Formulare, Druckdialog, Downloads, Links in neuen Tabs – aber keine eigene Herkunft */
  const HTML_SANDBOX = 'allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-downloads';
  /** Dateiarten, die als eigene Seite Skripte ausführen könnten (nie direkt als blob: in einem Tab öffnen – der hätte die Herkunft der IDE) */
  const ACTIVE_EXT = /\.(html?|svg|xhtml|xml)$/i;
  /** HTML/SVG des Projekts in einem neuen Tab zeigen: Hülle ohne fremden Code, darin ein abgeschotteter Rahmen */
  function openIsolatedTab(path, blob, link) {
    const inner = URL.createObjectURL(blob);
    const svg = /\.svg$/i.test(path);
    const attr = v => String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    const page = '<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' + attr(base(path)) + '</title>'
      + '<style>html,body{margin:0;height:100%;background:#fff}iframe,img{display:block;border:0;width:100%;height:100%}img{object-fit:contain}'
      + (link ? 'body{display:flex;flex-direction:column}iframe{flex:1;height:auto;min-height:0}'
        + '#wgbar{font:13px/1.35 -apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif;padding:4px 10px;border-bottom:1px solid #d9dee7;background:#f3f5f9;color:#5a6475}'
        + '#wgbar.ok{background:#e5f4ec;color:#1d6a45;border-color:#b9e3cd}#wgbar.warn{background:#fff3d1;color:#7a4b00;border-color:#f0d58a;font-weight:600}@media print{#wgbar{display:none}}' : '')
      + '</style></head><body>'
      + (link ? '<div id="wgbar" role="status" aria-live="polite">⏳ Verbinde mit ' + attr(link.app) + ' …</div>' : '')
      + (svg ? '<img src="' + attr(inner) + '" alt="' + attr(base(path)) + '">' : '<iframe sandbox="' + HTML_SANDBOX + '" allow="clipboard-write" src="' + attr(inner) + '" title="' + attr(base(path)) + '"></iframe>')
      + (link ? '<script>' + tabScript(link.token, link.app) + '<\/script>' : '')
      + '</body></html>';
    const outer = URL.createObjectURL(new Blob([page], { type: 'text/html' }));
    window.open(outer, '_blank');
    setTimeout(() => { URL.revokeObjectURL(outer); URL.revokeObjectURL(inner); }, 10 * 60 * 1000);
  }
  /** Skript der Tab-Hülle (eigener Code der IDE, gleiche Herkunft): Brücke Rahmen → IDE, Anzeige des Verbindungsstands */
  function tabScript(token, appName) {
    return '(function(){var T="' + token + '",A=' + JSON.stringify(String(appName)).replace(/</g, '\\u003c') + ',F=document.querySelector("iframe"),B=document.getElementById("wgbar"),O=window.opener,off=false,pend=0,last=null,again=false;'
      + 'function show(c,t){B.className=c;B.textContent=t}'
      + 'function hm(){var d=new Date();return("0"+d.getHours()).slice(-2)+":"+("0"+d.getMinutes()).slice(-2)+":"+("0"+d.getSeconds()).slice(-2)}'
      + 'function cut(r){if(off)return;off=true;show("warn","⚠ Nicht mehr mit "+A+" verbunden"+(r?": "+r:".")+" Eingaben werden nicht mehr im Projekt gespeichert – im Blatt „⬇ JSON sichern“ nutzen oder das Blatt in "+A+" neu öffnen.")}'
      + 'function send(m){if(off)return;if(!O||O.closed){cut(A+" wurde geschlossen.");return}m.token=T;try{O.postMessage(m,location.origin)}catch(e){cut("")}}'
      + 'addEventListener("message",function(e){var d=e.data;if(!d)return;'
      + 'if(F&&e.source===F.contentWindow){if(d.wgWorksheet==="store"){if(!pend){pend=Date.now();again=false}last=d.data;send({wgWorksheetTab:"store",data:d.data})}return}'
      + 'if(e.source!==O||e.origin!==location.origin||d.token!==T||off)return;'
      + 'if(d.wgWorksheetTab==="ack"){pend=0;last=null;if(d.ok===false)show("warn","⚠ Nicht gespeichert: "+(d.reason||"unbekannter Fehler"));'
      + 'else show("ok","💾 Eingaben werden im "+A+"-Projekt „"+d.project+"“ gespeichert"+(d.saved?" · zuletzt um "+hm():""))}'
      + 'else if(d.wgWorksheetTab==="disconnect")cut(d.reason||"")});'
      + 'setInterval(function(){if(off)return;if(!O||O.closed)cut(A+" wurde geschlossen.");else if(pend&&Date.now()-pend>8000)cut(A+" antwortet nicht.");'
      + 'else if(pend&&!again&&Date.now()-pend>2500&&last){again=true;send({wgWorksheetTab:"store",data:last})}},1500);'
      + 'var nv=performance.getEntriesByType&&performance.getEntriesByType("navigation")[0];'
      + 'if(nv&&nv.type!=="navigate")cut("Der Tab wurde neu geladen – bitte das Blatt in "+A+" wieder mit ↗ öffnen.");else send({wgWorksheetTab:"hello"})'
      + '})();';
  }
  function blobUrl(blob) { const u = URL.createObjectURL(blob); viewer.urls.push(u); return u; }
  function geometry() { try { return JSON.parse(localStorage.getItem('wg.ws.geom') || 'null'); } catch (e) { return null; } }
  function saveGeometry(el) { try { localStorage.setItem('wg.ws.geom', JSON.stringify({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight })); } catch (e) { } }

  /** gemeinsames schwebendes Fenster (PDF, Markdown, Links …) */
  function makeWindow(app, titleText, titleAttr, opts, buttons) {
    const back = opts && opts.back;
    closeViewer();
    const g = geometry(); const W = window.innerWidth, H = window.innerHeight;
    const w = Math.min(W - 20, (g && g.w) || Math.max(420, Math.round(W * 0.42))), hh = Math.min(H - 70, (g && g.h) || H - 120);
    const x = Math.max(0, Math.min(W - 120, g ? g.x : W - w - 16)), y = Math.max(46, Math.min(H - 80, g ? g.y : 56));
    const body = h('div', { class: 'ws-body' });
    const tools = h('span', { class: 'ws-tools' });
    const title = h('span', { class: 'ws-title-text', title: titleAttr }, titleText);
    const head = h('div', { class: 'ws-head' });
    if (back) head.appendChild(h('button', { class: 'ws-btn', title: 'Zurück zu „' + base(back) + '“', onClick: () => open(app, back) }, '←'));
    head.append(title, h('span', { class: 'wg-spacer' }), tools, ...buttons,
      h('button', { class: 'ws-btn', title: 'Schließen (Esc)', onClick: closeViewer }, '✕'));
    const win = h('div', { class: 'ws-window', style: { left: x + 'px', top: y + 'px', width: w + 'px', height: hh + 'px' } },
      head, body, h('div', { class: 'ws-resize', title: 'Größe ändern' }));
    document.body.appendChild(win); viewer.el = win;
    dragAndResize(win);
    return { win, body, tools, title };
  }

  /** externe Webseite im selben Fenster (iframe) – nur nach ausdrücklichem Klick */
  function openUrl(app, url, opts) {
    let u; try { u = new URL(url); } catch (e) { return ui.alert('Link', `„${url}“ ist keine gültige Adresse.`); }
    const newTab = () => window.open(u.href, '_blank', 'noopener,noreferrer');
    // http-Seiten werden in einer https-IDE vom Browser blockiert (Mixed Content) → gleich im Tab
    if (location.protocol === 'https:' && u.protocol === 'http:') { newTab(); return; }
    const { body } = makeWindow(app, '🌐 ' + u.hostname.replace(/^www\./, ''), u.href, opts, [
      h('button', { class: 'ws-btn', title: 'In neuem Tab öffnen', onClick: newTab }, '↗')]);
    viewer.current = u.href;
    // gleiche Herkunft wie die IDE: kein allow-same-origin, sonst könnte die Seite aus der Sandbox ausbrechen
    const same = u.origin === location.origin;
    const sandbox = 'allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-presentation' + (same ? '' : ' allow-same-origin');
    body.classList.add('ws-urlbody');
    body.appendChild(h('div', { class: 'ws-urlbar' },
      h('span', { class: 'ws-urltext', title: u.href }, u.href),
      h('span', { class: 'ws-urlhint' }, 'Seite bleibt leer? Manche Seiten verbieten das Einbetten –'),
      h('button', { class: 'ws-linkbtn', onClick: newTab }, '↗ in neuem Tab öffnen')));
    body.appendChild(h('iframe', { class: 'ws-frame ws-webframe', sandbox, src: u.href, title: u.href, referrerpolicy: 'no-referrer', allow: 'fullscreen', allowfullscreen: '' }));
  }

  /** Datei/Link des Projekts im Fenster anzeigen */
  async function open(app, target, opts) {
    opts = opts || {}; lastApp = app;
    const project = app.project; if (!project) return;
    const r = resolve(project, target);
    if (!r) return ui.alert('Arbeitsblatt nicht gefunden', `Die Datei „${target}“ ist nicht im ${app.labels.project} enthalten.\n\nÜber „Arbeitsblatt verknüpfen…“ kannst du die Datei hochladen oder die Verknüpfung ändern.`);
    if (r.url) return openUrl(app, r.url, opts);
    const path = r.path; const blob = project.fileBlob(path);
    if (!blob) return ui.alert('Datei', `„${path}“ kann nicht geöffnet werden.`);
    if (!VIEW_EXT.test(path)) { download(path, blob); return; }
    const { win, body, tools, title } = makeWindow(app, '📄 ' + base(path), path, opts, [
      h('button', { class: 'ws-btn', title: 'In neuem Tab öffnen', onClick: () => (viewer.tabHtml != null && viewer.htmlPath === path ? openSheetTab(app, path, viewer.tabHtml) : ACTIVE_EXT.test(path) ? openIsolatedTab(path, blob) : window.open(blobUrl(blob), '_blank')) }, '↗'),
      h('button', { class: 'ws-btn', title: 'Herunterladen', onClick: () => download(path, blob) }, '⤓')]);
    viewer.current = path;
    const ext = path.split('.').pop().toLowerCase();
    const scrollKey = project.id + ':' + path;
    try {
      if (ext === 'pdf') {
        const state = { zoom: 'fit' };
        const pages = h('div', { class: 'ws-pdf' }); body.appendChild(h('div', { class: 'wg-msg ws-loading' }, 'Lade PDF …')); body.appendChild(pages);
        const zoomLbl = h('span', { class: 'ws-zoom' }, 'Breite');
        const setZoom = z => { state.zoom = z; zoomLbl.textContent = z === 'fit' ? 'Breite' : Math.round(z * 100) + ' %'; state.redraw && state.redraw(); };
        const cur = () => state.zoom === 'fit' ? (state.fitScale || 1) : state.zoom;
        tools.append(h('button', { class: 'ws-btn', title: 'Verkleinern', onClick: () => setZoom(Math.max(0.3, Math.round((cur() - 0.15) * 20) / 20)) }, '−'), zoomLbl, h('button', { class: 'ws-btn', title: 'Vergrößern', onClick: () => setZoom(Math.min(4, Math.round((cur() + 0.15) * 20) / 20)) }, '+'), h('button', { class: 'ws-btn', title: 'Auf Fensterbreite', onClick: () => setZoom('fit') }, '↔'));
        const n = await renderPdf(pages, blob, state);
        body.querySelector('.ws-loading').remove();
        title.textContent = '📄 ' + base(path) + ` (${n} S.)`;
        trackScroll(body, scrollKey);
        win._onResize = () => { if (state.zoom === 'fit' && state.redraw) state.redraw(); };
      } else if (/^(md|markdown|org|txt)$/.test(ext)) {
        const editable = project.texts[path] !== undefined || path === project.readmeName;
        const getText = () => path === project.readmeName ? (project.readme || '') : project.texts[path] !== undefined ? project.texts[path] : null;
        let text = getText(); if (text === null) text = await blob.text();
        const view = h('div', { class: 'ws-doc' });
        const ta = h('textarea', { class: 'ws-edit', spellcheck: 'true' });
        const render = () => { view.innerHTML = ext === 'txt' ? '<pre class="ws-plain">' + esc(text) + '</pre>' : (ext === 'org' ? org : markdown)(text, ctxFor(app, path)); wireLinks(app, view); };
        render(); body.appendChild(view); trackScroll(body, scrollKey);
        if (editable) {
          let editing = false;
          const btn = h('button', { class: 'ws-btn ws-editbtn', title: 'Text bearbeiten / Vorschau' }, '✎ Bearbeiten');
          btn.addEventListener('click', async () => {
            editing = !editing;
            if (editing) { ta.value = text; body.replaceChild(ta, view); btn.textContent = '👁 Vorschau'; ta.focus(); }
            else { text = ta.value; if (path === project.readmeName) project.readme = text; else project.texts[path] = text; await app.saveProject(); render(); body.replaceChild(view, ta); btn.textContent = '✎ Bearbeiten'; app.updateWorksheetUi && app.updateWorksheetUi(); }
          });
          tools.append(btn);
        }
      } else if (/^html?$/.test(ext)) {
        // HTML-Arbeitsblätter (z. B. interaktive Übungen) mit Skripten, aber abgeschottet: ohne allow-same-origin bekommt die
        // Seite eine eigene, leere Herkunft – kein Zugriff auf die IDE, ihren localStorage oder das Gitea-Token
        // Hilfsskript: Leseposition (je Projekt + Datei) und Sprungmarken, siehe frameHelper
        const text = await blob.text(), type = 'text/html;charset=utf-8';
        viewer.tabHtml = text;
        disconnectTabs(project.id, path, null, 'Das Blatt wurde wieder in ' + (app.appName || 'der IDE') + ' geöffnet.');
        const frame = h('iframe', { class: 'ws-frame', sandbox: HTML_SANDBOX, allow: 'clipboard-write', title: path }); // „Kopieren“-Knöpfe im Blatt
        viewer.frame = frame; viewer.scrollKey = scrollKey; viewer.app = app; viewer.htmlPath = path;
        frame.src = blobUrl(new Blob([withHelper(text, loadScroll(scrollKey), loadStore(project, path))], { type }));
        body.appendChild(frame);
      } else {
        body.appendChild(h('div', { class: 'ws-imgwrap' }, h('img', { src: blobUrl(blob), alt: path, class: 'ws-img' })));
        trackScroll(body, scrollKey);
      }
    } catch (e) {
      body.innerHTML = ''; body.appendChild(h('div', { class: 'wg-error-text', style: { padding: '12px' } }, 'Anzeige nicht möglich: ' + (e.message || e)));
    }
  }
  /** Verweis aus einem Dokument im Ordner dir auf einen Projektpfad abbilden: %20 → Leerzeichen, ./ und ../ auflösen, / = Projektwurzel */
  function projectPath(dir, p) {
    let s = String(p).replace(/\\/g, '/').replace(/^file:/, ''); try { s = decodeURI(s); } catch (e) { /* kaputte %-Folge: so lassen */ }
    const out = [];
    for (const seg of (s.startsWith('/') ? s : dir + s).split('/')) { if (!seg || seg === '.') continue; if (seg === '..') out.pop(); else out.push(seg); }
    return out.join('/');
  }
  function ctxFor(app, path) {
    const dir = path.includes('/') ? path.slice(0, path.lastIndexOf('/') + 1) : '';
    // fileBlob kennt auch die Bild-Ablage: BlueJ „images/x.png“ und Greenfoot „x.png“ im Projektordner liegen beide in project.images
    const projectUrl = p => { for (const c of [projectPath(dir, p), projectPath('', p)]) { const r = resolve(app.project, c); const b = app.project.fileBlob(r ? r.path : c); if (b) return blobUrl(b); } return null; };
    return {
      img: (src, alt) => { const u = isUrl(src) ? null : projectUrl(src); return u ? `<img src="${esc(u)}" alt="${esc(alt)}">` : `<span class="ws-missing" title="Bild nicht im Projekt">[Bild: ${esc(alt || src)}]</span>`; },
      link: (href, txt) => isUrl(href) ? `<a href="${esc(href)}" data-ws-url="${esc(href)}" target="_blank" rel="noopener noreferrer">${txt}</a>` : /^mailto:/i.test(href) ? `<a href="${esc(href)}">${txt}</a>` : `<a href="#" data-ws-file="${esc(projectPath(dir, href))}">${txt}</a>`,
      code: (code, lang) => '<pre class="ws-code cm-s-default">' + (/^(java|)$/i.test(lang || 'java') ? highlight(code) : esc(code)) + '</pre>',
    };
  }
  /** Java-Code mit dem Editor-Modus einfärben (wie CodeMirror runMode) */
  function highlight(code) {
    if (!window.CodeMirror || !CodeMirror.StringStream) return esc(code);
    const mode = CodeMirror.getMode({ indentUnit: 4 }, (WG.colors && WG.colors.MODE) || 'text/x-java'); const st = CodeMirror.startState(mode);
    return code.split('\n').map(line => {
      if (!line) { if (mode.blankLine) mode.blankLine(st); return ''; }
      const stream = new CodeMirror.StringStream(line, 4); let out = '';
      while (!stream.eol()) { const style = mode.token(stream, st); const t = esc(stream.current()); out += style ? '<span class="' + style.split(' ').map(x => 'cm-' + x).join(' ') + '">' + t + '</span>' : t; stream.start = stream.pos; }
      return out;
    }).join('\n');
  }
  function wireLinks(app, root) {
    const from = viewer.current;
    for (const a of root.querySelectorAll('a[data-ws-file]')) a.addEventListener('click', e => { e.preventDefault(); open(app, a.dataset.wsFile, { back: from }); });
    // externe Links im selben Fenster; Strg/⌘/Mittelklick öffnet weiterhin einen Tab
    for (const a of root.querySelectorAll('a[data-ws-url]')) a.addEventListener('click', e => { if (e.ctrlKey || e.metaKey || e.shiftKey || e.button === 1) return; e.preventDefault(); open(app, a.dataset.wsUrl, { back: from }); });
  }
  function download(path, blob) { const a = h('a', { href: blobUrl(blob), download: base(path) }); document.body.appendChild(a); a.click(); a.remove(); }
  function dragAndResize(win) {
    const head = win.querySelector('.ws-head'), grip = win.querySelector('.ws-resize');
    const drag = (el, onMove) => el.addEventListener('pointerdown', e => {
      if (e.target.closest('button')) return; e.preventDefault();
      const sx = e.clientX, sy = e.clientY, r = { x: win.offsetLeft, y: win.offsetTop, w: win.offsetWidth, h: win.offsetHeight };
      const mv = ev => onMove(ev.clientX - sx, ev.clientY - sy, r);
      const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); saveGeometry(win); win._onResize && win._onResize(); };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
    });
    drag(head, (dx, dy, r) => { win.style.left = Math.max(-r.w + 80, Math.min(window.innerWidth - 80, r.x + dx)) + 'px'; win.style.top = Math.max(42, Math.min(window.innerHeight - 40, r.y + dy)) + 'px'; });
    drag(grip, (dx, dy, r) => { win.style.width = Math.max(280, r.w + dx) + 'px'; win.style.height = Math.max(180, r.h + dy) + 'px'; });
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && viewer.el && !document.querySelector('.wg-overlay')) closeViewer(); });

  // ------------------------------------------------------------------ Dialoge
  /** Arbeitsblatt verknüpfen: vorhandene Datei, Datei hochladen oder Link */
  async function linkDialog(app) {
    const project = app.project;
    const files = project.listFiles().filter(f => f.kind !== 'readme' && f.kind !== 'sound');
    const sel = h('select', { class: 'wg-input' }, h('option', { value: '' }, '– Datei aus dem ' + app.labels.project + ' wählen –'),
      ...files.map(f => h('option', { value: f.path }, f.path)));
    const urlInp = h('input', { class: 'wg-input', type: 'url', placeholder: 'https://… (z. B. Moodle-Seite)' });
    const err = h('div', { class: 'wg-error-text' });
    const cur = links(project);
    const body = h('div', { class: 'wg-msg ws-linkdlg' },
      h('p', null, 'Das Arbeitsblatt öffnet sich über das README-Symbol bzw. „📄 Arbeitsblatt“. Die Verknüpfung wird als Zeile ', h('code', null, 'ARBEITSBLATT: …'), ' in die README geschrieben – so bleibt sie auch in Java-BlueJ erhalten.'),
      cur.length ? h('div', { class: 'ws-curlinks' }, h('b', null, 'Bisher: '), cur.map(l => l.target + (l.explicit ? '' : ' (automatisch erkannt)')).join(', ')) : null,
      h('label', { class: 'wg-label' }, 'Datei im ' + app.labels.project), sel,
      h('div', { class: 'ws-or' }, 'oder'),
      h('button', { class: 'wg-btn', onClick: async () => { const fl = await ui.pickFile('.pdf,.md,.markdown,.org,.txt,.html,.htm,.png,.jpg,.jpeg,.docx,.odt', false); if (!fl[0]) return; const path = await addUploadedFile(app, fl[0]); sel.appendChild(h('option', { value: path }, path)); sel.value = path; } }, '⤒ Datei hochladen …'),
      h('div', { class: 'ws-or' }, 'oder'),
      h('label', { class: 'wg-label' }, 'Link (öffnet in neuem Tab)'), urlInp, err);
    const r = await ui.dialog({ title: 'Arbeitsblatt verknüpfen', width: '560px', body, buttons: [{ label: 'Abbrechen', cancel: true }, { label: 'Verknüpfen', primary: true, action: () => {
      const u = urlInp.value.trim(); if (u) { if (!isUrl(u)) { err.textContent = 'Links müssen mit https:// beginnen.'; return false; } return u; }
      if (!sel.value) { err.textContent = 'Bitte eine Datei wählen, hochladen oder einen Link eingeben.'; return false; } return sel.value; } }] });
    if (!r) return;
    addLink(project, r); await app.saveProject(); app.updateWorksheetUi && app.updateWorksheetUi();
    ui.toast('Arbeitsblatt verknüpft: ' + base(r));
  }
  /** hochgeladene Datei ins Projekt übernehmen: Text → texts, Bild → images, sonst Asset (byte-genau) */
  async function addUploadedFile(app, file, folder) {
    const project = app.project; const name = (folder ? folder.replace(/\/?$/, '/') : '') + file.name.replace(/[\\/:*?"<>|]/g, '_');
    if (WG.Project.TEXT_RE.test(name) && file.size < 4e6) { const t = await file.text(); project.texts[name] = /\.x?html?$/i.test(name) ? WG.Project.stripInputs(t) : t; }
    else if (WG.Project.IMG_RE.test(name) && !folder) { project.images[file.name] = await ui.readAsDataURL(file); if (app.onImagesChanged) app.onImagesChanged(); }
    else { let url = await ui.readAsDataURL(file); if (!/^data:[^;,]+;base64,/.test(url)) url = url.replace(/^data:[^,]*/, 'data:' + WG.Project.mimeOf(name) + ';base64'); project.assets[name] = url; }
    if (file.size > 10e6) ui.toast(`Hinweis: „${file.name}“ ist ${(file.size / 1e6).toFixed(1)} MB groß`);
    await app.saveProject();
    return WG.Project.IMG_RE.test(name) && !folder ? (project.kind === 'greenfoot' ? 'images/' : '') + file.name : name;
  }
  /** Dialog „Dateien des Projekts“ */
  async function filesDialog(app) {
    const project = app.project; const listEl = h('div', { class: 'ws-files' });
    const fmt = n => n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(0) + ' KB' : (n / 1048576).toFixed(1) + ' MB';
    const wsSet = () => new Set(links(project).map(l => l.target));
    const render = () => {
      listEl.innerHTML = ''; const ws = wsSet();
      for (const f of project.listFiles()) {
        const del = f.kind === 'asset' || f.kind === 'text';
        listEl.appendChild(h('div', { class: 'ws-file' },
          h('span', { class: 'ws-ficon' }, /\.pdf$/i.test(f.path) ? '📕' : f.kind === 'image' ? '🖼' : f.kind === 'sound' ? '🔊' : f.kind === 'readme' ? '📝' : /\.(md|markdown|org|txt)$/i.test(f.path) ? '📄' : '📦'),
          h('span', { class: 'ws-fname', title: f.path }, f.path, ws.has(f.path) ? h('span', { class: 'gt-badge tmpl', style: { marginLeft: '6px' } }, 'Arbeitsblatt') : null),
          h('span', { class: 'ws-fsize' }, fmt(f.size)),
          VIEW_EXT.test(f.path) ? h('button', { class: 'wg-btn small', onClick: () => { closeDlg(); if (f.kind === 'readme' && app.editReadme && !/\.(md|markdown|org)$/i.test(f.path)) app.editReadme(); else open(app, f.path); } }, 'Öffnen') : null,
          h('button', { class: 'wg-btn small', title: 'Herunterladen', onClick: () => { const b = project.fileBlob(f.kind === 'image' ? f.name : f.path) || project.fileBlob(f.path); if (b) download(f.path, b); } }, '⤓'),
          del ? h('button', { class: 'wg-btn small', title: 'Aus dem ' + app.labels.project + ' entfernen', onClick: async () => { if (!(await ui.confirm('Datei entfernen', `„${f.path}“ aus dem ${app.labels.project} entfernen?`, 'Entfernen'))) return; delete project.assets[f.path]; delete project.texts[f.path]; if (ws.has(f.path)) removeLink(project, f.path); await app.saveProject(); app.updateWorksheetUi && app.updateWorksheetUi(); render(); } }, '✕') : null));
      }
    };
    let closeDlg = () => { };
    render();
    const body = h('div', null,
      h('p', { class: 'wg-small' }, 'Alle Dateien außer den Java-Klassen. Sie werden beim Speichern als ZIP und beim Commit + Push unverändert mitgenommen.'),
      listEl,
      h('div', { class: 'ws-filetools' },
        h('button', { class: 'wg-btn', onClick: async () => { const fl = await ui.pickFile('', true); for (const f of fl) await addUploadedFile(app, f); render(); } }, '⤒ Dateien hochladen …'),
        h('button', { class: 'wg-btn', onClick: () => { closeDlg(); linkDialog(app); } }, '🔗 Arbeitsblatt verknüpfen …')));
    await ui.dialog({ title: 'Dateien des ' + (app.labels.projectGen || app.labels.project + 's'), width: '640px', body, buttons: [{ label: 'Schließen', primary: true }], ready: c => { closeDlg = () => c(null); } });
  }
  /** README-Symbol / Knopf: Arbeitsblatt öffnen (bei mehreren Auswahl), sonst README */
  function openFromReadme(app, ev) {
    const ls = links(app.project);
    if (!ls.length) return app.editReadme();
    if (ls.length === 1) return open(app, ls[0].target);
    const x = ev && ev.clientX || 200, y = ev && ev.clientY || 60;
    ui.showMenu([{ header: 'Arbeitsblätter' }, ...ls.map(l => ({ label: linkLabel(l.target), action: () => open(app, l.target) }))], x, y);
  }
  function readmeMenuItems(app) {
    const ls = links(app.project);
    return [
      ...ls.map(l => ({ label: linkLabel(l.target), action: () => open(app, l.target) })),
      ls.length ? '-' : null,
      { label: 'README bearbeiten…', action: () => app.editReadme() },
      { label: 'Arbeitsblatt verknüpfen…', action: () => linkDialog(app) },
      ...ls.filter(l => l.explicit).map(l => ({ label: 'Verknüpfung entfernen: ' + linkLabel(l.target, true), action: async () => { removeLink(app.project, l.target); await app.saveProject(); app.updateWorksheetUi && app.updateWorksheetUi(); } })),
      { label: 'Dateien des ' + (app.labels.projectGen || app.labels.project + 's') + '…', action: () => filesDialog(app) },
    ].filter(Boolean);
  }

  window.addEventListener('resize', () => { if (viewer.el && viewer.el._onResize) viewer.el._onResize(); });
  WG.worksheet = { links, addLink, removeLink, resolve, open, close: closeViewer, linkDialog, filesDialog, openFromReadme, readmeMenuItems, addUploadedFile, markdown, org, loadPdfJs, zipText, readStoreFile, storeFile };
})();
