/* W9K Worlds/W9K Classes – Auto-Layout für Java-Quelltext (wie „Auto-Layout“ in BlueJ/Greenfoot, Strg+Shift+I).
 *
 * Rückt jede Zeile nach der Blockstruktur neu ein (4 Leerzeichen je Ebene), ohne den Code selbst zu verändern:
 *  - Blöcke { … } +4, schließende Klammer auf Höhe der öffnenden Zeile; „{“ auf eigener Zeile (BlueJ-Stil) bleibt auf Höhe des Kopfes
 *  - if/else/for/while/do ohne Klammern: die nächste Anweisung +4
 *  - umbrochene Anweisungen und Parameterlisten: Fortsetzungszeilen +4 gegenüber dem Anweisungsbeginn
 *  - switch: case/default +4, Anweisungen darunter +8
 *  - Blockkommentare: „ * “-Zeilen um eine Stelle eingerückt; Textblöcke (""") bleiben unverändert
 *  - Leerzeichen am Zeilenende werden entfernt, Tabulatoren am Zeilenanfang durch Leerzeichen ersetzt
 * Reine Funktion (Zeilen → Zeilen), damit sie ohne Editor testbar ist.
 */
(function (root) {
  'use strict';
  const UNIT = 4;
  const sp = n => ' '.repeat(Math.max(0, n));

  /** Zerlegt eine Zeile in signifikante Zeichen (außerhalb von Strings/Kommentaren). state: 'code'|'comment'|'text' am Zeilenanfang */
  function scanLine(line, state) {
    const sig = []; // {ch, i}
    let st = state, i = 0, commentCol = -1;
    while (i < line.length) {
      if (st === 'comment') { const e = line.indexOf('*/', i); if (e < 0) { i = line.length; break; } st = 'code'; i = e + 2; continue; }
      if (st === 'text') { const e = line.indexOf('"""', i); if (e < 0) { i = line.length; break; } st = 'code'; sig.push({ ch: '"', i: e }); i = e + 3; continue; }
      const ch = line[i];
      if (ch === '/' && line[i + 1] === '/') break;
      if (ch === '/' && line[i + 1] === '*') { st = 'comment'; commentCol = i; i += 2; continue; }
      if (ch === '"' && line.startsWith('"""', i)) { st = 'text'; sig.push({ ch: '"', i }); i += 3; continue; }
      if (ch === '"' || ch === "'") { const q = ch; const s = i; i++; while (i < line.length && line[i] !== q) i += line[i] === '\\' ? 2 : 1; i++; sig.push({ ch: q, i: s }); continue; }
      if (!/\s/.test(ch)) sig.push({ ch, i });
      i++;
    }
    return { sig, end: st, commentCol };
  }

  const CONTROL_RE = /^(\}\s*)?(else\s+if|if|for|while|switch|synchronized|catch)\s*\(/;
  const BARE_CONTROL_RE = /^(\}\s*)?(else|do|try|finally)$/;
  const CASE_RE = /^(case\b|default\s*:)/;

  function layout(lines) {
    const out = new Array(lines.length);
    const stack = []; // {kind:'block'|'init'|'paren', open: Einrückung der öffnenden Zeile, inner: Einrückung des Inhalts, sw, inCase, isEnum}
    let state = 'code';
    let stmt = null;          // Einrückung der Zeile, mit der die aktuelle Anweisung begann (null = nächste Zeile beginnt neu)
    let ctrl = null;          // Einrückung eines Kopfes (if/for/…) ohne Klammer → nächste Zeile +4
    let prevSig = '';         // letztes signifikantes Zeichen (über Zeilen hinweg) – für „{“ als Array-Initialisierer
    let commentIndent = 0;
    let lastHead = { sw: false, en: false }; // switch/enum-Kopf, dessen „{“ auf der nächsten Zeile steht
    for (let n = 0; n < lines.length; n++) {
      const raw = lines[n].replace(/\s+$/, '');
      if (state === 'text') { out[n] = lines[n]; const sc = scanLine(lines[n], state); state = sc.end; if (state === 'code') updateFromSig(sc.sig, lines[n], leadOf(lines[n])); continue; }
      const t = raw.replace(/^\s+/, '');
      if (!t) { out[n] = ''; continue; }
      if (state === 'comment') {
        out[n] = sp(commentIndent + (t.startsWith('*') ? 1 : 3)) + t;
        const sc = scanLine(t, 'comment'); state = sc.end;
        if (state === 'code') updateFromSig(sc.sig, t, commentIndent);
        continue;
      }
      // ---- Einrückung dieser Zeile bestimmen
      const top = stack[stack.length - 1];
      let ind;
      const closer = /^[}\])]/.test(t);
      if (closer && top) ind = top.open;
      else if (top && top.kind !== 'block') ind = top.inner;
      else {
        const base = top ? top.inner + (top.sw && top.inCase && !CASE_RE.test(t) ? UNIT : 0) : 0;
        if (t.startsWith('{')) ind = ctrl !== null ? ctrl : stmt !== null ? stmt : base;
        else if (ctrl !== null) ind = ctrl + UNIT;
        else if (stmt !== null && !/^\/[/*]/.test(t)) ind = stmt + UNIT;
        else ind = base;
      }
      out[n] = sp(ind) + t;
      const sc = scanLine(t, 'code');
      if (sc.end === 'comment') commentIndent = ind + sc.commentCol;
      state = sc.end;
      if (!sc.sig.length) continue; // reine Kommentarzeile: Zustand unverändert
      updateFromSig(sc.sig, t, ind);
    }
    return out;

    function leadOf(s) { return s.match(/^\s*/)[0].length; }

    function updateFromSig(sig, t, ind) {
      if (!sig.length) return;
      ctrl = null;
      if (stmt === null) stmt = ind;
      const isCase = CASE_RE.test(t);
      for (const { ch } of sig) {
        const top = stack[stack.length - 1];
        if (ch === '{') {
          // Array-Initialisierer: „= {“, „, {“, „{ {“, „new int[] {“ – sonst Block (Klasse, Methode, Lambda, anonyme Klasse …)
          const kind = /[=,{\]]/.test(prevSig) ? 'init' : 'block';
          const open = t.startsWith('{') || (top && top.kind !== 'block') || stmt === null ? ind : stmt;
          stack.push({ kind, open, inner: open + UNIT, sw: /\bswitch\b/.test(t) || lastHead.sw, inCase: false, isEnum: /\benum\b/.test(t) || lastHead.en });
          lastHead = { sw: false, en: false };
          stmt = null;
        } else if (ch === '}') {
          while (stack.length && stack[stack.length - 1].kind === 'paren') stack.pop();
          stack.pop(); stmt = null;
        } else if (ch === '(' || ch === '[') {
          stack.push({ kind: 'paren', open: stmt !== null ? stmt : ind, inner: (stmt !== null ? stmt : ind) + UNIT });
        } else if (ch === ')' || ch === ']') {
          if (top && top.kind === 'paren') stack.pop();
        } else if (ch === ';') {
          if (!top || top.kind === 'block') { stmt = null; if (top && top.isEnum) top.isEnum = false; }
        } else if (ch === ':' && isCase && top && top.kind === 'block' && top.sw) {
          top.inCase = true; stmt = null;
        }
        prevSig = ch;
      }
      const top = stack[stack.length - 1];
      if (top && top.kind !== 'block') return;
      // switch/enum-Kopf ohne „{“ in derselben Zeile merken („{“ folgt auf eigener Zeile)
      if (!t.includes('{')) lastHead = { sw: /^switch\b/.test(t), en: /\benum\b/.test(t) };
      const last = sig[sig.length - 1].ch;
      if (last === ';' || last === '{' || last === '}') { stmt = null; return; }
      if (isCase && last === ':') { stmt = null; return; }
      if (/^@\w+(\.\w+)*(\s*\(.*\))?$/.test(t)) { stmt = null; return; }           // Annotation
      if (top && top.isEnum && last === ',') { stmt = null; return; }              // Enum-Konstanten untereinander
      const head = t.replace(/^\}\s*/, '');
      if ((CONTROL_RE.test(t) && last === ')') || BARE_CONTROL_RE.test(t) || /^else$/.test(head)) { ctrl = ind; stmt = null; return; }
      // sonst: Anweisung geht in der nächsten Zeile weiter (stmt bleibt)
    }
  }
  const api = { layout, scanLine };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.WG = root.WG || {}; root.WG.autoLayout = api; }
})(typeof window !== 'undefined' ? window : globalThis);
