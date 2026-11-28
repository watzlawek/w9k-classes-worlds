/* KI-Werkstatt – Rechenkern (ohne Oberfläche, läuft im Browser und in Node für Tests).
 *
 * Rechnet bitgleich wie das Java-Projekt MensaBot (Woerterbuch, Klassifikator, Netz, Bewertung):
 *  – java.util.Random nachgebaut (48-Bit-LCG, nextDouble, nextInt),
 *  – exp nach fdlibm (= Java StrictMath.exp, = V8 Math.exp), unabhängig vom Browser,
 *  – alle Summen skalar in derselben Schleifenreihenfolge wie Netz.java.
 * Spezifikation: Q2/KI-MensaBot/Spezifikation-KI-Werkstatt-WebBlueJ.md, § 8.
 */
(function (root, factory) {
  const k = factory();
  if (typeof module === 'object' && module.exports) module.exports = k;
  else { root.WG = root.WG || {}; root.WG.kiw = root.WG.kiw || {}; root.WG.kiw.kern = k; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ------------------------------------------------------------ java.util.Random
  const MULT = 0x5DEECE66Dn, ADD = 0xBn, MASK = (1n << 48n) - 1n;
  class JavaRandom {
    constructor(seed) { this.seed = (BigInt.asIntN(64, BigInt(seed)) ^ MULT) & MASK; }
    next(bits) {
      this.seed = (this.seed * MULT + ADD) & MASK;
      return Number(BigInt.asIntN(32, this.seed >> BigInt(48 - bits)));
    }
    nextDouble() { return (this.next(26) * 134217728 + this.next(27)) * 1.1102230246251565e-16; } // 2^-53, exakt
    nextInt(bound) {
      if (!(bound > 0)) throw new Error('bound must be positive');
      if ((bound & -bound) === bound) return Number((BigInt(bound) * BigInt(this.next(31))) >> 31n);
      let bits, val;
      do { bits = this.next(31); val = bits % bound; } while (((bits - val + (bound - 1)) | 0) < 0);
      return val;
    }
  }

  // ------------------------------------------------------------ exp nach fdlibm (e_exp.c)
  const buf = new ArrayBuffer(8), f64 = new Float64Array(buf), u32 = new Uint32Array(buf);
  const LE = (() => { f64[0] = 1; return u32[1] === 0x3ff00000; })();
  const HI = LE ? 1 : 0, LO = LE ? 0 : 1;
  const hiWord = x => { f64[0] = x; return u32[HI] | 0; };
  const loWord = x => { f64[0] = x; return u32[LO]; };
  const ln2HI = [6.93147180369123816490e-01, -6.93147180369123816490e-01];
  const ln2LO = [1.90821492927058770002e-10, -1.90821492927058770002e-10];
  const halF = [0.5, -0.5];
  const huge = 1.0e+300, twom1000 = 9.33263618503218878990e-302;
  const o_threshold = 7.09782712893383973096e+02, u_threshold = -7.45133219101941108420e+02;
  const invln2 = 1.44269504088896338700e+00;
  const P1 = 1.66666666666666019037e-01, P2 = -2.77777777770155933842e-03, P3 = 6.61375632143793436117e-05,
    P4 = -1.65339022054652515390e-06, P5 = 4.13813679705723846039e-08;
  function exp(x) {
    let hi = 0, lo = 0, k = 0;
    let hx = hiWord(x);
    const xsb = (hx >>> 31) & 1;
    hx &= 0x7fffffff;
    if (hx >= 0x40862E42) {
      if (hx >= 0x7ff00000) { if (((hx & 0xfffff) | loWord(x)) !== 0) return x + x; return xsb === 0 ? x : 0.0; }
      if (x > o_threshold) return huge * huge;
      if (x < u_threshold) return twom1000 * twom1000;
    }
    if (hx > 0x3fd62e42) {
      if (hx < 0x3FF0A2B2) { hi = x - ln2HI[xsb]; lo = ln2LO[xsb]; k = 1 - xsb - xsb; }
      else { k = Math.trunc(invln2 * x + halF[xsb]); const t = k; hi = x - t * ln2HI[0]; lo = t * ln2LO[0]; }
      x = hi - lo;
    } else if (hx < 0x3e300000) {
      if (huge + x > 1.0) return 1.0 + x;
    } else k = 0;
    const t = x * x;
    const c = x - t * (P1 + t * (P2 + t * (P3 + t * (P4 + t * P5))));
    if (k === 0) return 1.0 - ((x * c) / (c - 2.0) - x);
    const y = 1.0 - ((lo - (x * c) / (2.0 - c)) - hi);
    f64[0] = y;
    if (k >= -1021) { u32[HI] = (u32[HI] + (k << 20)) >>> 0; return f64[0]; }
    u32[HI] = (u32[HI] + ((k + 1000) << 20)) >>> 0; return f64[0] * twom1000;
  }

  // ------------------------------------------------------------ Daten
  const KLASSEN = ['positiv', 'neutral', 'negativ'];

  /** R1: Kleinbuchstaben; Wörter = Folgen aus a–z, ä, ö, ü, ß; alles andere trennt */
  function istBuchstabe(c) { return (c >= 'a' && c <= 'z') || 'äöüß'.indexOf(c) >= 0; }
  function tokenisiere(text) {
    const s = String(text).toLowerCase(), out = []; let wort = '';
    for (let i = 0; i < s.length; i++) { const c = s.charAt(i); if (istBuchstabe(c)) wort += c; else { if (wort.length > 0) out.push(wort); wort = ''; } }
    if (wort.length > 0) out.push(wort);
    return out;
  }

  /** R2/R3: Wörterbuch in Reihenfolge des ersten Auftretens; Merkmale binär (oder Häufigkeit) */
  class Woerterbuch {
    constructor() { this.woerter = []; this.index = new Map(); }
    fuegeHinzu(tokens) { for (const w of tokens) if (!this.index.has(w)) { this.index.set(w, this.woerter.length); this.woerter.push(w); } }
    gibGroesse() { return this.woerter.length; }
    gibIndex(w) { const i = this.index.get(w); return i === undefined ? -1 : i; }
    gibMerkmale(tokens, modus) {
      const v = new Array(this.woerter.length).fill(0);
      for (const w of tokens) { const i = this.gibIndex(w); if (i >= 0) v[i] = modus === 'anzahl' ? v[i] + 1 : 1.0; }
      return v;
    }
  }

  function klassenNummer(label, klassen) { return (klassen || KLASSEN).indexOf(label); }
  function zielVektor(label, klassen) { const k = klassen || KLASSEN; const z = new Array(k.length).fill(0); const n = k.indexOf(label); if (n >= 0) z[n] = 1.0; return z; }
  /** R6: Argmax, bei Gleichstand die kleinere Klassennummer */
  function gibKlasse(a) { let m = 0; for (let i = 1; i < a.length; i++) if (a[i] > a[m]) m = i; return m; }

  // ------------------------------------------------------------ Netz (wie Netz.java)
  function sigmoid(x) { return 1.0 / (1.0 + exp(-x)); }
  function neuron(e, g, b) { let z = b; for (let i = 0; i < e.length; i++) z = z + e[i] * g[i]; return sigmoid(z); }

  class Netz {
    constructor(nEin, nVerdeckt, nAus, startwert) {
      const r = new JavaRandom(startwert);
      const mat = (a, b) => Array.from({ length: a }, () => new Array(b).fill(0));
      this.w1 = mat(nVerdeckt, nEin); this.b1 = new Array(nVerdeckt).fill(0);
      this.w2 = mat(nAus, nVerdeckt); this.b2 = new Array(nAus).fill(0);
      for (let j = 0; j < nVerdeckt; j++) for (let i = 0; i < nEin; i++) this.w1[j][i] = r.nextDouble() - 0.5;
      for (let j = 0; j < nVerdeckt; j++) this.b1[j] = r.nextDouble() - 0.5;
      for (let k = 0; k < nAus; k++) for (let j = 0; j < nVerdeckt; j++) this.w2[k][j] = r.nextDouble() - 0.5;
      for (let k = 0; k < nAus; k++) this.b2[k] = r.nextDouble() - 0.5;
      this.verdeckt = null;
    }
    vorwaerts(e) {
      const v = this.verdeckt = new Array(this.w1.length);
      for (let j = 0; j < this.w1.length; j++) v[j] = neuron(e, this.w1[j], this.b1[j]);
      const a = new Array(this.w2.length);
      for (let k = 0; k < this.w2.length; k++) a[k] = neuron(v, this.w2[k], this.b2[k]);
      return a;
    }
    trainiereSchritt(e, ziel, lr) {
      const aus = this.vorwaerts(e), v = this.verdeckt;
      let fehler = 0; const dA = new Array(aus.length);
      for (let k = 0; k < aus.length; k++) { fehler = fehler + (aus[k] - ziel[k]) * (aus[k] - ziel[k]); dA[k] = (aus[k] - ziel[k]) * aus[k] * (1 - aus[k]); }
      const dV = new Array(v.length);
      for (let j = 0; j < v.length; j++) { let s = 0; for (let k = 0; k < aus.length; k++) s = s + dA[k] * this.w2[k][j]; dV[j] = s * v[j] * (1 - v[j]); }
      for (let k = 0; k < aus.length; k++) { for (let j = 0; j < v.length; j++) this.w2[k][j] = this.w2[k][j] - lr * dA[k] * v[j]; this.b2[k] = this.b2[k] - lr * dA[k]; }
      for (let j = 0; j < v.length; j++) {
        const row = this.w1[j];
        for (let i = 0; i < e.length; i++) if (e[i] !== 0) row[i] = row[i] - lr * dV[j] * e[i];
        this.b1[j] = this.b1[j] - lr * dV[j];
      }
      return fehler / aus.length;
    }
  }

  /** Training wie Klassifikator.trainiere: Satz für Satz in fester Reihenfolge; liefert Fehler je Durchlauf */
  function trainiere(netz, eingaben, ziele, durchlaeufe, lernrate, onEpoche) {
    const kurve = []; let mittel = 0;
    for (let d = 0; d < durchlaeufe; d++) {
      let summe = 0;
      for (let i = 0; i < eingaben.length; i++) summe = summe + netz.trainiereSchritt(eingaben[i], ziele[i], lernrate);
      mittel = summe / eingaben.length; kurve.push(mittel);
      if (onEpoche) onEpoche(d, mittel);
    }
    return { mittel, kurve };
  }

  // ------------------------------------------------------------ Bewertung (wie Bewertung.java)
  class Bewertung {
    constructor(n) { this.n = n || 3; this.m = Array.from({ length: this.n }, () => new Array(this.n).fill(0)); }
    erfasse(e, v) { if (e >= 0 && v >= 0) this.m[e][v]++; }
    gesamt() { let s = 0; for (const r of this.m) for (const x of r) s += x; return s; }
    genauigkeit() { const g = this.gesamt(); if (!g) return 0; let r = 0; for (let k = 0; k < this.n; k++) r += this.m[k][k]; return r / g; }
    praezision(k) { let v = 0; for (let e = 0; e < this.n; e++) v += this.m[e][k]; return v ? this.m[k][k] / v : 0; }
    sensitivitaet(k) { let e = 0; for (let v = 0; v < this.n; v++) e += this.m[k][v]; return e ? this.m[k][k] / e : 0; }
    spezifitaet(k) {
      let andere = 0, richtig = 0;
      for (let e = 0; e < this.n; e++) if (e !== k) for (let v = 0; v < this.n; v++) { andere += this.m[e][v]; if (v !== k) richtig += this.m[e][v]; }
      return andere ? richtig / andere : 0;
    }
  }

  // ------------------------------------------------------------ Aufteilen (reproduzierbar, auch in Java nachbaubar)
  /** Geschichtet: je Klasse (Reihenfolge des ersten Auftretens) Indizes mischen (Fisher-Yates mit java.util.Random),
   *  die ersten round(n·anteil) sind Test. Ungeschichtet: alle Indizes gemeinsam. Ergebnis jeweils in Originalreihenfolge. */
  function teileAuf(labels, anteil, geschichtet, startwert) {
    const r = new JavaRandom(startwert), test = new Set();
    const gruppen = [];
    if (geschichtet) { const pos = new Map(); labels.forEach((l, i) => { if (!pos.has(l)) { pos.set(l, gruppen.length); gruppen.push([]); } gruppen[pos.get(l)].push(i); }); }
    else gruppen.push(labels.map((_, i) => i));
    for (const g of gruppen) {
      for (let i = g.length - 1; i > 0; i--) { const j = r.nextInt(i + 1); const t = g[i]; g[i] = g[j]; g[j] = t; }
      const n = Math.floor(g.length * anteil + 0.5);
      for (let i = 0; i < n; i++) test.add(g[i]);
    }
    const tr = [], te = [];
    labels.forEach((_, i) => (test.has(i) ? te : tr).push(i));
    return { training: tr, test: te };
  }

  // ------------------------------------------------------------ CSV (Komma oder Semikolon, Anführungszeichen)
  function parseCSV(text) {
    const s = String(text || '').replace(/^﻿/, '');
    const first = s.split(/\r?\n/)[0] || '';
    const sep = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : ',';
    const rows = []; let row = [], f = '', q = false;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (q) { if (c === '"') { if (s[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true;
      else if (c === sep) { row.push(f); f = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(f); f = ''; if (row.some(x => x.trim() !== '')) rows.push(row); row = []; }
      else f += c;
    }
    row.push(f); if (row.some(x => x.trim() !== '')) rows.push(row);
    return rows;
  }

  /** Netz aus gespeicherten Gewichten (z. B. aus dem Web Worker) */
  Netz.ausGewichten = function (g) { const n = Object.create(Netz.prototype); n.w1 = g.w1; n.b1 = g.b1; n.w2 = g.w2; n.b2 = g.b2; n.verdeckt = null; return n; };
  Netz.prototype.gewichte = function () { return { w1: this.w1, b1: this.b1, w2: this.w2, b2: this.b2 }; };

  // ------------------------------------------------------------ weitere Aufbereitung (Phase 3)
  /** Häufige deutsche Füllwörter. „nicht“, „kein“ usw. stehen bewusst NICHT darin – sie tragen die Wertung. */
  const STOPPWOERTER = 'der die das den dem des ein eine einer eines einem einen und oder es ich wir ihr sie er man heute mit von vom zu zum zur im in am an auf für bei aus war ist sind waren wird wurde hat hatte gab gibt';
  function filtereStoppwoerter(tokens, liste) { const s = new Set(String(liste === undefined ? STOPPWOERTER : liste).toLowerCase().split(/[\s,;]+/).filter(Boolean)); return tokens.filter(w => !s.has(w)); }
  /** Einfacher Stemmer für Deutsch: schneidet die erste passende Endung ab, wenn mindestens 3 Buchstaben übrig bleiben */
  const ENDUNGEN = ['ungen', 'ung', 'heit', 'keit', 'lich', 'isch', 'ern', 'em', 'en', 'er', 'es', 'e', 's', 'n'];
  function stamm(w) { if (w.length <= 4) return w; for (const e of ENDUNGEN) if (w.endsWith(e) && w.length - e.length >= 3) return w.slice(0, w.length - e.length); return w; }
  /** Wortpaare: „nicht lecker“ → nicht_lecker (zusätzlich zu den Einzelwörtern, wenn einzeln = true) */
  function bigramme(tokens, einzeln) { const out = einzeln ? tokens.slice() : []; for (let i = 0; i + 1 < tokens.length; i++) out.push(tokens[i] + '_' + tokens[i + 1]); return out; }

  // ------------------------------------------------------------ Entscheidungsbaum (Merkmal kommt vor / kommt nicht vor)
  function entropie(z) { let n = 0; for (const c of z) n += c; if (!n) return 0; let h = 0; for (const c of z) if (c) { const p = c / n; h -= p * Math.log2(p); } return h; }
  function zaehle(idx, y, nk) { const z = new Array(nk).fill(0); for (const i of idx) z[y[i]]++; return z; }
  function mehrheit(z) { let m = 0; for (let i = 1; i < z.length; i++) if (z[i] > z[m]) m = i; return m; }
  /** ID3-artig: Informationsgewinn, bei Gleichstand das Merkmal mit der kleineren Nummer */
  function baueBaum(X, y, nk, maxTiefe, minBlatt) {
    const F = X.length ? X[0].length : 0; minBlatt = Math.max(1, minBlatt || 1);
    const bau = (idx, tiefe) => {
      const z = zaehle(idx, y, nk), h = entropie(z);
      const blatt = { blatt: true, verteilung: z, klasse: mehrheit(z), n: idx.length };
      if (h === 0 || tiefe >= maxTiefe || idx.length < 2 * minBlatt) return blatt;
      let best = -1, gewinn = 1e-12, bj = null, bn = null;
      for (let f = 0; f < F; f++) {
        const ja = [], nein = []; for (const i of idx) (X[i][f] > 0 ? ja : nein).push(i);
        if (ja.length < minBlatt || nein.length < minBlatt) continue;
        const g = h - (ja.length / idx.length) * entropie(zaehle(ja, y, nk)) - (nein.length / idx.length) * entropie(zaehle(nein, y, nk));
        if (g > gewinn) { gewinn = g; best = f; bj = ja; bn = nein; }
      }
      if (best < 0) return blatt;
      return { blatt: false, merkmal: best, gewinn, verteilung: z, n: idx.length, ja: bau(bj, tiefe + 1), nein: bau(bn, tiefe + 1) };
    };
    return bau(X.map((_, i) => i), 0);
  }
  function baumBlatt(b, x) { while (!b.blatt) b = x[b.merkmal] > 0 ? b.ja : b.nein; return b; }
  function baumKnoten(b) { return b.blatt ? 1 : 1 + baumKnoten(b.ja) + baumKnoten(b.nein); }
  function baumTiefe(b) { return b.blatt ? 0 : 1 + Math.max(baumTiefe(b.ja), baumTiefe(b.nein)); }

  // ------------------------------------------------------------ k-nächste Nachbarn
  function abstand(a, b, art) {
    if (art === 'kosinus') { let s = 0, na = 0, nb = 0; for (let i = 0; i < a.length; i++) { s += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; } return na && nb ? 1 - s / Math.sqrt(na * nb) : 1; }
    let s = 0; for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; s += d * d; } return Math.sqrt(s);
  }
  /** Stimmen der k nächsten Trainingssätze (bei gleichem Abstand: kleinere Nummer zuerst); Gleichstand der Stimmen → Klasse des nächsten Nachbarn */
  function knn(X, y, nk, x, k, art) {
    const d = X.map((xi, i) => [abstand(xi, x, art), i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, Math.min(k, X.length));
    const st = new Array(nk).fill(0); for (const [, i] of d) st[y[i]]++;
    const max = Math.max(...st); const klasse = y[d.find(([, i]) => st[y[i]] === max)[1]];
    return { ausgabe: st.map(s => s / d.length), klasse, nachbarn: d };
  }

  // ------------------------------------------------------------ Hilfen: Base64 (UTF-8), Prüfsumme, Python-Literale
  function b64encode(s) { if (typeof Buffer !== 'undefined') return Buffer.from(s, 'utf8').toString('base64'); const b = new TextEncoder().encode(s); let t = ''; for (const c of b) t += String.fromCharCode(c); return btoa(t); }
  function b64decode(s) { if (typeof Buffer !== 'undefined') return Buffer.from(s, 'base64').toString('utf8'); const t = atob(s); const b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i); return new TextDecoder().decode(b); }
  function fnv1a(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return ('0000000' + h.toString(16)).slice(-8); }
  /** Liest Python-Literale, wie Orange sie in .ows-Dateien schreibt (format="literal"): dict, list, tuple, str, Zahlen, True/False/None */
  function parsePython(src) {
    let i = 0; const s = String(src);
    const ws = () => { while (i < s.length && /\s/.test(s[i])) i++; };
    const fail = m => { throw new Error('Python-Literal: ' + m + ' an Stelle ' + i); };
    const wert = () => {
      ws(); const c = s[i];
      if (c === '{') { i++; const o = {}; ws(); if (s[i] === '}') { i++; return o; } for (;;) { const k = wert(); ws(); if (s[i] !== ':') fail('":" erwartet'); i++; o[typeof k === 'object' ? JSON.stringify(k) : String(k)] = wert(); ws(); if (s[i] === ',') { i++; ws(); if (s[i] === '}') { i++; return o; } continue; } if (s[i] === '}') { i++; return o; } fail('"}" erwartet'); } }
      if (c === '[' || c === '(') { const end = c === '[' ? ']' : ')'; i++; const a = []; ws(); if (s[i] === end) { i++; return a; } for (;;) { a.push(wert()); ws(); if (s[i] === ',') { i++; ws(); if (s[i] === end) { i++; return a; } continue; } if (s[i] === end) { i++; return a; } fail('"' + end + '" erwartet'); } }
      let m = /^[bru]{0,2}(['"])/i.exec(s.slice(i, i + 4));
      if (m) {
        const raw = /r/i.test(s.slice(i, i + m[0].length - 1)); i += m[0].length - 1; const q = s[i];
        const triple = s.slice(i, i + 3) === q + q + q; i += triple ? 3 : 1; let out = '';
        for (;;) {
          if (i >= s.length) fail('Text nicht beendet');
          if (triple ? s.slice(i, i + 3) === q + q + q : s[i] === q) { i += triple ? 3 : 1; return out; }
          if (s[i] === '\\' && !raw) { const e = s[i + 1]; i += 2; const map = { n: '\n', t: '\t', r: '\r', '\\': '\\', "'": "'", '"': '"', '0': '\0', '\n': '' };
            if (e === 'x') { out += String.fromCharCode(parseInt(s.substr(i, 2), 16)); i += 2; } else if (e === 'u') { out += String.fromCharCode(parseInt(s.substr(i, 4), 16)); i += 4; } else out += e in map ? map[e] : '\\' + e; continue; }
          out += s[i++];
        }
      }
      m = /^[-+]?(\d+\.?\d*(e[-+]?\d+)?|\.\d+(e[-+]?\d+)?|inf|nan)/i.exec(s.slice(i));
      if (m) { i += m[0].length; return /inf/i.test(m[0]) ? (m[0][0] === '-' ? -Infinity : Infinity) : /nan/i.test(m[0]) ? NaN : Number(m[0]); }
      for (const [w, v] of [['True', true], ['False', false], ['None', null]]) if (s.startsWith(w, i)) { i += w.length; return v; }
      m = /^[A-Za-z_][\w.]*\(/.exec(s.slice(i)); // z. B. Enum(...) – als Text der Argumente
      if (m) { i += m[0].length; const a = []; ws(); while (s[i] !== ')') { a.push(wert()); ws(); if (s[i] === ',') i++; ws(); } i++; return { $aufruf: m[0].slice(0, -1), args: a }; }
      fail('unbekanntes Zeichen „' + c + '“');
    };
    const v = wert(); ws(); if (i < s.length) fail('Text nach dem Ende'); return v;
  }
  /** Python-Literal schreiben (für .ows-Export) */
  function toPython(v) {
    if (v === null || v === undefined) return 'None';
    if (v === true) return 'True'; if (v === false) return 'False';
    if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(v);
    if (typeof v === 'string') return "'" + v.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t') + "'";
    if (Array.isArray(v)) return v.$tupel ? '(' + v.map(toPython).join(', ') + (v.length === 1 ? ',' : '') + ')' : '[' + v.map(toPython).join(', ') + ']';
    return '{' + Object.entries(v).map(([k, x]) => toPython(k) + ': ' + toPython(x)).join(', ') + '}';
  }
  const tupel = (...a) => Object.assign(a, { $tupel: true });

  return { JavaRandom, exp, sigmoid, neuron, KLASSEN, istBuchstabe, tokenisiere, Woerterbuch, klassenNummer, zielVektor, gibKlasse, Netz, trainiere, Bewertung, teileAuf, parseCSV,
    STOPPWOERTER, filtereStoppwoerter, ENDUNGEN, stamm, bigramme, baueBaum, baumBlatt, baumKnoten, baumTiefe, abstand, knn, b64encode, b64decode, fnv1a, parsePython, toPython, tupel };
});
