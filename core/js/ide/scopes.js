/* W9K Worlds/W9K Classes – farbige Blöcke im Editor (Scope-Hervorhebung wie in BlueJ/Greenfoot).
 * Klasse grün, Methode gelb, Schleife rosa, if/else/switch blau-violett, sonstige Blöcke grau.
 * Jeder Block wird als Fläche ab der Einrückung seines Kopfes gezeichnet; der Rumpf (Zeilen zwischen den Klammern) ab
 * seiner Einrückung wieder in der Grundfarbe – so entstehen die verschachtelten „Kästen“.
 * computeScopes(lines) ist eine reine Funktion; ScopeLayer zeichnet in einer Ebene hinter dem CodeMirror-Text.
 */
(function (root) {
  'use strict';
  const scanLine = (root.WG && root.WG.autoLayout && root.WG.autoLayout.scanLine) || (typeof require !== 'undefined' ? require('./autolayout.js').scanLine : null);
  const lead = s => { let n = 0; for (const c of s) { if (c === ' ') n++; else if (c === '\t') n += 4 - (n % 4); else break; } return n; };

  function kindOf(head, parentKind) {
    const h = head.replace(/^\}\s*/, '');
    if (/^(@\w+(\([^)]*\))?\s*)*([\w<>\[\],.?\s]*\s)?(class|interface|enum|record)\s+\w/.test(h) || /\b(class|interface|enum)\s+\w+[^(]*$/.test(h)) return 'class';
    if (/\bnew\s+[\w.]+(<[^>]*>)?\s*\([^)]*\)\s*$/.test(h)) return 'class'; // anonyme Klasse
    if (/^(for|while|do)\b/.test(h) || /^\}?\s*while\b/.test(h)) return 'loop';
    if (/^(if|else|switch|case|default)\b/.test(h)) return 'if';
    if (/^(try|catch|finally|synchronized)\b/.test(h)) return 'block';
    if (parentKind === 'class' && /\)\s*(throws\s+[\w.,\s]+)?$/.test(h) && !/=/.test(h.split('(')[0])) return 'method';
    if (parentKind === 'class' && /^static$/.test(h)) return 'method';
    return 'block';
  }

  /** Blöcke: {kind, head (erste Zeile inkl. vorangestelltem Javadoc/Annotation), open, close, col (Einrückung des Kopfes), body (Einrückung des Rumpfs)} */
  function computeScopes(lines) {
    const out = [], stack = [];
    let state = 'code', prevSig = '', stmtStart = null, headText = '';
    for (let n = 0; n < lines.length; n++) {
      const line = lines[n];
      const sc = scanLine(line, state); state = sc.end;
      if (!sc.sig.length) continue;
      const t = line.trim();
      if (stmtStart === null) { stmtStart = n; headText = ''; }
      for (const { ch, i } of sc.sig) {
        if (ch === '{') {
          if (stmtStart === null) stmtStart = n; // z. B. „} else {“: nach „}“ beginnt in derselben Zeile ein neuer Kopf
          const top = stack[stack.length - 1];
          const init = /[=,{\]]/.test(prevSig) || (top && top.init);
          const headLine = t.startsWith('{') && stmtStart === n ? findHead(lines, n) : stmtStart;
          const head = (headLine === n ? line.slice(0, i) : lines.slice(headLine, n).map(l => l.trim()).join(' ') + ' ' + line.slice(0, i)).trim();
          const kind = init ? null : kindOf(head || headText, top ? top.kind : null);
          stack.push({ kind, init, open: n, head: headLine, col: lead(lines[headLine]), headText: head });
          stmtStart = null;
        } else if (ch === '}') {
          const s = stack.pop();
          if (s && s.kind) {
            let first = s.head;
            if (s.kind === 'class' || s.kind === 'method') while (first > 0 && /^\s*(\/\*\*|\/\*|\*|\*\/|@\w)/.test(lines[first - 1]) && lines[first - 1].trim()) first--;
            let body = Infinity;
            for (let k = s.open + 1; k < n; k++) if (lines[k].trim()) body = Math.min(body, lead(lines[k]));
            if (body === Infinity || body <= s.col) body = s.col + 4;
            out.push({ kind: s.kind, head: first, open: s.open, close: n, col: Math.min(s.col, first < s.head ? lead(lines[first]) : s.col), body, depth: stack.length });
          }
          stmtStart = null;
        } else if (ch === ';') {
          const top = stack[stack.length - 1];
          if (!top || !top.init) stmtStart = null;
        }
        prevSig = ch;
      }
      // Zeilenende ohne ; { } → Anweisung/Kopf geht weiter
    }
    // äußere Blöcke zuerst zeichnen (nach Beginn sortiert, bei Gleichstand der größere zuerst)
    out.sort((a, b) => a.head - b.head || b.close - a.close);
    return out;
  }
  /** „{“ steht allein am Zeilenanfang: Kopf ist die vorige Code-Zeile (über Kommentare/Leerzeilen hinweg) */
  function findHead(lines, n) {
    let k = n - 1;
    while (k >= 0 && (!lines[k].trim() || /^\s*(\/\/|\*|\/\*)/.test(lines[k]))) k--;
    if (k < 0) return n;
    // mehrzeiliger Kopf: zurück bis zur Zeile nach dem letzten ; { }
    let s = k;
    while (s > 0) { const p = lines[s - 1].trim(); if (!p || /[;{}]\s*(\/\/.*)?$/.test(p) || /^\s*(\/\/|\*|\/\*|@)/.test(lines[s - 1])) break; s--; }
    return s;
  }

  const COLORS = ['class', 'method', 'loop', 'if', 'block'];

  class ScopeLayer {
    constructor(cm) {
      this.cm = cm; this.enabled = false; this.timer = null;
      this.layer = document.createElement('div'); this.layer.className = 'wg-scope-layer';
      const ls = cm.display.lineSpace; ls.insertBefore(this.layer, ls.firstChild);
      const later = () => this.schedule();
      cm.on('changes', later); cm.on('swapDoc', later); cm.on('refresh', later);
      // CodeMirror verschiebt die Ebene mit den Zeilen (mover) um viewOffset, sobald oben Zeilen nicht gerendert sind
      // (lange Dateien). Die Blöcke liegen in Dokument-Koordinaten – daher die Ebene sofort um viewOffset zurückschieben.
      const sync = () => this.syncOffset();
      cm.on('viewportChange', sync); cm.on('update', sync);
    }
    syncOffset() { const off = (this.cm.display && this.cm.display.viewOffset) || 0; const v = -off + 'px'; if (this.layer.style.top !== v) this.layer.style.top = v; }
    setEnabled(on) { this.enabled = !!on; this.cm.getWrapperElement().classList.toggle('wg-scopes', this.enabled); if (!on) this.layer.innerHTML = ''; else this.render(); }
    schedule() { if (!this.enabled) return; clearTimeout(this.timer); this.timer = setTimeout(() => this.render(), 60); }
    render() {
      if (!this.enabled) return;
      const cm = this.cm, doc = cm.getDoc();
      const lines = []; doc.eachLine(l => { lines.push(l.text); });
      if (!lines.length || !scanLine) { this.layer.innerHTML = ''; return; }
      const scopes = computeScopes(lines);
      const cw = cm.defaultCharWidth(), x0 = cm.charCoords({ line: 0, ch: 0 }, 'local').left;
      const top = ln => cm.heightAtLine(ln, 'local');
      const bottom = ln => ln + 1 < lines.length ? cm.heightAtLine(ln + 1, 'local') : cm.heightAtLine(ln, 'local') + cm.defaultTextHeight();
      const frag = document.createDocumentFragment();
      // pad: Blockfläche beginnt etwas oberhalb der Kopfzeile, damit z. B. „/**“ nicht am Rahmen klebt
      const box = (cls, col, a, b, pad) => { const d = document.createElement('div'); d.className = cls; const y = Math.max(0, top(a) - (pad || 0)); d.style.left = Math.max(0, x0 + col * cw - 3) + 'px'; d.style.top = y + 'px'; d.style.height = Math.max(0, bottom(b) - y) + 'px'; frag.appendChild(d); };
      // Zeichenreihenfolge: Elternblock (Fläche, dann Rumpf) vor seinen Kindern
      for (const s of scopes) {
        box('wg-scope wg-scope-' + s.kind, s.col, s.head, s.close, 3);
        if (s.close - 1 >= s.open + 1) box('wg-scope-body', s.body, s.open + 1, s.close - 1, 2);
      }
      this.layer.innerHTML = ''; this.layer.appendChild(frag); this.syncOffset();
    }
  }

  const api = { computeScopes, ScopeLayer, COLORS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.WG = root.WG || {}; root.WG.scopes = api; }
})(typeof window !== 'undefined' ? window : globalThis);
