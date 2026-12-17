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
  /** Bildpfad: Fragen „Ist Merkmal f größer als s?“ mit festen Schwellen (Pixelwerte 0…1 sind fast immer > 0).
   *  Gleichstand: kleinere Merkmalsnummer, dann kleinere Schwelle (strikt größerer Gewinn gewinnt, wie baueBaum).
   *  Text-Bäume nutzen weiter baueBaum – ihre Knoten haben kein Feld „schwelle“. */
  const SCHWELLEN = [0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875];
  function baueBaumSchwellen(X, y, nk, maxTiefe, minBlatt, schwellen) {
    const S = schwellen || SCHWELLEN, F = X.length ? X[0].length : 0; minBlatt = Math.max(1, minBlatt || 1);
    const bau = (idx, tiefe) => {
      const z = zaehle(idx, y, nk), h = entropie(z);
      const blatt = { blatt: true, verteilung: z, klasse: mehrheit(z), n: idx.length };
      if (h === 0 || tiefe >= maxTiefe || idx.length < 2 * minBlatt) return blatt;
      let best = -1, bs = 0, gewinn = 1e-12;
      const ja = new Array(S.length * nk).fill(0), anzJa = new Array(S.length).fill(0);
      for (let f = 0; f < F; f++) {
        ja.fill(0); anzJa.fill(0);
        for (const i of idx) { const v = X[i][f]; for (let s = 0; s < S.length; s++) if (v > S[s]) { ja[s * nk + y[i]]++; anzJa[s]++; } }
        for (let s = 0; s < S.length; s++) {
          const nJa = anzJa[s], nNein = idx.length - nJa;
          if (nJa < minBlatt || nNein < minBlatt) continue;
          const zJa = ja.slice(s * nk, s * nk + nk), zNein = z.map((c, k) => c - zJa[k]);
          const g = h - (nJa / idx.length) * entropie(zJa) - (nNein / idx.length) * entropie(zNein);
          if (g > gewinn) { gewinn = g; best = f; bs = S[s]; }
        }
      }
      if (best < 0) return blatt;
      const bj = [], bn = []; for (const i of idx) (X[i][best] > bs ? bj : bn).push(i);
      return { blatt: false, merkmal: best, schwelle: bs, gewinn, verteilung: z, n: idx.length, ja: bau(bj, tiefe + 1), nein: bau(bn, tiefe + 1) };
    };
    return bau(X.map((_, i) => i), 0);
  }
  function baumBlatt(b, x) { while (!b.blatt) b = (b.schwelle === undefined ? x[b.merkmal] > 0 : x[b.merkmal] > b.schwelle) ? b.ja : b.nein; return b; }
  function baumKnoten(b) { return b.blatt ? 1 : 1 + baumKnoten(b.ja) + baumKnoten(b.nein); }
  function baumTiefe(b) { return b.blatt ? 0 : 1 + Math.max(baumTiefe(b.ja), baumTiefe(b.nein)); }

  // ------------------------------------------------------------ k-nächste Nachbarn
  function abstand(a, b, art) {
    if (art === 'kosinus') { let s = 0, na = 0, nb = 0; for (let i = 0; i < a.length; i++) { s += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; } return na && nb ? 1 - s / Math.sqrt(na * nb) : 1; }
    let s = 0; for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; s += d * d; } return Math.sqrt(s);
  }
  /** Stimmen der k nächsten Trainingssätze (bei gleichem Abstand: kleinere Nummer zuerst); Gleichstand der Stimmen → Klasse des nächsten Nachbarn.
   *  ohne: Nummer eines Trainingsbeispiels, das nicht mitzählt (Trainingsgenauigkeit „leave-one-out“ – sonst ist jedes Beispiel sein eigener nächster Nachbar) */
  function knn(X, y, nk, x, k, art, ohne) {
    const d = X.map((xi, i) => [abstand(xi, x, art), i]).filter(([, i]) => i !== ohne).sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, Math.min(k, X.length));
    const st = new Array(nk).fill(0); for (const [, i] of d) st[y[i]]++;
    const max = Math.max(...st); const klasse = y[d.find(([, i]) => st[y[i]] === max)[1]];
    return { ausgabe: st.map(s => s / d.length), klasse, nachbarn: d };
  }

  // ------------------------------------------------------------ Bilder (Bilderkennung)
  /* Ein Bild ist { w, h, rgb: Uint8Array(w·h·3) }, Pixel zeilenweise, je Pixel rot, grün, blau (ganze Zahlen 0…255).
   * Alle Rechenwege sind ganzzahlig und ohne Zufall des Browsers – so lassen sie sich in Java genau nachbauen
   * (gleiche Pixel → gleiche Merkmale → gleiches Netz). Regeln:
   *  – Transparenz auf Weiß:   c' = (c·a + 255·(255 − a) + 127) / 255   (ganzzahlig abgerundet)
   *  – quadratisch:            mit Weiß auffüllen, Bild in der Mitte (links/oben abgerundet)
   *  – verkleinern (w ≥ n):    Kastenfilter. Quellpixel x gehört zu Zielpixel ⌊(2x+1)·n / (2w)⌋ (sein Mittelpunkt liegt dort);
   *                            Zielwert = (Summe + ⌊Anzahl/2⌋) / Anzahl, ganzzahlig abgerundet
   *  – vergrößern (w < n):     nächster Nachbar, Quellpixel ⌊(2x+1)·w / (2n)⌋
   *  – Grauwert:               (299·R + 587·G + 114·B + 500) / 1000, ganzzahlig abgerundet
   */
  const WEISS = 255;
  function neuesBild(w, h, wert) { const rgb = new Uint8Array(w * h * 3); if (wert) rgb.fill(wert); return { w, h, rgb }; }
  /** RGBA (z. B. aus getImageData) → RGB auf weißem Hintergrund */
  function rgbaZuRgb(rgba, w, h) {
    const b = neuesBild(w, h), o = b.rgb;
    for (let i = 0, j = 0; i < w * h; i++, j += 4) {
      const a = rgba[j + 3];
      for (let k = 0; k < 3; k++) o[i * 3 + k] = Math.floor((rgba[j + k] * a + WEISS * (255 - a) + 127) / 255);
    }
    return b;
  }
  /** Auf ein Quadrat bringen: mit Weiß auffüllen, Bild zentriert (nicht strecken) */
  function quadratisch(b) {
    const n = Math.max(b.w, b.h); if (b.w === n && b.h === n) return { w: n, h: n, rgb: b.rgb.slice() };
    const q = neuesBild(n, n, WEISS), ox = Math.floor((n - b.w) / 2), oy = Math.floor((n - b.h) / 2);
    for (let y = 0; y < b.h; y++) q.rgb.set(b.rgb.subarray(y * b.w * 3, (y + 1) * b.w * 3), ((y + oy) * n + ox) * 3);
    return q;
  }
  /** Auf n × m Pixel bringen (m = n, wenn nicht angegeben): Kastenfilter beim Verkleinern, nächster Nachbar beim Vergrößern – je Richtung */
  function verkleinere(b, n, m) {
    m = m === undefined ? n : m;
    if (b.w === n && b.h === m) return { w: n, h: m, rgb: b.rgb.slice() };
    const zuX = new Int32Array(b.w), zuY = new Int32Array(b.h);
    const sum = new Float64Array(n * m * 3), anz = new Int32Array(n * m), z = neuesBild(n, m);
    // Richtung, in der verkleinert wird: Kasten; Richtung, in der vergrößert wird: erst nächster Nachbar (siehe unten)
    const kleinX = b.w >= n, kleinY = b.h >= m;
    const quelle = (kleinX && kleinY) ? b : (() => { // zuerst die vergrößerten Richtungen per nächstem Nachbarn auf Zielgröße bringen
      const W = kleinX ? b.w : n, H = kleinY ? b.h : m, t = neuesBild(W, H);
      for (let y = 0; y < H; y++) { const sy = kleinY ? y : Math.floor(((2 * y + 1) * b.h) / (2 * m)); for (let x = 0; x < W; x++) { const sx = kleinX ? x : Math.floor(((2 * x + 1) * b.w) / (2 * n)); for (let k = 0; k < 3; k++) t.rgb[(y * W + x) * 3 + k] = b.rgb[(sy * b.w + sx) * 3 + k]; } }
      return t; })();
    if (quelle.w === n && quelle.h === m) return quelle;
    for (let x = 0; x < quelle.w; x++) zuX[x] = Math.floor(((2 * x + 1) * n) / (2 * quelle.w));
    for (let y = 0; y < quelle.h; y++) zuY[y] = Math.floor(((2 * y + 1) * m) / (2 * quelle.h));
    for (let y = 0; y < quelle.h; y++) for (let x = 0; x < quelle.w; x++) {
      const t = zuY[y] * n + zuX[x], s = (y * quelle.w + x) * 3; anz[t]++;
      for (let k = 0; k < 3; k++) sum[t * 3 + k] += quelle.rgb[s + k];
    }
    for (let t = 0; t < n * m; t++) { const c = anz[t]; for (let k = 0; k < 3; k++) z.rgb[t * 3 + k] = Math.floor((sum[t * 3 + k] + Math.floor(c / 2)) / c); }
    return z;
  }
  const grau = (r, g, b) => Math.floor((299 * r + 587 * g + 114 * b + 500) / 1000);
  const begrenze = v => (v < 0 ? 0 : v > 255 ? 255 : v);
  /** Zufallszahl aus [−1; 1] in Tausendsteln – in Java: (r.nextInt(2001) − 1000) / 1000.0 */
  const zufallPlusMinus = r => (r.nextInt(2001) - 1000) / 1000;

  /** Drehen um die Bildmitte um „grad“ Grad (positiv = gegen den Uhrzeigersinn), nächster Nachbar, Rand weiß.
   *  sin/cos werden einmal auf 1/65536 gerundet, danach rechnet alles ganzzahlig (Koordinaten verdoppelt, damit die Mitte ganzzahlig ist). */
  function drehe(b, grad) {
    const rad = grad * Math.PI / 180, S = Math.floor(Math.sin(rad) * 65536 + 0.5), C = Math.floor(Math.cos(rad) * 65536 + 0.5);
    const o = neuesBild(b.w, b.h, WEISS);
    for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
      const dx = 2 * x - (b.w - 1), dy = 2 * y - (b.h - 1);
      // Rückwärts drehen: Ziel (x, y) holt sein Pixel aus der Quelle; y zeigt im Bild nach unten
      const qx = C * dx - S * dy, qy = S * dx + C * dy;
      const sx = Math.floor((qx + (b.w - 1) * 65536 + 65536) / 131072), sy = Math.floor((qy + (b.h - 1) * 65536 + 65536) / 131072);
      if (sx < 0 || sy < 0 || sx >= b.w || sy >= b.h) continue;
      for (let k = 0; k < 3; k++) o.rgb[(y * b.w + x) * 3 + k] = b.rgb[(sy * b.w + sx) * 3 + k];
    }
    return o;
  }
  /** Rauschen: je Kanal gleichverteilt ±A mit A = round(staerke · 255), auf 0…255 begrenzt */
  function verrausche(b, r, staerke) {
    const A = Math.floor(staerke * 255 + 0.5), o = { w: b.w, h: b.h, rgb: b.rgb.slice() };
    if (A <= 0) return o;
    for (let i = 0; i < o.rgb.length; i++) o.rgb[i] = begrenze(o.rgb[i] + r.nextInt(2 * A + 1) - A);
    return o;
  }
  /** Verdecken: graues (128) Quadrat mit Kante round(√anteil · w), Position zufällig ganz im Bild (erst x, dann y) */
  function verdecke(b, r, anteil) {
    const o = { w: b.w, h: b.h, rgb: b.rgb.slice() };
    const k = Math.min(b.w, b.h, Math.max(1, Math.floor(Math.sqrt(anteil) * b.w + 0.5)));
    const x0 = r.nextInt(b.w - k + 1), y0 = r.nextInt(b.h - k + 1);
    for (let y = y0; y < y0 + k; y++) for (let x = x0; x < x0 + k; x++) for (let c = 0; c < 3; c++) o.rgb[(y * b.w + x) * 3 + c] = 128;
    return o;
  }
  /** Helligkeit: Faktor f (in Tausendsteln) = 1000 + round(zufall · staerke · 1000); Wert = (v · f + 500) / 1000, begrenzt */
  function hellige(b, r, staerke) {
    const f = 1000 + Math.floor(zufallPlusMinus(r) * staerke * 1000 + 0.5), o = { w: b.w, h: b.h, rgb: b.rgb.slice() };
    for (let i = 0; i < o.rgb.length; i++) o.rgb[i] = begrenze(Math.floor((o.rgb[i] * f + 500) / 1000));
    return o;
  }
  /** Waagerecht spiegeln (links ↔ rechts) */
  function spiegle(b) {
    const o = neuesBild(b.w, b.h);
    for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) for (let k = 0; k < 3; k++) o.rgb[(y * b.w + x) * 3 + k] = b.rgb[(y * b.w + (b.w - 1 - x)) * 3 + k];
    return o;
  }
  /** Verschieben um ganze Pixel: max = round(anteil · w), dx und dy gleichverteilt aus −max…max (erst dx, dann dy), Rand weiß */
  function verschiebe(b, r, anteil) {
    const M = Math.floor(anteil * b.w + 0.5), dx = M > 0 ? r.nextInt(2 * M + 1) - M : 0, dy = M > 0 ? r.nextInt(2 * M + 1) - M : 0;
    const o = neuesBild(b.w, b.h, WEISS);
    for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
      const sx = x - dx, sy = y - dy; if (sx < 0 || sy < 0 || sx >= b.w || sy >= b.h) continue;
      for (let k = 0; k < 3; k++) o.rgb[(y * b.w + x) * 3 + k] = b.rgb[(sy * b.w + sx) * 3 + k];
    }
    return o;
  }
  /** Eine Veränderung nach Art anwenden; Winkel beim Drehen: zufall · staerke Grad */
  function veraendere(b, art, r, staerke) {
    switch (art) {
      case 'drehen': return drehe(b, zufallPlusMinus(r) * staerke);
      case 'rauschen': return verrausche(b, r, staerke);
      case 'verdecken': return verdecke(b, r, staerke);
      case 'helligkeit': return hellige(b, r, staerke);
      case 'spiegeln': return spiegle(b);
      case 'verschieben': return verschiebe(b, r, staerke);
      default: throw new Error('Unbekannte Veränderung: ' + art);
    }
  }
  /** Eigenes Bild (RGBA, beliebige Größe) wie im Baustein „Bilder aus dem Projekt“ aufbereiten: weißer Hintergrund,
   *  quadratisch, auf die Arbeitsgröße n bringen */
  function bildVorbereiten(rgba, w, h, n) { const q = quadratisch(rgbaZuRgb(rgba, w, h)); return verkleinere(q, n); }
  /** So sieht das Modell das Bild: n × n, ggf. grau (alle drei Kanäle gleich) bzw. schwarz/weiß bei „binär“ */
  function modellBild(b, n, farbe, normierung) {
    const k = verkleinere(b, n);
    if (farbe !== 'grau' && normierung !== 'binaer') return k;
    for (let i = 0; i < n * n; i++) {
      const p = i * 3;
      if (farbe === 'grau') { const g = grau(k.rgb[p], k.rgb[p + 1], k.rgb[p + 2]); const v = normierung === 'binaer' ? (g >= 128 ? 255 : 0) : g; k.rgb[p] = k.rgb[p + 1] = k.rgb[p + 2] = v; }
      else for (let c = 0; c < 3; c++) k.rgb[p + c] = k.rgb[p + c] >= 128 ? 255 : 0;
    }
    return k;
  }
  /** Merkmalsvektor: Reihenfolge zeilenweise, dann Kanal – Index = (y·n + x)·k + kanal (k = 1 grau, 3 rgb).
   *  Normierung „0bis1“: Wert / 255; „invertiert“: (255 − Wert) / 255 (dunkel = 1); „binaer“: Wert ≥ 128 → 1, sonst 0. */
  function pixelVektor(b, n, farbe, normierung) {
    const k = verkleinere(b, n), kan = farbe === 'grau' ? 1 : 3, v = new Array(n * n * kan);
    const norm = x => (normierung === 'binaer' ? (x >= 128 ? 1 : 0) : normierung === 'invertiert' ? (255 - x) / 255 : x / 255);
    for (let i = 0; i < n * n; i++) {
      const p = i * 3;
      if (kan === 1) v[i] = norm(grau(k.rgb[p], k.rgb[p + 1], k.rgb[p + 2]));
      else for (let c = 0; c < 3; c++) v[i * 3 + c] = norm(k.rgb[p + c]);
    }
    return v;
  }
  /** Namen der Merkmale (für Baum und Anzeigen) */
  function pixelNamen(n, farbe) {
    const out = [], kan = farbe === 'grau' ? ['hell'] : ['rot', 'grün', 'blau'];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (const c of kan) out.push(`(${x},${y}) ${c}`);
    return out;
  }
  /** Prüfsumme über Bildpixel (Tests, Gegenprobe zwischen Browsern) */
  function bildPruefsumme(bilder) { let h = 0x811c9dc5; for (const b of bilder) { const d = [b.w, b.h].concat(Array.from(b.rgb)); for (const x of d) { h ^= x & 0xff; h = Math.imul(h, 0x01000193) >>> 0; h ^= x >>> 8; h = Math.imul(h, 0x01000193) >>> 0; } } return ('0000000' + h.toString(16)).slice(-8); }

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
    STOPPWOERTER, filtereStoppwoerter, ENDUNGEN, stamm, bigramme, baueBaum, SCHWELLEN, baueBaumSchwellen, baumBlatt, baumKnoten, baumTiefe, abstand, knn, b64encode, b64decode, fnv1a, parsePython, toPython, tupel,
    neuesBild, rgbaZuRgb, quadratisch, verkleinere, grau, drehe, verrausche, verdecke, hellige, spiegle, verschiebe, veraendere, bildVorbereiten, modellBild, pixelVektor, pixelNamen, bildPruefsumme };
});
