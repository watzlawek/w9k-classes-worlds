/* bluej-code.js – Java-Code in interaktiven Arbeitsblättern im Stil des W9K-Classes-Editors (Standardschema „BlueJ“)
 * ERZEUGT von make_bluej_code.py aus W9K Classes (scanLine aus core/js/ide/autolayout.js, computeScopes aus core/js/ide/scopes.js,
 * Farben aus core/js/ide/colors.js) – nicht von Hand ändern, sondern Quelle ändern und neu erzeugen.
 *
 * Verwendung im Blatt (kein Netz, keine Bibliothek nötig):
 *   <pre class="java">public class Konto { … }</pre>          Quelltext normal HTML-escaped hineinschreiben (&lt; &gt; &amp;)
 *   Optionen: data-lines="false" (keine Zeilennummern), data-start="12" (erste Zeilennummer),
 *             data-scopes="false" (keine farbigen Blöcke), data-hl="3,5-7" (Zeilen hervorheben), data-copy="false"
 *   <textarea class="code-input"> bekommt ebenfalls einen Kopieren-Knopf.
 *   Nach dem Einsetzen neuer Inhalte (z. B. entschlüsselte Musterlösungen): BJCode.render(element)
 */
(function (root) {
  'use strict';
  var COLORS = {"hl": {"text": "#000000", "keyword": "#660033", "keyword2": "#cc0000", "type": "#cc0000", "string": "#337733", "number": "#000000", "atom": "#660033", "comment": "#999999", "javadoc": "#000099", "meta": "#808080", "def": "#000000"}, "sc": {"class": "#e1f8e1", "method": "#fafab4", "if": "#e6e6fa", "loop": "#f8e1f0", "block": "#ececec", "body": "#ffffff", "border": "#cdcdc4"}, "ed": {"bg": "#ffffff", "gutterBg": "#f7f7f7", "gutterBorder": "#dddddd", "gutterFg": "#999999", "activeline": "#e8f2ff", "activelineSc": "rgba(40, 110, 220, .07)", "selection": "#d7d4f0", "cursor": "#000000", "bracketFg": "#00bb00", "bracketBg": "transparent"}};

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

  var lead = s => { let n = 0; for (var c of s) { if (c === ' ') n++; else if (c === '\t') n += 4 - (n % 4); else break; } return n; };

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

  function findHead(lines, n) {
    let k = n - 1;
    while (k >= 0 && (!lines[k].trim() || /^\s*(\/\/|\*|\/\*)/.test(lines[k]))) k--;
    if (k < 0) return n;
    // mehrzeiliger Kopf: zurück bis zur Zeile nach dem letzten ; { }
    let s = k;
    while (s > 0) { const p = lines[s - 1].trim(); if (!p || /[;{}]\s*(\/\/.*)?$/.test(p) || /^\s*(\/\/|\*|\/\*|@)/.test(lines[s - 1])) break; s--; }
    return s;
  }

  // ---------------------------------------------------------------- Syntaxfarben (Rollen wie Modus wg-java, Standardschema BlueJ)
  var KW2 = set('class interface enum record extends implements import package throws');
  var PRIM = set('byte short int long float double boolean char void var');
  var ATOM = set('true false null');
  var KW = set('abstract assert break case catch const continue default do else final finally for goto if instanceof native new ' +
    'private protected public return static strictfp super switch synchronized this throw transient try volatile while');
  function set(s) { var o = {}; s.split(' ').forEach(function (w) { o[w] = 1; }); return o; }
  function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  /** Quelltext → Liste von [Klasse|null, Text] */
  function tokenize(src) {
    var out = [], i = 0, n = src.length, m;
    var re = {
      jd: /\/\*\*(?!\/)[\s\S]*?(\*\/|$)/y, bc: /\/\*[\s\S]*?(\*\/|$)/y, lc: /\/\/[^\n]*/y,
      tb: /"""[\s\S]*?("""|$)/y, str: /"(?:[^"\\\n]|\\.)*"?/y, chr: /'(?:[^'\\\n]|\\.)*'?/y,
      num: /(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|(?:\d[\d_]*\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)[lLfFdD]?/y,
      ann: /@[A-Za-z_$][\w$]*/y, id: /[A-Za-z_$][\w$]*/y
    };
    function take(r) { r.lastIndex = i; var x = r.exec(src); return x && x.index === i ? x[0] : null; }
    while (i < n) {
      var c = src[i], t;
      if ((t = take(re.jd))) out.push(['jd', t]);
      else if ((t = take(re.bc))) out.push(['com', t]);
      else if ((t = take(re.lc))) out.push(['com', t]);
      else if (src.substr(i, 3) === '"""' && (t = take(re.tb))) out.push(['str', t]);
      else if (c === '"' && (t = take(re.str))) out.push(['str', t]);
      else if (c === "'" && (t = take(re.chr))) out.push(['str', t]);
      else if (/[0-9.]/.test(c) && (t = take(re.num)) && /\d/.test(t)) out.push(['num', t]);
      else if (c === '@' && (t = take(re.ann)) && t !== '@interface') out.push(['meta', t]);
      else if ((t = take(re.id))) out.push([KW2[t] ? 'kw2' : PRIM[t] ? 'type' : ATOM[t] ? 'atom' : KW[t] ? 'kw' : null, t]);
      else { t = c; out.push([null, t]); }
      i += t.length;
    }
    return out;
  }
  /** Tokens → HTML je Zeile (Spans enden an Zeilenumbrüchen) */
  function highlightLines(src) {
    var lines = [''];
    tokenize(src).forEach(function (tk) {
      tk[1].split('\n').forEach(function (part, k) {
        if (k > 0) lines.push('');
        if (part) lines[lines.length - 1] += tk[0] ? '<span class="bj-' + tk[0] + '">' + esc(part) + '</span>' : esc(part);
      });
    });
    return lines;
  }
  function parseHl(s) {
    var r = {}; (s || '').split(',').forEach(function (p) { var m = /^\s*(\d+)\s*(?:-\s*(\d+))?\s*$/.exec(p); if (m) for (var k = +m[1]; k <= +(m[2] || m[1]); k++) r[k] = 1; });
    return r;
  }

  // ---------------------------------------------------------------- Kopieren (Zwischenablage, mit Rückfall für file:// und alte Browser)
  function copyText(text, btn) {
    function done(ok) {
      btn.classList.add(ok ? 'copied' : 'failed'); btn.textContent = ok ? 'Kopiert' : 'Bitte markieren + Strg/⌘+C';
      setTimeout(function () { btn.classList.remove('copied', 'failed'); btn.textContent = 'Kopieren'; }, 1600);
    }
    function fallback() {
      var ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;'; document.body.appendChild(ta); ta.select();
      var ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      ta.remove(); done(ok);
    }
    try { if (navigator.clipboard && window.isSecureContext) { navigator.clipboard.writeText(text).then(function () { done(true); }, fallback); return; } } catch (e) { }
    fallback();
  }
  function copyButton(getText) {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'bj-copy'; b.textContent = 'Kopieren';
    b.setAttribute('aria-label', 'Code in die Zwischenablage kopieren');
    b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); copyText(getText(), b); });
    return b;
  }

  // ---------------------------------------------------------------- Darstellung
  function renderPre(pre) {
    if (pre.dataset.bjDone) return;
    var src = pre.textContent.replace(/\r\n?/g, '\n').replace(/^\n+|\s+$/g, '').replace(/\t/g, '    ');
    var lines = src.split('\n'), html = highlightLines(src);
    var start = parseInt(pre.dataset.start || '1', 10) || 1, hl = parseHl(pre.dataset.hl);
    var showLines = pre.dataset.lines !== 'false', showScopes = pre.dataset.scopes !== 'false' && !!scanLine;
    var box = document.createElement('div'); box.className = 'bj-code' + (showLines ? '' : ' bj-nolines');
    var scroll = document.createElement('div'); scroll.className = 'bj-scroll';
    var gutter = document.createElement('div'); gutter.className = 'bj-gutter'; gutter.setAttribute('aria-hidden', 'true');
    var nums = []; for (var k = 0; k < lines.length; k++) nums.push(String(start + k)); gutter.textContent = nums.join('\n');
    var inner = document.createElement('div'); inner.className = 'bj-inner';
    var layer = document.createElement('div'); layer.className = 'bj-layer'; layer.setAttribute('aria-hidden', 'true');
    var parts = [];
    var place = function (cls, col, a, b, padTop) {
      parts.push('<div class="' + cls + '" style="left:calc(' + col + 'ch - 3px);top:calc(var(--bj-pad) + ' + a + ' * var(--bj-lh) - ' + (padTop || 0) +
        'px);height:calc(' + (b - a + 1) + ' * var(--bj-lh) + ' + (padTop || 0) + 'px)"></div>');
    };
    if (showScopes) computeScopes(lines).forEach(function (s) {
      place('bj-scope bj-scope-' + s.kind, s.col, s.head, s.close, 3);
      if (s.close - 1 >= s.open + 1) place('bj-scope-body', s.body, s.open + 1, s.close - 1, 2);
    });
    Object.keys(hl).forEach(function (ln) { var i = +ln - start; if (i >= 0 && i < lines.length) parts.push('<div class="bj-hl" style="top:calc(var(--bj-pad) + ' + i + ' * var(--bj-lh))"></div>'); });
    layer.innerHTML = parts.join('');
    var code = document.createElement('pre'); code.className = 'bj-text'; code.innerHTML = html.join('\n') + '\n';
    inner.appendChild(layer); inner.appendChild(code);
    if (showLines) scroll.appendChild(gutter);
    scroll.appendChild(inner); box.appendChild(scroll);
    if (pre.dataset.copy !== 'false') box.appendChild(copyButton(function () { return src + '\n'; }));
    box.dataset.bjDone = '1';
    pre.replaceWith(box);
  }
  function renderInput(ta) {
    if (ta.dataset.bjDone) return; ta.dataset.bjDone = '1';
    var wrap = document.createElement('div'); wrap.className = 'bj-input-wrap';
    ta.parentNode.insertBefore(wrap, ta); wrap.appendChild(ta);
    wrap.appendChild(copyButton(function () { return ta.value; }));
  }
  function render(root) {
    root = root || document;
    Array.prototype.forEach.call(root.querySelectorAll('pre.java:not([data-bj-done])'), renderPre);
    Array.prototype.forEach.call(root.querySelectorAll('textarea.code-input:not([data-bj-done])'), renderInput);
  }
  root.BJCode = { render: render, tokenize: tokenize, computeScopes: computeScopes, copyText: copyText };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { render(document); });
  else render(document);
})(window);
