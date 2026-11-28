/* W9K Worlds/W9K Classes – Dokumentationsansicht des Editors (wie BlueJ „Dokumentation“/Interface-Ansicht):
 * erzeugt aus dem Quelltext (Parser + /** Doc-Kommentare *\/) eine Javadoc-ähnliche Seite. */
(function () {
  'use strict';
  window.WG = window.WG || {};
  const { h } = WG.ui;

  // ---- Doc-Kommentare einsammeln: Position des Endes → Text ----
  function collectDocComments(src) {
    const list = []; const re = /\/\*\*([\s\S]*?)\*\//g; let m;
    while ((m = re.exec(src))) { if (m[0].startsWith('/**/')) continue; list.push({ start: m.index, end: m.index + m[0].length, text: m[1] }); }
    return list;
  }
  function lineStarts(src) { const a = [0]; for (let i = 0; i < src.length; i++) if (src[i] === '\n') a.push(i + 1); return a; }
  /** Doc-Kommentar, der unmittelbar (nur Leerraum dazwischen) vor Zeile/Spalte steht */
  function docBefore(docs, starts, src, line, col) {
    const pos = (starts[line - 1] || 0) + (col - 1);
    for (let i = docs.length - 1; i >= 0; i--) { const d = docs[i]; if (d.end <= pos && /^\s*$/.test(src.slice(d.end, pos))) return d.text; if (d.end <= pos) return null; }
    return null;
  }
  function parseDoc(text) {
    if (text === null || text === undefined) return null;
    const lines = text.split('\n').map(l => l.replace(/^\s*\*? ?/, ''));
    const out = { description: '', tags: [] }; let cur = null;
    for (const l of lines) {
      const tm = /^\s*@(\w+)\s*(.*)$/.exec(l);
      if (tm) { cur = { tag: tm[1], text: tm[2] }; out.tags.push(cur); }
      else if (cur) cur.text += '\n' + l; else out.description += l + '\n';
    }
    out.description = out.description.trim();
    for (const t of out.tags) { t.text = t.text.trim(); if (t.tag === 'param' || t.tag === 'throws' || t.tag === 'exception') { const pm = /^(\S+)\s*([\s\S]*)$/.exec(t.text); t.name = pm ? pm[1] : ''; t.text = pm ? pm[2].trim() : ''; } }
    return out;
  }
  /** Javadoc-Text (darf einfaches HTML enthalten) sicher in ein Element rendern */
  function docHtml(text) {
    const span = h('span', { class: 'wg-jd-text' });
    if (!text) return span;
    let s = text.replace(/\{@(code|literal)\s+([^}]*)\}/g, (m0, k, v) => '<code>' + esc(v) + '</code>')
      .replace(/\{@link(plain)?\s+([^}]*)\}/g, (m0, p, v) => '<code>' + esc(v.trim()) + '</code>')
      .replace(/\{@inheritDoc\}/g, '');
    if (!/<[a-zA-Z/]/.test(s)) s = esc(s).replace(/\n\s*\n/g, '<br><br>');
    const tmp = document.createElement('div'); tmp.innerHTML = s;
    for (const bad of tmp.querySelectorAll('script,iframe,object,embed,link,style,img[src^="javascript"]')) bad.remove();
    for (const x of tmp.querySelectorAll('*')) for (const a of Array.from(x.attributes)) if (/^on/i.test(a.name) || /javascript:/i.test(a.value)) x.removeAttribute(a.name);
    span.append(...tmp.childNodes);
    return span;
  }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const firstSentence = d => { if (!d) return ''; const t = d.replace(/<[^>]+>/g, ' ').replace(/\{@\w+\s+([^}]*)\}/g, '$1'); const m = /^[\s\S]*?[.!?](\s|$)/.exec(t); return (m ? m[0] : t).trim(); };

  // ---- Typen als Text ----
  function typeStr(t) {
    if (!t) return '';
    if (typeof t === 'string') return t;
    let s = t.name + (t.args && t.args.length ? '<' + t.args.map(typeStr).join(', ') + '>' : '');
    for (let i = 0; i < (t.dims || 0); i++) s += '[]';
    return s;
  }
  const paramsStr = ps => ps.map(p => typeStr(p.type) + (p.varargs ? '...' : '') + ' ' + p.name).join(', ');
  const modsStr = (mods, skip) => Array.from(mods || []).filter(m => !skip || !skip.includes(m)).join(' ');
  const visible = (mods, showPrivate, isInterface) => isInterface || showPrivate || mods.has('public') || mods.has('protected');

  // ---- Seite erzeugen ----
  function render(app, file, src, opts) {
    const showPrivate = !!(opts && opts.showPrivate);
    const root = h('div', { class: 'wg-javadoc' });
    let unit;
    try { unit = WG.parseJava(src, file); }
    catch (e) {
      root.appendChild(h('div', { class: 'wg-jd-error' }, h('b', null, 'Dokumentation kann nicht erzeugt werden – der Quelltext enthält einen Syntaxfehler:'), h('div', null, (e.line ? `Zeile ${e.line}: ` : '') + (e.message || String(e)))));
      return root;
    }
    const docs = collectDocComments(src), starts = lineStarts(src);
    const docOf = node => parseDoc(docBefore(docs, starts, src, node.line, node.col || 1));
    const jump = (line) => { if (opts && opts.onJump) opts.onJump(line); };
    const link = (text, line) => h('a', { href: '#', class: 'wg-jd-link', title: 'Zum Quelltext (Zeile ' + line + ')', onClick: e => { e.preventDefault(); jump(line); } }, text);

    const renderType = (decl, depth) => {
      const isIf = decl.kind === 'interface';
      const sec = h('section', { class: 'wg-jd-class' + (depth ? ' nested' : '') });
      const kindWord = ({ class: 'Klasse', interface: 'Interface', enum: 'Enum', record: 'Record' })[decl.kind] || 'Klasse';
      const doc = docOf(decl);
      // Kopf
      sec.appendChild(h('div', { class: 'wg-jd-kicker' }, kindWord + (depth ? ' (verschachtelt in ' + depth + ')' : '')));
      sec.appendChild(h('h1', null, link(decl.name, decl.nameLine || decl.line)));
      const sig = `${modsStr(decl.modifiers)} ${decl.kind === 'record' ? 'record' : decl.kind} ${decl.name}${decl.typeParams && decl.typeParams.length ? '<' + decl.typeParams.map(p => p.name).join(', ') + '>' : ''}` +
        (decl.kind === 'record' ? '(' + paramsStr(decl.recordComponents || []) + ')' : '') +
        (decl.superclass ? ' extends ' + typeStr(decl.superclass) : '') + (decl.interfaces.length ? (isIf ? ' extends ' : ' implements ') + decl.interfaces.map(typeStr).join(', ') : '');
      sec.appendChild(h('pre', { class: 'wg-jd-sig' }, sig.trim()));
      if (doc && doc.description) sec.appendChild(h('div', { class: 'wg-jd-desc' }, docHtml(doc.description)));
      const meta = (doc ? doc.tags : []).filter(t => ['author', 'version', 'since', 'see', 'deprecated'].includes(t.tag));
      if (meta.length) sec.appendChild(h('dl', { class: 'wg-jd-tags' }, meta.flatMap(t => [h('dt', null, ({ author: 'Autor', version: 'Version', since: 'Seit', see: 'Siehe auch', deprecated: 'Veraltet' })[t.tag] + ':'), h('dd', null, docHtml(t.text))])));

      const members = decl.members || [];
      const fields = [], ctors = [], methods = [], nested = [];
      for (const m of members) {
        if (m.node === 'field' && visible(m.modifiers, showPrivate, isIf)) fields.push(m);
        else if (m.node === 'ctor' && visible(m.modifiers, showPrivate, false)) ctors.push(m);
        else if (m.node === 'method' && visible(m.modifiers, showPrivate, isIf)) methods.push(m);
        else if (m.node === 'class' && visible(m.modifiers, showPrivate, isIf)) nested.push(m);
      }
      const summary = (title, rows) => { if (!rows.length) return; sec.appendChild(h('h2', null, title)); sec.appendChild(h('table', { class: 'wg-jd-table' }, h('thead', null, h('tr', null, h('th', { class: 'wg-jd-col1' }, 'Modifizierer und Typ'), h('th', null, 'Beschreibung'))), h('tbody', null, rows))); };

      if (decl.kind === 'enum' && decl.enumConstants && decl.enumConstants.length) {
        summary('Enum-Konstanten', decl.enumConstants.map(ec => { const d = docOf(ec); return h('tr', null, h('td', { class: 'wg-jd-col1' }, ''), h('td', null, h('code', null, link(ec.name, ec.line)), d && d.description ? h('div', { class: 'wg-jd-short' }, docHtml(firstSentence(d.description))) : null)); }));
      }
      if (nested.length) summary('Verschachtelte Klassen', nested.map(n => { const d = docOf(n); return h('tr', null, h('td', { class: 'wg-jd-col1' }, h('code', null, modsStr(n.modifiers) + ' ' + n.kind)), h('td', null, h('code', null, h('a', { href: '#', class: 'wg-jd-link', onClick: e => { e.preventDefault(); const t = root.querySelector('[data-nested="' + CSS.escape(n.name) + '"]'); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }, n.name)), d && d.description ? h('div', { class: 'wg-jd-short' }, docHtml(firstSentence(d.description))) : null)); }));
      if (fields.length) summary('Attribute', fields.flatMap(f => f.declarators.map(dec => { const d = docOf(f); return h('tr', null, h('td', { class: 'wg-jd-col1' }, h('code', null, (modsStr(f.modifiers) + ' ' + typeStr(f.type) + '[]'.repeat(dec.dims || 0)).trim())), h('td', null, h('code', null, link(dec.name, dec.line || f.line)), d && d.description ? h('div', { class: 'wg-jd-short' }, docHtml(firstSentence(d.description))) : null)); })));
      if (ctors.length) summary('Konstruktoren', ctors.map(c => { const d = docOf(c); return h('tr', null, h('td', { class: 'wg-jd-col1' }, h('code', null, modsStr(c.modifiers))), h('td', null, h('code', null, h('a', { href: '#', class: 'wg-jd-link', onClick: e => { e.preventDefault(); scrollTo(c); } }, c.name), '(' + paramsStr(c.params) + ')'), d && d.description ? h('div', { class: 'wg-jd-short' }, docHtml(firstSentence(d.description))) : null)); }));
      if (methods.length) summary('Methoden', methods.map(m => { const d = docOf(m); return h('tr', null, h('td', { class: 'wg-jd-col1' }, h('code', null, (modsStr(m.modifiers, isIf ? ['public', 'abstract'] : null) + ' ' + (m.typeParams && m.typeParams.length ? '<' + m.typeParams.map(p => p.name).join(', ') + '> ' : '') + typeStr(m.returnType)).trim())), h('td', null, h('code', null, h('a', { href: '#', class: 'wg-jd-link', onClick: e => { e.preventDefault(); scrollTo(m); } }, m.name), '(' + paramsStr(m.params) + ')'), d && d.description ? h('div', { class: 'wg-jd-short' }, docHtml(firstSentence(d.description))) : null)); }));

      const detailEls = new Map();
      const scrollTo = node => { const el = detailEls.get(node); if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1200); } };
      const detail = (node, sigText, isMethod) => {
        const d = docOf(node);
        const el = h('div', { class: 'wg-jd-detail' },
          h('h3', null, link(node.name, node.nameLine || node.line)),
          h('pre', { class: 'wg-jd-sig' }, sigText),
          d && d.description ? h('div', { class: 'wg-jd-desc' }, docHtml(d.description)) : h('div', { class: 'wg-jd-nodoc' }, 'Keine Beschreibung (Javadoc-Kommentar /** … */ über der Deklaration ergänzen).'));
        if (d) {
          const params = d.tags.filter(t => t.tag === 'param'), ret = d.tags.find(t => t.tag === 'return'), throws = d.tags.filter(t => t.tag === 'throws' || t.tag === 'exception'), others = d.tags.filter(t => ['see', 'since', 'deprecated'].includes(t.tag));
          const dl = h('dl', { class: 'wg-jd-tags' });
          if (params.length) { dl.appendChild(h('dt', null, 'Parameter:')); for (const p of params) dl.appendChild(h('dd', null, h('code', null, p.name), ' – ', docHtml(p.text))); }
          if (ret && isMethod) { dl.appendChild(h('dt', null, 'Rückgabe:')); dl.appendChild(h('dd', null, docHtml(ret.text))); }
          if (throws.length) { dl.appendChild(h('dt', null, 'Löst aus:')); for (const t of throws) dl.appendChild(h('dd', null, h('code', null, t.name), t.text ? ' – ' : '', docHtml(t.text))); }
          for (const t of others) { dl.appendChild(h('dt', null, ({ see: 'Siehe auch', since: 'Seit', deprecated: 'Veraltet' })[t.tag] + ':')); dl.appendChild(h('dd', null, docHtml(t.text))); }
          if (dl.children.length) el.appendChild(dl);
          // Parameter ohne @param-Tag ergänzen (nur Namen)
          if (node.params && node.params.length && !params.length) el.appendChild(h('div', { class: 'wg-jd-nodoc' }, 'Parameter: ' + node.params.map(p => p.name).join(', ') + ' (ohne @param-Beschreibung)'));
        }
        detailEls.set(node, el); return el;
      };
      if (ctors.length) { sec.appendChild(h('h2', null, 'Konstruktoren – Details')); for (const c of ctors) sec.appendChild(detail(c, `${modsStr(c.modifiers)} ${c.name}(${paramsStr(c.params)})`.trim(), false)); }
      if (methods.length) { sec.appendChild(h('h2', null, 'Methoden – Details')); for (const m of methods) sec.appendChild(detail(m, `${modsStr(m.modifiers, isIf ? ['public', 'abstract'] : null)} ${m.typeParams && m.typeParams.length ? '<' + m.typeParams.map(p => p.name).join(', ') + '> ' : ''}${typeStr(m.returnType)} ${m.name}(${paramsStr(m.params)})`.trim(), true)); }
      if (!members.length && !(decl.enumConstants || []).length) sec.appendChild(h('div', { class: 'wg-jd-nodoc' }, 'Diese ' + kindWord + ' hat keine Mitglieder.'));
      root.appendChild(sec);
      for (const n of nested) { const ns = renderType(n, decl.name); ns.dataset.nested = n.name; }
      return sec;
    };
    for (const decl of unit.types) renderType(decl, '');
    if (!unit.types.length) root.appendChild(h('div', { class: 'wg-jd-nodoc' }, 'Keine Klasse in dieser Datei.'));
    return root;
  }

  WG.javadoc = { render, parseDoc, collectDocComments, typeStr };
})();
