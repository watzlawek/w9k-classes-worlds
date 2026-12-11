/* W9K Classes – Erweiterung „GLOOP (3D, BETA)“: Laufzeit der GLOOP-Klassen (eigene Umsetzung der Schnittstelle von GLOOP 3.7, QUA-LiS NRW).
 *
 * Die Java-Objekte (GLKugel, GLKamera …) sind reine Zustandsobjekte: Position, Drehung (Quaternion), Skalierung, Farbe, Textur.
 * Gezeichnet wird entkoppelt: gloop-render.js (three.js, lokal unter vendor/) wird beim ersten new GLKamera(...) nachgeladen und
 * liest den Zustand in jedem Bild (requestAnimationFrame). So läuft das Schülerprogramm als Generator im Runner weiter;
 * Sys.warte() ist ein Wartepunkt wie Thread.sleep (Compiler: WG.types.SLEEP_CALLS).
 * Alle internen Felder/Methoden beginnen mit '$', damit Unterklassen der Schüler (class Ufo extends GLKugel) nicht kollidieren.
 * Koordinatensystem wie GLOOP: rechtshändig, y nach oben; Winkel in Grad; Farben 0…1.
 */
(function () {
  'use strict';
  if (!window.WG || !WG.rt) return;
  const rt = WG.rt;
  const G = WG.gloop = WG.gloop || {};
  const cls = (c, name) => { c.$javaName = name; c.$javaPkg = 'GLOOP'; Object.defineProperty(c, 'name', { value: name }); return c; };
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);

  // ------------------------------------------------------------------ Szene (eine pro „Java-VM“)
  const S = G.$szene = { objekte: new Set(), kameras: [], boden: null, himmel: null, nebel: null, tafeln: new Set(), v: 0 };
  G.$reset = function () {
    for (const k of S.kameras.slice()) k.$schliessen(true);
    S.objekte.clear(); S.kameras.length = 0; S.boden = S.himmel = S.nebel = null; S.v++;
    T.tasten.clear(); T.puffer.length = 0; M.klickL = M.klickR = M.doppel = M.links = M.rechts = false;
    if (G.$renderer && G.$renderer.reset) G.$renderer.reset();
  };
  // VM zurücksetzen / Projekt laden schließen alle Fenster (WG.awt.wm.closeAll) – dann auch die 3D-Szene leeren
  if (WG.awt && WG.awt.wm && !WG.awt.wm.$gloopHook) {
    const orig = WG.awt.wm.closeAll;
    WG.awt.wm.closeAll = function () { const r = orig.apply(this, arguments); try { G.$reset(); } catch (e) { console.warn(e); } return r; };
    WG.awt.wm.$gloopHook = true;
  }

  // ------------------------------------------------------------------ Vektor- und Quaternion-Rechnung (ohne three.js)
  const V = {
    add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
    sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    len: a => Math.hypot(a[0], a[1], a[2]),
    norm: a => { const l = Math.hypot(a[0], a[1], a[2]); return l > 1e-12 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0]; },
  };
  const Q = {
    id: () => [0, 0, 0, 1],
    axis(ax, deg) { const a = V.norm(ax); if (!a[0] && !a[1] && !a[2]) return Q.id(); const h = deg * Math.PI / 360, s = Math.sin(h); return [a[0] * s, a[1] * s, a[2] * s, Math.cos(h)]; },
    mul(a, b) { // a·b (erst b, dann a)
      return [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
        a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
    },
    rot(q, v) { const u = [q[0], q[1], q[2]], s = q[3]; const t = V.mul(V.cross(u, v), 2); return V.add(V.add(v, V.mul(t, s)), V.cross(u, t)); },
    xyz(wx, wy, wz) { return Q.mul(Q.axis([0, 0, 1], wz), Q.mul(Q.axis([0, 1, 0], wy), Q.axis([1, 0, 0], wx))); },
  };
  G.$V = V; G.$Q = Q;

  // ------------------------------------------------------------------ Hilfsklassen
  class GLVektor extends rt.JObject {
    constructor(a, b, c, d, e, f) {
      super();
      if (a instanceof GLVektor && b instanceof GLVektor) { this.x = b.x - a.x; this.y = b.y - a.y; this.z = b.z - a.z; }
      else if (d !== undefined) { this.x = num(d, 0) - num(a, 0); this.y = num(e, 0) - num(b, 0); this.z = num(f, 0) - num(c, 0); } // vom ersten zum zweiten Punkt
      else if (a instanceof GLVektor) { this.x = a.x; this.y = a.y; this.z = a.z; }
      else { this.x = num(a, 0); this.y = num(b, 0); this.z = num(c, 0); }
    }
    $a() { return [this.x, this.y, this.z]; }
    $set(a) { this.x = a[0]; this.y = a[1]; this.z = a[2]; }
    addiere(v) { this.x += v.x; this.y += v.y; this.z += v.z; }
    subtrahiere(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; }
    multipliziere(s) { this.x *= s; this.y *= s; this.z *= s; }
    normiere() { this.$set(V.norm(this.$a())); }
    skaliereAuf(l) { this.$set(V.mul(V.norm(this.$a()), l)); }
    /** um die Achse durch den Ursprung mit der Richtung (GLVektor oder drei Zahlen) */
    rotiere(w, a, b, c) { const achse = a instanceof GLVektor ? a.$a() : [num(a, 0), num(b, 0), num(c, 0)]; this.$set(Q.rot(Q.axis(achse, num(w, 0)), this.$a())); }
    /** nacheinander um die x-, y- und z-Achse (wie GLObjekt.drehe) */
    drehe(wx, wy, wz) { this.$set(Q.rot(Q.xyz(num(wx, 0), num(wy, 0), num(wz, 0)), this.$a())); }
    gibBetrag() { return V.len(this.$a()); }
    gibKreuzprodukt(v) { const c = V.cross(this.$a(), v.$a()); return new GLVektor(c[0], c[1], c[2]); }
    gibSkalarprodukt(v) { return V.dot(this.$a(), v.$a()); }
    gibX() { return this.x; } gibY() { return this.y; } gibZ() { return this.z; }
    toString() { return '(' + rt.$dstr(this.x) + ', ' + rt.$dstr(this.y) + ', ' + rt.$dstr(this.z) + ')'; }
    equals(o) { return o instanceof GLVektor && o.x === this.x && o.y === this.y && o.z === this.z; }
  }
  cls(GLVektor, 'GLVektor');

  class GLTextur extends rt.JObject {
    constructor(datei) { super(); this.$datei = datei === null || datei === undefined ? '' : String(datei); }
    toString() { return 'GLTextur[' + this.$datei + ']'; }
  }
  cls(GLTextur, 'GLTextur');
  const texName = t => (t instanceof GLTextur ? t.$datei : typeof t === 'string' ? t : null);
  /** Bild des Projekts zu einem Dateinamen ({img,w,h}) oder null – Bilder liegen wie bei BlueJ im Projektordner */
  G.$bild = name => { try { return name && WG.awt && WG.awt.host && WG.awt.host.image ? WG.awt.host.image(name) : null; } catch (e) { return null; } };
  const warnTextur = name => { if (name && !G.$bild(name)) warn(`GLOOP: Textur „${name}“ nicht im Projekt gefunden – das Objekt wird ohne Textur gezeichnet.`); };
  const warned = new Set();
  function warn(msg) { if (warned.has(msg)) return; warned.add(msg); try { rt.System.err.println(msg); } catch (e) { console.warn(msg); } }

  // Materialien: [Umgebung, Streufarbe, Glanzfarbe (je r,g,b,a), [Glanzhärte 0…128]] – klassische OpenGL-Materialtabelle
  const mat = (a, d, s, h) => rt.$arr('float[]', [rt.$arr('float', [...a, 1]), rt.$arr('float', [...d, 1]), rt.$arr('float', [...s, 1]), rt.$arr('float', [h])]);
  const GLMaterial = cls(class GLMaterial extends rt.JObject { }, 'GLMaterial');
  Object.assign(GLMaterial, {
    MESSING: mat([0.33, 0.22, 0.03], [0.78, 0.57, 0.11], [0.99, 0.94, 0.81], 27.9),
    BRONZE: mat([0.21, 0.13, 0.05], [0.71, 0.43, 0.18], [0.39, 0.27, 0.17], 25.6),
    CHROM: mat([0.25, 0.25, 0.25], [0.4, 0.4, 0.4], [0.77, 0.77, 0.77], 76.8),
    KUPFER: mat([0.19, 0.07, 0.02], [0.7, 0.27, 0.08], [0.26, 0.14, 0.09], 12.8),
    GOLD: mat([0.25, 0.2, 0.07], [0.75, 0.61, 0.23], [0.63, 0.56, 0.37], 51.2),
    SILBER: mat([0.19, 0.19, 0.19], [0.51, 0.51, 0.51], [0.51, 0.51, 0.51], 51.2),
    ZINN: mat([0.11, 0.06, 0.11], [0.43, 0.47, 0.54], [0.33, 0.33, 0.52], 9.8),
    SMARAGD: mat([0.02, 0.17, 0.02], [0.08, 0.61, 0.08], [0.63, 0.73, 0.63], 76.8),
    JADE: mat([0.14, 0.22, 0.16], [0.54, 0.89, 0.63], [0.32, 0.32, 0.32], 12.8),
    OBSIDIAN: mat([0.05, 0.05, 0.07], [0.18, 0.17, 0.23], [0.33, 0.33, 0.35], 38.4),
    PERLE: mat([0.25, 0.21, 0.21], [1.0, 0.83, 0.83], [0.3, 0.3, 0.3], 11.3),
    RUBIN: mat([0.17, 0.01, 0.01], [0.61, 0.04, 0.04], [0.73, 0.63, 0.63], 76.8),
    TUERKIS: mat([0.1, 0.19, 0.17], [0.4, 0.74, 0.69], [0.3, 0.31, 0.31], 12.8),
    PLASTIK_SCHWARZ: mat([0, 0, 0], [0.01, 0.01, 0.01], [0.5, 0.5, 0.5], 32),
    GUMMI_SCHWARZ: mat([0.02, 0.02, 0.02], [0.01, 0.01, 0.01], [0.4, 0.4, 0.4], 10),
  });
  G.MATERIAL_NAMEN = Object.keys(GLMaterial).filter(k => Array.isArray(GLMaterial[k]));

  // ------------------------------------------------------------------ GLObjekt (abstrakt) und Körper
  /** Liest (x,y,z,…) oder (GLVektor,…): liefert [Position, restliche Argumente] */
  /** Drehachse aus den Argumenten von rotiere – Reihenfolge wie in der Übersicht GLOOP 3.7: erst der ORT (Punkt, durch den die Achse geht),
   *  dann die RICHTUNG. (pX,pY,pZ, pRX,pRY,pRZ) oder (GLVektor pOrt, GLVektor pRichtung). Liefert [ort, richtung]. */
  G.$achse = a => (a[0] instanceof GLVektor
    ? [a[0].$a(), a[1] instanceof GLVektor ? a[1].$a() : [0, 1, 0]]
    : [[num(a[0], 0), num(a[1], 0), num(a[2], 0)], [num(a[3], 0), num(a[4], 1), num(a[5], 0)]]);
  const posArgs = args => (args[0] instanceof GLVektor ? [args[0].$a(), args.slice(1)] : [[num(args[0], 0), num(args[1], 0), num(args[2], 0)], args.slice(3)]);
  let nextId = 1;
  class GLObjekt extends rt.JObject {
    constructor() {
      super();
      this.$id = nextId++; this.$p = [0, 0, 0]; this.$q = Q.id(); this.$s = [1, 1, 1];
      this.$farbe = [1, 1, 1]; this.$glanz = null; this.$leuchten = [0, 0, 0]; this.$mat = null; this.$textur = null;
      this.$sichtbar = true; this.$qual = 24; this.$v = 1; this.$gv = 1; this.$geloescht = false;
      S.objekte.add(this); S.v++;
    }
    $chg() { this.$v++; }
    $texturAus(rest) { const t = rest.find(x => x instanceof GLTextur || typeof x === 'string'); if (t !== undefined) { this.$textur = texName(t); warnTextur(this.$textur); } }
    // --- Position
    setzePosition(a, b, c) { this.$p = a instanceof GLVektor ? a.$a() : [num(a, 0), num(b, 0), num(c, 0)]; this.$chg(); }
    verschiebe(a, b, c) { this.$p = V.add(this.$p, a instanceof GLVektor ? a.$a() : [num(a, 0), num(b, 0), num(c, 0)]); this.$chg(); }
    gibX() { return this.$p[0]; } gibY() { return this.$p[1]; } gibZ() { return this.$p[2]; }
    gibPosition() { return new GLVektor(this.$p[0], this.$p[1], this.$p[2]); }
    // --- Drehen (Grad): drehe = relativ um die Achsen durch den Mittelpunkt (oder einen Punkt), setzeDrehung = absolut,
    //     rotiere = um eine beliebige Achse durch einen Punkt
    drehe(wx, wy, wz, px, py, pz) {
      const r = Q.xyz(num(wx, 0), num(wy, 0), num(wz, 0));
      if (px !== undefined) { const p = px instanceof GLVektor ? px.$a() : [num(px, 0), num(py, 0), num(pz, 0)]; this.$p = V.add(p, Q.rot(r, V.sub(this.$p, p))); }
      this.$q = Q.mul(r, this.$q); this.$chg();
    }
    setzeDrehung(wx, wy, wz) { this.$q = Q.xyz(num(wx, 0), num(wy, 0), num(wz, 0)); this.$chg(); }
    rotiere(w, ...a) {
      const [punkt, achse] = G.$achse(a);
      const r = Q.axis(achse, num(w, 0));
      this.$p = V.add(punkt, Q.rot(r, V.sub(this.$p, punkt))); this.$q = Q.mul(r, this.$q); this.$chg();
    }
    // --- Größe
    skaliere(a, b, c) { const f = b === undefined ? [a, a, a] : [a, b, c]; this.$s = this.$s.map((s, i) => s * num(f[i], 1)); this.$chg(); }
    setzeSkalierung(a, b, c) { this.$s = b === undefined ? [num(a, 1), num(a, 1), num(a, 1)] : [num(a, 1), num(b, 1), num(c, 1)]; this.$chg(); }
    // --- Aussehen
    setzeFarbe(r, g, b) { this.$farbe = [num(r, 1), num(g, 1), num(b, 1)]; this.$mat = null; this.$chg(); }
    setzeGlanz(r, g, b, h) { this.$glanz = [num(r, 1), num(g, 1), num(b, 1), num(h, 30)]; this.$chg(); }
    setzeSelbstleuchten(r, g, b) { this.$leuchten = [num(r, 0), num(g, 0), num(b, 0)]; this.$chg(); }
    setzeMaterial(m) {
      if (!Array.isArray(m) || m.length < 4) throw new rt.IllegalArgumentException('setzeMaterial: erwartet ein Material wie GLMaterial.GOLD');
      this.$mat = { amb: m[0].slice(0, 3), diff: m[1].slice(0, 3), spec: m[2].slice(0, 3), h: num(m[3][0], 30) }; this.$chg();
    }
    setzeTextur(t) { this.$textur = texName(t); warnTextur(this.$textur); this.$chg(); }
    gibTextur() { return this.$textur ? new GLTextur(this.$textur) : null; }
    setzeQualitaet(q) { this.$qual = Math.max(3, Math.min(128, num(q, 24) | 0)); this.$gv++; this.$chg(); }
    setzeSichtbarkeit(b) { this.$sichtbar = !!b; this.$chg(); }
    gibSichtbarkeit() { return this.$sichtbar; }
    loesche() { this.$geloescht = true; S.objekte.delete(this); S.v++; }
    toString() { return rt.$className(this.constructor) + '@(' + this.$p.map(v => rt.$dstr(Math.round(v * 100) / 100)).join(', ') + ')'; }
  }
  cls(GLObjekt, 'GLObjekt');

  /** Körperklasse mit Formparametern: geo = {art, …}. Konstruktor: (x,y,z | GLVektor, …maße, [Textur]) */
  function koerper(name, art, masse, def) {
    const C = class extends GLObjekt {
      constructor(...args) {
        super();
        const [p, rest] = posArgs(args);
        this.$p = p;
        this.$geo = { art };
        masse.forEach((m, i) => { this.$geo[m] = num(rest[i], def[i]); });
        this.$texturAus(rest.slice(masse.length));
      }
    };
    return cls(C, name);
  }
  const GLKugel = koerper('GLKugel', 'kugel', ['r'], [50]);
  const GLWuerfel = koerper('GLWuerfel', 'quader', ['a'], [50]);
  const GLQuader = koerper('GLQuader', 'quader', ['lx', 'ly', 'lz'], [50, 50, 50]);
  const GLZylinder = koerper('GLZylinder', 'zylinder', ['r', 'h'], [25, 100]);
  const GLKegel = koerper('GLKegel', 'kegel', ['r', 'h'], [25, 100]);
  const GLKegelstumpf = koerper('GLKegelstumpf', 'kegelstumpf', ['r1', 'r2', 'h'], [30, 15, 100]);
  const GLTorus = koerper('GLTorus', 'torus', ['r', 'd'], [50, 10]);
  const GLPrismoid = koerper('GLPrismoid', 'prismoid', ['r1', 'r2', 'n', 'h'], [30, 30, 6, 100]);
  GLPrismoid.prototype.setzeMantelglaettung = function (b) { this.$glatt = !!b; this.$gv++; this.$chg(); };

  class GLTafel extends GLObjekt {
    constructor(...args) {
      super();
      const [p, rest] = posArgs(args); this.$p = p;
      this.$geo = { art: 'tafel', lx: num(rest[0], 100), ly: num(rest[1], 50) };
      this.$text = ''; this.$textGr = 20; this.$textFarbe = [0, 0, 0]; this.$auto = false; this.$fix = false; this.$licht = true; this.$tv = 0;
      this.$texturAus(rest.slice(2));
    }
    setzeText(t, gr) { this.$text = t === null || t === undefined ? '' : rt.$str(t); if (gr !== undefined) this.$textGr = num(gr, 20); this.$tv++; this.$chg(); }
    gibText() { return this.$text; }
    setzeTextfarbe(r, g, b) { this.$textFarbe = [num(r, 0), num(g, 0), num(b, 0)]; this.$tv++; this.$chg(); }
    setzeFarbe(r, g, b) { super.setzeFarbe(r, g, b); this.$tv++; }
    setzeAutodrehung(b, achse) { this.$auto = !!b; this.$chg(); } // pAchsenfixierung: in der Übersicht ohne Werteangabe – hier ohne Wirkung
    setzeKamerafixierung(b) { this.$fix = !!b; this.$chg(); }
    setzeBeleuchtung(b) { this.$licht = !!b; this.$chg(); }
    setzeFaecherung(anzahl) { } // Fächerung: (noch) ohne Wirkung
  }
  cls(GLTafel, 'GLTafel');

  class GLTerrain extends GLObjekt {
    constructor(...args) {
      super();
      const [p, rest] = posArgs(args); this.$p = p;
      this.$karte = texName(rest[0]) || ''; this.$geo = { art: 'terrain', lx: 1000, ly: 100, lz: 1000 }; this.$unten = false;
      this.$hoehen = G.$hoehenkarte(this.$karte); this.$texturAus(rest.slice(1));
    }
    setzeAbmessungen(lx, ly, lz) { this.$geo = { art: 'terrain', lx: num(lx, 1000), ly: num(ly, 100), lz: num(lz, 1000) }; this.$gv++; this.$chg(); }
    zeigeUnterseite(b) { this.$unten = !!b; this.$chg(); }
    setzeHoehen(h) { if (Array.isArray(h) && h.length) { const n = h.length; this.$hoehen = { n, m: h[0].length, d: h.map(r => Array.from(r, v => num(v, 0))) }; this.$gv++; this.$chg(); } }
    /** Höhe über dem Punkt (x,z) in Weltkoordinaten (ohne Drehung/Skalierung des Terrains) */
    gibHoehe(x, z) {
      const g = this.$geo, H = this.$hoehen; if (!H) return this.$p[1];
      const u = ((x - this.$p[0]) / g.lx + 0.5) * (H.m - 1), v = ((z - this.$p[2]) / g.lz + 0.5) * (H.n - 1);
      if (u < 0 || v < 0 || u > H.m - 1 || v > H.n - 1) return this.$p[1];
      const i = Math.floor(v), j = Math.floor(u), fi = v - i, fj = u - j, at = (a, b) => H.d[Math.min(H.n - 1, a)][Math.min(H.m - 1, b)];
      const h = (at(i, j) * (1 - fj) + at(i, j + 1) * fj) * (1 - fi) + (at(i + 1, j) * (1 - fj) + at(i + 1, j + 1) * fj) * fi;
      return this.$p[1] + h * g.ly;
    }
  }
  cls(GLTerrain, 'GLTerrain');
  /** Höhenkarte aus einem Projektbild: Helligkeit 0…1, höchstens 129×129 Stützstellen */
  G.$hoehenkarte = function (name) {
    const b = G.$bild(name);
    if (!b) { if (name) warn(`GLOOP: Höhenkarte „${name}“ nicht im Projekt gefunden – das Terrain bleibt flach.`); return null; }
    const n = 129, c = document.createElement('canvas'); c.width = n; c.height = n;
    const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.drawImage(b.img, 0, 0, n, n);
    const px = ctx.getImageData(0, 0, n, n).data, d = [];
    for (let i = 0; i < n; i++) { const r = []; for (let j = 0; j < n; j++) { const k = (i * n + j) * 4; r.push((px[k] + px[k + 1] + px[k + 2]) / 765); } d.push(r); }
    return { n, m: n, d };
  };

  class GLLicht extends GLObjekt {
    constructor(...args) {
      super();
      const [p] = args.length ? posArgs(args) : [[-10000, 10000, 10000]];
      this.$p = p; this.$geo = { art: 'licht' }; this.$licht = { farbe: [1, 1, 1], abschw: 0, umgebung: null, glanz: [1, 1, 1] };
    }
    setzeFarbe(r, g, b) { this.$licht.farbe = [num(r, 1), num(g, 1), num(b, 1)]; this.$chg(); }
    /** 0 = keine Abschwächung; größer = das Licht wird mit der Entfernung d schneller schwächer: Helligkeit · 1/(1 + a·d) */
    setzeAbschwaechung(a) { this.$licht.abschw = Math.max(0, num(a, 0)); this.$chg(); }
    setzeHintergrundlicht(r, g, b) { this.$licht.umgebung = [num(r, 0), num(g, 0), num(b, 0)]; this.$chg(); }
    setzeGlanzlicht(r, g, b) { this.$licht.glanz = [num(r, 1), num(g, 1), num(b, 1)]; this.$chg(); }
  }
  cls(GLLicht, 'GLLicht');

  // ------------------------------------------------------------------ Boden, Himmel, Nebel (Oberklasse Object)
  /** gemeinsamer Teil von GLBoden und GLHimmel (in Java beide direkt Unterklassen von Object) */
  class Flaeche extends rt.JObject {
    constructor(t) { super(); this.$farbe = [1, 1, 1]; this.$textur = texName(t); warnTextur(this.$textur); this.$sichtbar = true; this.$v = 1; }
    setzeFarbe(r, g, b) { this.$farbe = [num(r, 1), num(g, 1), num(b, 1)]; this.$v++; }
    setzeTextur(t) { this.$textur = texName(t); warnTextur(this.$textur); this.$v++; }
    gibTextur() { return this.$textur ? new GLTextur(this.$textur) : null; }
    setzeSichtbarkeit(b) { this.$sichtbar = !!b; this.$v++; }
  }
  class GLBoden extends Flaeche {
    constructor(t) { super(t); S.boden = this; S.v++; }
    loesche() { if (S.boden === this) { S.boden = null; S.v++; } }
  }
  cls(GLBoden, 'GLBoden');
  class GLHimmel extends Flaeche {
    constructor(t) { super(t); S.himmel = this; S.v++; }
    loesche() { if (S.himmel === this) { S.himmel = null; S.v++; } }
  }
  cls(GLHimmel, 'GLHimmel');
  class GLNebel extends rt.JObject {
    constructor() { super(); this.$farbe = [0.8, 0.8, 0.85]; this.$von = 500; this.$bis = 5000; this.$v = 1; S.nebel = this; S.v++; }
    setzeFarbe(r, g, b) { this.$farbe = [num(r, 1), num(g, 1), num(b, 1)]; this.$v++; }
    setzeNebelbereich(a, b) { this.$von = num(a, 0); this.$bis = num(b, 5000); this.$v++; }
    loesche() { if (S.nebel === this) { S.nebel = null; S.v++; } }
  }
  cls(GLNebel, 'GLNebel');

  // ------------------------------------------------------------------ Kameras (öffnen je ein Fenster)
  const H = WG.ui && WG.ui.h ? WG.ui.h : null;
  class GLKamera extends rt.JObject {
    constructor(b, h) {
      super();
      const voll = b === undefined || typeof b === 'boolean';
      this.$b = voll ? 800 : Math.max(80, num(b, 800) | 0); this.$hh = voll ? 600 : Math.max(60, num(h, 600) | 0);
      this.$pos = [0, 0, 500]; this.$ziel = [0, 0, 0]; this.$oben = [0, 1, 0];
      this.$an = true; this.$einzelbild = 0; this.$achsen = false; this.$gitter = false; this.$v = 1;
      this.$fensterBauen(voll);
      S.kameras.push(this);
      G.$start();
    }
    $titel() { return 'GLOOP – ' + rt.$className(this.constructor); }
    $fensterBauen(voll) {
      const awt = WG.awt;
      const f = this.$frame = new awt.Frame(this.$titel());
      f.$closeOp = 3; // Fenster schließen beendet das Programm (wie GLOOP am Desktop)
      const ins = f.getInsets();
      f.setSize(this.$b + ins.left + ins.right, this.$hh + ins.top + ins.bottom);
      f.$frameEl.classList.add('gloop-frame');
      const c = this.$canvas = document.createElement('canvas');
      c.className = 'gloop-canvas'; c.tabIndex = 0; c.setAttribute('aria-label', '3D-Ansicht (GLOOP)');
      f.$contentBox.appendChild(c);
      G.$eingabeAnbinden(this, c);
      const pad = G.$steuerkreuz(this);
      if (pad) f.$contentBox.appendChild(pad);
      const beta = document.createElement('span'); beta.className = 'gloop-beta'; beta.textContent = 'BETA'; beta.title = 'GLOOP im Browser – noch in Erprobung';
      f.$titleText.after(beta);
      f.setVisible(true);
      if (voll) f.$toggleMax();
      setTimeout(() => { try { c.focus({ preventScroll: true }); } catch (e) { } }, 0);
    }
    $schliessen(still) { const f = this.$frame; if (!f) return; this.$frame = null; try { f.$visible = false; WG.awt.wm.remove(f); f.$frameEl.remove(); } catch (e) { } if (!still) { const i = S.kameras.indexOf(this); if (i >= 0) S.kameras.splice(i, 1); } }
    $chg() { this.$v++; }
    // --- Zustand
    an() { this.$an = true; } aus() { this.$an = false; }
    erstelleEinzelbild() { this.$einzelbild++; }
    zeigeAchsen(b) { this.$achsen = !!b; } zeigeGitter(b) { this.$gitter = !!b; }
    zeigeFenster(b) { if (this.$frame) this.$frame.setVisible(!!b); }
    setzeFensterposition(x, y) { if (this.$frame) this.$frame.setLocation(num(x, 0) | 0, num(y, 0) | 0); }
    setzeStereomodus(b) { if (b) warn('GLOOP: Der Stereomodus wird in W9K Classes (noch) nicht unterstützt.'); }
    setzeAugendistanz(d) { }
    gibBreite() { return this.$canvas ? Math.round(this.$canvas.clientWidth) || this.$b : this.$b; }
    gibHoehe() { return this.$canvas ? Math.round(this.$canvas.clientHeight) || this.$hh : this.$hh; }
    loesche() { const i = S.kameras.indexOf(this); if (i >= 0) S.kameras.splice(i, 1); this.$schliessen(true); }
    // --- Position und Blick
    setzePosition(a, b, c) { this.$pos = a instanceof GLVektor ? a.$a() : [num(a, 0), num(b, 0), num(c, 0)]; this.$chg(); }
    setzeBlickpunkt(a, b, c) { this.$ziel = a instanceof GLVektor ? a.$a() : [num(a, 0), num(b, 0), num(c, 0)]; this.$chg(); }
    setzeScheitelrichtung(a, b, c) { const u = V.norm(a instanceof GLVektor ? a.$a() : [num(a, 0), num(b, 1), num(c, 0)]); if (u[0] || u[1] || u[2]) { this.$oben = u; this.$chg(); } }
    gibX() { return this.$pos[0]; } gibY() { return this.$pos[1]; } gibZ() { return this.$pos[2]; }
    gibPosition() { return new GLVektor(...this.$pos); }
    gibBlickpunkt() { return new GLVektor(...this.$ziel); }
    gibBlickpunktX() { return this.$ziel[0]; } gibBlickpunktY() { return this.$ziel[1]; } gibBlickpunktZ() { return this.$ziel[2]; }
    gibScheitelrichtung() { const u = V.norm(this.$oben); return new GLVektor(u[0], u[1], u[2]); }
    gibBlickrichtung() { const d = V.norm(V.sub(this.$ziel, this.$pos)); return new GLVektor(d[0], d[1], d[2]); }
    verschiebe(a, b, c) { const d = a instanceof GLVektor ? a.$a() : [num(a, 0), num(b, 0), num(c, 0)]; this.$pos = V.add(this.$pos, d); this.$ziel = V.add(this.$ziel, d); this.$chg(); }
    /** In Blickrichtung fahren; der Blickpunkt fährt mit, damit die Kamera nicht „durch“ ihn hindurch umklappt */
    vor(w) { const d = V.mul(V.norm(V.sub(this.$ziel, this.$pos)), num(w, 0)); this.$pos = V.add(this.$pos, d); this.$ziel = V.add(this.$ziel, d); this.$chg(); }
    rotiere(w, ...a) {
      const [punkt, achse] = G.$achse(a);
      const r = Q.axis(achse, num(w, 0));
      this.$pos = V.add(punkt, Q.rot(r, V.sub(this.$pos, punkt))); this.$ziel = V.add(punkt, Q.rot(r, V.sub(this.$ziel, punkt))); this.$oben = Q.rot(r, this.$oben); this.$chg();
    }
    /** um den Blickpunkt schwenken: waagerecht um die Scheitelrichtung, senkrecht über die Seitenachse (ohne Überschlag) */
    schwenkeHorizontal(w) { const r = Q.axis(this.$oben, num(w, 0)); this.$pos = V.add(this.$ziel, Q.rot(r, V.sub(this.$pos, this.$ziel))); this.$chg(); }
    schwenkeVertikal(w) {
      const off = V.sub(this.$pos, this.$ziel), seite = V.norm(V.cross(this.$oben, off));
      if (!seite[0] && !seite[1] && !seite[2]) return;
      const neu = Q.rot(Q.axis(seite, -num(w, 0)), off);
      const cos = V.dot(V.norm(neu), this.$oben);
      if (Math.abs(cos) > 0.999) return; // nicht über den Scheitel kippen
      this.$pos = V.add(this.$ziel, neu); this.$chg();
    }
  }
  cls(GLKamera, 'GLKamera');
  class GLSchwenkkamera extends GLKamera { constructor(b, h) { super(b, h); this.$schwenk = true; } }
  cls(GLSchwenkkamera, 'GLSchwenkkamera');
  class GLEntwicklerkamera extends GLSchwenkkamera { constructor(b, h) { super(b, h); this.$achsen = true; this.$gitter = true; } }
  cls(GLEntwicklerkamera, 'GLEntwicklerkamera');

  // ------------------------------------------------------------------ Eingabe: Tastatur, Maus, Steuerkreuz
  const T = G.$tasten = { tasten: new Set(), puffer: [] };
  const M = G.$maus = { x: 0, y: 0, links: false, rechts: false, klickL: false, klickR: false, doppel: false, bewegt: false };
  const keyName = e => {
    const k = e.key;
    if (k === ' ' || k === 'Spacebar') return ' ';
    return k && k.length === 1 ? k.toLowerCase() : k;
  };
  const editierbar = el => !!(el && el.closest && el.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"], .CodeMirror, .wg-dialog, .wg-modal'));
  let tastaturAktiv = false;
  function tastaturAnbinden() {
    if (tastaturAktiv) return; tastaturAktiv = true;
    window.addEventListener('keydown', e => {
      const unserFenster = e.target && e.target.classList && e.target.classList.contains('gloop-canvas');
      if (!unserFenster && editierbar(e.target)) return;
      if (!S.kameras.length) return;
      const n = keyName(e); T.tasten.add(n);
      if (n.length === 1) T.puffer.push(e.key.charCodeAt(0)); else if (n === 'Enter') T.puffer.push(10); else if (n === 'Backspace') T.puffer.push(8);
      if (T.puffer.length > 64) T.puffer.shift();
      if (unserFenster && /^(Arrow|Tab$| $)/.test(n)) e.preventDefault();
      if (unserFenster && n === ' ') e.preventDefault();
    }, true);
    window.addEventListener('keyup', e => { T.tasten.delete(keyName(e)); }, true);
    window.addEventListener('blur', () => T.tasten.clear());
  }
  G.$eingabeAnbinden = function (kam, c) {
    tastaturAnbinden();
    const pos = e => { const r = c.getBoundingClientRect(); const zx = r.width ? c.clientWidth / r.width : 1, zy = r.height ? c.clientHeight / r.height : 1; return [Math.round((e.clientX - r.left) * zx), Math.round((e.clientY - r.top) * zy)]; };
    const zeiger = new Map(); let pinch = 0;
    c.addEventListener('contextmenu', e => e.preventDefault());
    c.addEventListener('pointerdown', e => {
      c.focus({ preventScroll: true }); c.setPointerCapture(e.pointerId);
      [M.x, M.y] = pos(e);
      if (e.button === 2) { M.rechts = true; M.klickR = true; } else { M.links = true; M.klickL = true; }
      zeiger.set(e.pointerId, [e.clientX, e.clientY]);
      if (zeiger.size === 2) { const [a, b] = [...zeiger.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); }
    });
    c.addEventListener('pointermove', e => {
      [M.x, M.y] = pos(e); M.bewegt = true;
      const alt = zeiger.get(e.pointerId); if (!alt) return;
      if (kam.$schwenk) {
        if (zeiger.size === 1) { kam.schwenkeHorizontal(-(e.clientX - alt[0]) * 0.4); kam.schwenkeVertikal((e.clientY - alt[1]) * 0.4); }
        else if (zeiger.size === 2) { zeiger.set(e.pointerId, [e.clientX, e.clientY]); const [a, b] = [...zeiger.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) kam.vor((d - pinch) * 2); pinch = d; return; }
      }
      zeiger.set(e.pointerId, [e.clientX, e.clientY]);
    });
    const hoch = e => { zeiger.delete(e.pointerId); pinch = 0; if (e.button === 2) M.rechts = false; else M.links = false; };
    c.addEventListener('pointerup', hoch); c.addEventListener('pointercancel', hoch);
    c.addEventListener('dblclick', () => { M.doppel = true; });
    c.addEventListener('wheel', e => { if (!kam.$schwenk) return; e.preventDefault(); kam.vor(-e.deltaY * (e.deltaMode === 1 ? 20 : 1)); }, { passive: false });
  };
  /** Bildschirm-Steuerkreuz (iPad ohne Tastatur): setzt dieselben Tasten wie die echte Tastatur */
  G.$steuerkreuz = function (kam) {
    const box = document.createElement('div'); box.className = 'gloop-pad';
    const knopf = document.createElement('button'); knopf.className = 'gloop-pad-toggle'; knopf.textContent = '⌨'; knopf.title = 'Steuerkreuz ein-/ausblenden (Tastatur auf dem iPad)';
    const feld = document.createElement('div'); feld.className = 'gloop-pad-keys'; feld.hidden = !('ontouchstart' in window);
    const tasten = [['w', 'W'], ['ArrowUp', '↑'], ['e', 'E'], ['a', 'A'], ['s', 'S'], ['d', 'D'], ['ArrowLeft', '←'], ['ArrowDown', '↓'], ['ArrowRight', '→'], [' ', '␣'], ['Enter', '⏎'], ['Escape', 'Esc']];
    for (const [k, t] of tasten) {
      const b = document.createElement('button'); b.textContent = t; b.dataset.k = k;
      const an = e => { e.preventDefault(); T.tasten.add(k); if (k.length === 1) T.puffer.push(k.charCodeAt(0)); b.classList.add('an'); };
      const ab = e => { e.preventDefault(); T.tasten.delete(k); b.classList.remove('an'); };
      b.addEventListener('pointerdown', an); b.addEventListener('pointerup', ab); b.addEventListener('pointerleave', ab); b.addEventListener('pointercancel', ab);
      feld.appendChild(b);
    }
    knopf.addEventListener('click', () => { feld.hidden = !feld.hidden; });
    for (const el of [knopf, feld]) el.addEventListener('pointerdown', e => e.stopPropagation());
    box.append(feld, knopf);
    return box;
  };

  const taste = n => T.tasten.has(n);
  class GLTastatur extends rt.JObject {
    constructor() { super(); tastaturAnbinden(); }
    links() { return taste('ArrowLeft'); } rechts() { return taste('ArrowRight'); } oben() { return taste('ArrowUp'); } unten() { return taste('ArrowDown'); }
    esc() { return taste('Escape'); } enter() { return taste('Enter'); } leertaste() { return taste(' '); } tab() { return taste('Tab'); }
    shift() { return taste('Shift'); } strg() { return taste('Control'); } alt() { return taste('Alt') || taste('AltGraph'); }
    backspace() { return taste('Backspace'); } entf() { return taste('Delete'); }
    bildAuf() { return taste('PageUp'); } bildAb() { return taste('PageDown'); } pos1() { return taste('Home'); } ende() { return taste('End'); } einfg() { return taste('Insert'); }
    f(n) { return taste('F' + n); }
    istGedrueckt(c) { if (c === undefined) return T.tasten.size > 0; const s = typeof c === 'number' ? String.fromCharCode(c) : String(c); return taste(s.toLowerCase()) || (s === ' ' && taste(' ')); }
    wurdeGedrueckt() { return T.puffer.length > 0; }
    gibZeichen() { return T.puffer.length ? T.puffer.shift() : 0; }
    loeschePuffer() { T.puffer.length = 0; }
  }
  cls(GLTastatur, 'GLTastatur');
  for (let i = 1; i <= 12; i++) GLTastatur.prototype['f' + i] = function () { return taste('F' + i); };

  class GLMaus extends rt.JObject {
    gibX() { return M.x; } gibY() { return M.y; }
    gedruecktLinks() { return M.links; } gedruecktRechts() { return M.rechts; }
    linksklick() { const k = M.klickL; M.klickL = false; return k; }
    rechtsklick() { const k = M.klickR; M.klickR = false; return k; }
    doppelklick() { const k = M.doppel; M.doppel = false; return k; }
    wirdBewegt() { const b = M.bewegt; M.bewegt = false; return b; }
  }
  cls(GLMaus, 'GLMaus');

  // ------------------------------------------------------------------ Sys
  const Sys = cls(class Sys extends rt.JObject { }, 'Sys');
  Object.assign(Sys, {
    beenden() { rt.$exit(0); },
    /** (pM) oder (pT, pM): erst der Titel, dann die Meldung (Übersicht GLOOP 3.7) – Ausgabe im Terminal */
    erstelleAusgabe(a, b) { rt.System.out.println(b === undefined ? rt.$str(a) : rt.$str(a) + ': ' + rt.$str(b)); },
    /** wartet auf eine Eingabe (Dialog des Browsers, wie Scanner.nextLine()); Abbrechen liefert "" */
    erwarteEingabe(titel) { return rt.$syncInput(titel === undefined || titel === null ? 'Eingabe:' : rt.$str(titel)); },
    /** Objekt unter dem Bildpunkt (x,y) des (ersten) Kamerafensters, sonst null */
    gibObjekt(x, y) { return G.$renderer && G.$renderer.pick ? G.$renderer.pick(num(x, 0), num(y, 0)) : null; },
  });

  // ------------------------------------------------------------------ Nachladen der Darstellung (three.js)
  G.basis = 'plugins/gloop/';
  G.version = (() => { try { const s = [...document.scripts].find(x => /plugins\/gloop\/gloop-rt\.js/.test(x.src)); const m = s && /[?&]v=([^&]+)/.exec(s.src); return m ? '?v=' + m[1] : ''; } catch (e) { return ''; } })();
  let laden = null;
  G.$start = function () {
    if (G.$renderer) { G.$renderer.wecken(); return; }
    if (!laden) {
      laden = import(new URL(G.basis + 'gloop-render.js' + G.version, document.baseURI).href)
        .then(mod => { G.$renderer = mod.erzeuge(G); G.$renderer.wecken(); })
        .catch(e => { laden = null; warn('GLOOP: Die 3D-Darstellung konnte nicht geladen werden (' + (e && e.message || e) + ').'); });
    }
    return laden;
  };

  Object.assign(G, { GLVektor, GLTextur, GLMaterial, GLObjekt, GLKugel, GLWuerfel, GLQuader, GLZylinder, GLKegel, GLKegelstumpf, GLTorus, GLPrismoid,
    GLTafel, GLTerrain, GLLicht, GLBoden, GLHimmel, GLNebel, GLKamera, GLSchwenkkamera, GLEntwicklerkamera, GLTastatur, GLMaus, Sys });
})();
