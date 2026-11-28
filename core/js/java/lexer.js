/* W9K Worlds – Java lexer
 * Teil von W9K Worlds/W9K Classes (GPL-3.0-or-later mit Classpath Exception, siehe NOTICE.md).
 */
(function () {
  'use strict';
  window.WG = window.WG || {};

  const KEYWORDS = new Set([
    'abstract', 'assert', 'boolean', 'break', 'byte', 'case', 'catch', 'char', 'class', 'const',
    'continue', 'default', 'do', 'double', 'else', 'enum', 'extends', 'final', 'finally', 'float',
    'for', 'goto', 'if', 'implements', 'import', 'instanceof', 'int', 'interface', 'long', 'native',
    'new', 'package', 'private', 'protected', 'public', 'return', 'short', 'static', 'strictfp',
    'super', 'switch', 'synchronized', 'this', 'throw', 'throws', 'transient', 'try', 'void',
    'volatile', 'while', 'true', 'false', 'null'
  ]);

  // longest operators first
  const OPERATORS = [
    '>>>=', '<<=', '>>=', '>>>', '...', '->', '::', '++', '--', '&&', '||', '==', '!=', '<=', '>=',
    '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<', '>>',
    '+', '-', '*', '/', '%', '=', '<', '>', '!', '~', '?', ':', ';', ',', '.', '(', ')', '[', ']',
    '{', '}', '&', '|', '^', '@'
  ];

  class JavaSyntaxError extends Error {
    constructor(message, line, col, file) {
      super(message);
      this.name = 'JavaSyntaxError';
      this.line = line; this.col = col; this.file = file;
    }
  }

  function isIdentStart(c) { return /[A-Za-z_$À-￿]/.test(c); }
  function isIdentPart(c) { return /[A-Za-z0-9_$À-￿]/.test(c); }
  function isDigit(c) { return c >= '0' && c <= '9'; }

  function lex(src, file) {
    const toks = [];
    let i = 0, line = 1, col = 1;
    const n = src.length;
    function err(msg) { throw new JavaSyntaxError(msg, line, col, file); }
    function adv(k) {
      for (let j = 0; j < k; j++) {
        if (src[i] === '\n') { line++; col = 1; } else col++;
        i++;
      }
    }
    function push(type, value, sl, sc, extra) {
      const t = { type, value, line: sl, col: sc, endLine: line, endCol: col };
      if (extra) Object.assign(t, extra);
      toks.push(t);
    }
    while (i < n) {
      const c = src[i];
      // whitespace
      if (c === ' ' || c === '\t' || c === '\r' || c === '\n' || c === '\f') { adv(1); continue; }
      // comments
      if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') adv(1); continue; }
      if (c === '/' && src[i + 1] === '*') {
        const sl = line, sc = col; adv(2);
        while (i < n && !(src[i] === '*' && src[i + 1] === '/')) adv(1);
        if (i >= n) { line = sl; col = sc; err('Kommentar wurde nicht geschlossen (*/ fehlt)'); }
        adv(2); continue;
      }
      const sl = line, sc = col;
      // identifiers / keywords
      if (isIdentStart(c)) {
        let j = i; while (j < n && isIdentPart(src[j])) j++;
        const word = src.slice(i, j); adv(j - i);
        if (KEYWORDS.has(word)) push('keyword', word, sl, sc); else push('ident', word, sl, sc);
        continue;
      }
      // numbers
      if (isDigit(c) || (c === '.' && isDigit(src[i + 1] || ''))) {
        let j = i; let isFloat = false; let text;
        if (c === '0' && (src[i + 1] === 'x' || src[i + 1] === 'X')) {
          j += 2; while (j < n && /[0-9a-fA-F_]/.test(src[j])) j++;
          text = src.slice(i, j).replace(/_/g, '');
          let kind = 'int';
          if (src[j] === 'l' || src[j] === 'L') { kind = 'long'; j++; }
          adv(j - i);
          push('number', kind === 'long' ? Number(BigInt.asIntN(64, BigInt(text))) : (parseInt(text, 16) | 0), sl, sc, { kind });
          continue;
        }
        if (c === '0' && (src[i + 1] === 'b' || src[i + 1] === 'B')) {
          j += 2; while (j < n && /[01_]/.test(src[j])) j++;
          text = src.slice(i + 2, j).replace(/_/g, '');
          let kind = 'int';
          if (src[j] === 'l' || src[j] === 'L') { kind = 'long'; j++; }
          adv(j - i);
          push('number', parseInt(text, 2) | 0, sl, sc, { kind });
          continue;
        }
        while (j < n && /[0-9_]/.test(src[j])) j++;
        if (src[j] === '.' && isDigit(src[j + 1] || '')) { isFloat = true; j++; while (j < n && /[0-9_]/.test(src[j])) j++; }
        else if (src[j] === '.' && !isIdentStart(src[j + 1] || ' ')) { isFloat = true; j++; }
        if (src[j] === 'e' || src[j] === 'E') {
          let k = j + 1; if (src[k] === '+' || src[k] === '-') k++;
          if (isDigit(src[k] || '')) { isFloat = true; j = k; while (j < n && isDigit(src[j])) j++; }
        }
        text = src.slice(i, j).replace(/_/g, '');
        let kind = isFloat ? 'double' : 'int';
        const suf = src[j];
        if (suf === 'f' || suf === 'F') { kind = 'float'; j++; }
        else if (suf === 'd' || suf === 'D') { kind = 'double'; j++; }
        else if (suf === 'l' || suf === 'L') { kind = 'long'; j++; }
        adv(j - i);
        let value;
        if (kind === 'int') {
          const big = BigInt(text.startsWith('0') && text.length > 1 ? '0o' + text.slice(1) : text);
          if (big > 2147483648n) { line = sl; col = sc; err('Ganzzahl zu groß für int: ' + text); }
          value = Number(BigInt.asIntN(32, big));
        } else if (kind === 'long') {
          value = Number(BigInt.asIntN(64, BigInt(text)));
        } else value = parseFloat(text);
        push('number', value, sl, sc, { kind, text });
        continue;
      }
      // text block
      if (c === '"' && src[i + 1] === '"' && src[i + 2] === '"') {
        adv(3);
        while (i < n && src[i] !== '\n') adv(1);
        adv(1);
        let raw = '';
        while (i < n && !(src[i] === '"' && src[i + 1] === '"' && src[i + 2] === '"')) { raw += src[i]; adv(1); }
        if (i >= n) { line = sl; col = sc; err('Textblock wurde nicht geschlossen'); }
        adv(3);
        // strip common indentation
        const lines = raw.split('\n');
        let minIndent = Infinity;
        for (const l of lines) { if (l.trim() === '' ) continue; const m = l.match(/^\s*/)[0].length; if (m < minIndent) minIndent = m; }
        if (minIndent === Infinity) minIndent = 0;
        const value = lines.map(l => l.slice(minIndent).replace(/\s+$/, '')).join('\n');
        push('string', unescape(value), sl, sc);
        continue;
      }
      // string
      if (c === '"') {
        adv(1); let s = '';
        while (i < n && src[i] !== '"') {
          if (src[i] === '\n') { line = sl; col = sc; err('Zeichenkette wurde nicht geschlossen (" fehlt)'); }
          if (src[i] === '\\') { s += src[i] + src[i + 1]; adv(2); } else { s += src[i]; adv(1); }
        }
        if (i >= n) { line = sl; col = sc; err('Zeichenkette wurde nicht geschlossen (" fehlt)'); }
        adv(1);
        push('string', unescape(s), sl, sc);
        continue;
      }
      // char
      if (c === "'") {
        adv(1); let s = '';
        while (i < n && src[i] !== "'") {
          if (src[i] === '\n') { line = sl; col = sc; err("Zeichenliteral wurde nicht geschlossen (' fehlt)"); }
          if (src[i] === '\\') { s += src[i] + src[i + 1]; adv(2); } else { s += src[i]; adv(1); }
        }
        if (i >= n) { line = sl; col = sc; err("Zeichenliteral wurde nicht geschlossen (' fehlt)"); }
        adv(1);
        const v = unescape(s);
        if (v.length !== 1) { line = sl; col = sc; err('Ungültiges Zeichenliteral: \'' + s + '\' (genau ein Zeichen erwartet, für Text " verwenden)'); }
        push('char', v.charCodeAt(0), sl, sc);
        continue;
      }
      // operators
      let matched = null;
      for (const op of OPERATORS) { if (src.startsWith(op, i)) { matched = op; break; } }
      if (matched) { adv(matched.length); push('op', matched, sl, sc); continue; }
      err('Unerwartetes Zeichen: ' + JSON.stringify(c));
    }
    toks.push({ type: 'eof', value: '<EOF>', line, col, endLine: line, endCol: col });
    return toks;
  }

  function unescape(s) {
    return s.replace(/\\(u+[0-9a-fA-F]{4}|[0-7]{1,3}|.)/g, (m, e) => {
      if (e[0] === 'u') return String.fromCharCode(parseInt(e.replace(/^u+/, ''), 16));
      if (/^[0-7]+$/.test(e)) return String.fromCharCode(parseInt(e, 8));
      switch (e) {
        case 'n': return '\n'; case 't': return '\t'; case 'r': return '\r'; case 'b': return '\b';
        case 'f': return '\f'; case 's': return ' '; case '0': return '\0';
        case '"': return '"'; case "'": return "'"; case '\\': return '\\';
        default: return e;
      }
    });
  }

  WG.lex = lex;
  WG.JavaSyntaxError = JavaSyntaxError;
  WG.JAVA_KEYWORDS = KEYWORDS;
})();
