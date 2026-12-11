/* W9K Worlds/W9K Classes – Dokumentation von Bibliotheksklassen.
 * Die Signaturen stehen im Bibliotheks-Register (WG.types.LIB, nur Typen). Hier kommen Parameternamen und kurze Texte dazu:
 *
 *   WG.apiDoc.register('GLKugel', {
 *     text: 'Kugel.',                                   // ein, zwei Sätze zur Klasse
 *     ctorText: 'Kugel mit Mittelpunkt (x|y|z) …',      // gilt für alle Konstruktoren
 *     members: { 'GLKugel(double,double,double,double)': { params: ['x', 'y', 'z', 'radius'], text: '' },
 *                'setzeFarbe(double,double,double)':    { params: ['r', 'g', 'b'], text: 'Farbe aus …' } } });
 *
 * Benutzt von der Klassenübersicht (Hilfe ▾, BaseApp.showApiDoc) und der Code-Vervollständigung (editor.js).
 * Beide lesen das Register erst bei Bedarf – Klassen, die eine Erweiterung später anmeldet, sind sofort dabei.
 */
(function () {
  'use strict';
  window.WG = window.WG || {};
  const docs = {};
  const lib = n => (WG.types && WG.types.LIB && WG.types.LIB[n]) || null;
  const str = ty => { const t = WG.compilerCore && WG.compilerCore.t; return t ? t.str(ty) : (ty && ty.name) || '?'; };
  const key = (name, params) => name + '(' + params.map(str).join(',') + ')';
  /** Eintrag zu einer Signatur: zuerst bei der Klasse selbst, dann bei ihren Oberklassen – eine Unterklasse kann den Text
   *  einer geerbten Methode also durch einen eigenen ersetzen */
  function entry(owner, k) {
    for (let n = owner, g = 0; n && g < 20; g++) {
      const e = docs[n] && docs[n].members && docs[n].members[k]; if (e) return e;
      const d = lib(n); n = d ? d.superName : null;
    }
    return null;
  }
  const sigText = (name, params, names) => name + '(' + params.map((p, i) => str(p) + (names && names[i] ? ' ' + names[i] : '')).join(', ') + ')';
  /** Oberklassen einer Bibliotheksklasse ohne Object, nächste zuerst */
  function supers(cls) { const out = []; for (let d = lib(cls), g = 0; d && d.superName && d.superName !== 'Object' && lib(d.superName) && g < 20; d = lib(d.superName), g++) out.push(d.superName); return out; }

  WG.apiDoc = {
    register(cls, doc) {
      const alt = docs[cls] || {};
      docs[cls] = Object.assign({}, alt, doc, { members: Object.assign({}, alt.members, doc.members) });
    },
    get(cls) { return docs[cls] || null; },
    /** Klassen mit Dokumentation (z. B. die einer eingeschalteten Erweiterung) */
    classes() { return Object.keys(docs); },
    key,
    /** Beschreibung einer Bibliotheksklasse: Signaturen aus dem Register, ergänzt um Parameternamen und Texte.
     *  opts.inherited: Methoden und Attribute der Oberklassen (ohne Object) mit aufnehmen. Liefert null für unbekannte Klassen. */
    describe(cls, opts) {
      const d = lib(cls); if (!d) return null;
      const doc = docs[cls] || {};
      const one = (owner, name, params, extra) => { const e = entry(cls, key(name, params)) || {}; return Object.assign({ name, owner, sig: sigText(name, params, e.params), text: e.text || '' }, extra); };
      const methods = [], fields = [], seenM = new Set(), seenF = new Set();
      const add = owner => {
        const o = lib(owner);
        for (const m of o.methods) { const k = key(m.name, m.params); if (seenM.has(k)) continue; seenM.add(k); methods.push(one(owner, m.name, m.params, { ret: str(m.ret), isStatic: !!m.isStatic })); }
        for (const f of Object.values(o.fields)) { if (seenF.has(f.name)) continue; seenF.add(f.name); fields.push({ name: f.name, type: str(f.type), isStatic: !!f.isStatic, owner }); }
      };
      add(cls);
      if (opts && opts.inherited) for (const s of supers(cls)) add(s);
      return {
        name: cls, pkg: d.pkg || doc.pkg || '', superName: d.superName, isAbstract: !!d.isAbstract, text: doc.text || '', ctorText: doc.ctorText || '',
        ctors: d.ctors.map(c => one(cls, cls, c.params)), methods, fields,
      };
    },
    /** Vorschläge für die Code-Vervollständigung nach „objekt.“ (isStatic false: Methoden und Attribute samt geerbten)
     *  oder „Klasse.“ (isStatic true: nur statische). Leere Liste für unbekannte Klassen. */
    completions(cls, isStatic) {
      const d = this.describe(cls, { inherited: !isStatic }); if (!d) return [];
      return [...d.methods.filter(m => m.isStatic === !!isStatic).map(m => m.sig), ...d.fields.filter(f => f.isStatic === !!isStatic).map(f => f.name)];
    },
    /** Rückgabetyp einer Methode (ohne Typargumente), auch aus Oberklassen; null, wenn unbekannt */
    returnType(cls, name) {
      for (const n of [cls, ...supers(cls)]) { const d = lib(n); const m = d && d.methods.find(x => x.name === name); if (m) return str(m.ret).replace(/<.*>$/, ''); }
      return null;
    },
  };
})();
