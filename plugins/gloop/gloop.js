/* W9K Classes – Erweiterung „GLOOP (3D, BETA)“: Anmeldung, Java-Signaturen der GLOOP-Klassen, Beispielprojekt.
 * Eigene Umsetzung der Schnittstelle von GLOOP 3.7 (QUA-LiS NRW, Volker Quade) – ohne Code aus GLOOP. Paket wie im Original: import GLOOP.*;
 * Standard: aus. Einschalten unter Bearbeiten → Erweiterungen…, per URL-Parameter ?plugin=gloop (nur diese Sitzung)
 * oder über das Angebot, das erscheint, wenn ein Projekt GLOOP benutzt.
 * Laufzeit: gloop-rt.js (Zustand, Eingabe, Fenster). Darstellung: gloop-render.js + vendor/three.module.min.js (≈ 700 KB),
 * erst beim ersten new GLKamera(...) nachgeladen. Spezifikation: docs/netzwerk-gloop-plan.md Abschnitt 5, ARCHITECTURE 6.5.
 */
(function () {
  'use strict';
  if (!window.WG || !WG.plugins || !WG.types) return;
  const ID = 'gloop';
  const PKG = 'GLOOP';
  const perUrl = (() => { try { return new URLSearchParams(location.search).getAll('plugin').some(v => v.split(',').includes(ID)); } catch (e) { return false; } })();
  const KLASSEN = ['GLObjekt', 'GLKugel', 'GLWuerfel', 'GLQuader', 'GLZylinder', 'GLKegel', 'GLKegelstumpf', 'GLTorus', 'GLPrismoid', 'GLTafel', 'GLTerrain', 'GLLicht',
    'GLBoden', 'GLHimmel', 'GLNebel', 'GLKamera', 'GLSchwenkkamera', 'GLEntwicklerkamera', 'GLTastatur', 'GLMaus', 'GLVektor', 'GLTextur', 'GLMaterial', 'Sys'];

  // ------------------------------------------------------------------ Java-Signaturen
  let registriert = false;
  function registriereTypen() {
    if (registriert) return; registriert = true;
    const { cls } = WG.types;
    const R = 'WG.gloop.';
    const D3 = 'double,double,double';
    /** Konstruktoren (x,y,z | GLVektor, …maße) jeweils ohne und mit Textur (String oder GLTextur) */
    const ktor = masse => { const out = []; for (const p of [D3, 'GLVektor']) { const b = [p, ...masse].join(','); out.push(`(${b})`, `(${b},String)`, `(${b},GLTextur)`); } return out; };
    const pos = n => [`void ${n}(${D3})`, `void ${n}(GLVektor)`];

    cls('GLVektor', 'Object', { js: R + 'GLVektor', ctors: [`(${D3})`, '(GLVektor)', '(GLVektor,GLVektor)'], fields: ['double x', 'double y', 'double z'],
      methods: ['void addiere(GLVektor)', 'void subtrahiere(GLVektor)', 'void multipliziere(double)', 'void normiere()', 'void skaliereAuf(double)', 'void rotiere(double,GLVektor)',
        'double gibBetrag()', 'GLVektor gibKreuzprodukt(GLVektor)', 'double gibSkalarprodukt(GLVektor)', 'double gibX()', 'double gibY()', 'double gibZ()', 'String toString()', 'boolean equals(Object)'] });
    cls('GLTextur', 'Object', { js: R + 'GLTextur', ctors: ['(String)'] });
    const MAT = WG.gloop.MATERIAL_NAMEN || [];
    cls('GLMaterial', 'Object', { js: R + 'GLMaterial', isFinal: true, fields: MAT.map(n => `static float[][] ${n} => WG.gloop.GLMaterial.${n}`) });

    cls('GLObjekt', 'Object', { js: R + 'GLObjekt', isAbstract: true, methods: [
      ...pos('setzePosition'), ...pos('verschiebe'), 'double gibX()', 'double gibY()', 'double gibZ()', 'GLVektor gibPosition()',
      `void drehe(${D3})`, `void drehe(${D3},${D3})`, `void setzeDrehung(${D3})`, `void rotiere(double,${D3},${D3})`, 'void rotiere(double,GLVektor,GLVektor)',
      'void skaliere(double)', `void skaliere(${D3})`, `void setzeSkalierung(${D3})`,
      `void setzeFarbe(${D3})`, `void setzeGlanz(${D3},int)`, `void setzeSelbstleuchten(${D3})`, 'void setzeMaterial(float[][])',
      'void setzeTextur(String)', 'void setzeTextur(GLTextur)', 'GLTextur gibTextur()', 'void setzeQualitaet(int)',
      'void setzeSichtbarkeit(boolean)', 'boolean gibSichtbarkeit()', 'void loesche()', 'String toString()'] });
    cls('GLKugel', 'GLObjekt', { js: R + 'GLKugel', ctors: ktor(['double']) });
    cls('GLWuerfel', 'GLObjekt', { js: R + 'GLWuerfel', ctors: ktor(['double']) });
    cls('GLQuader', 'GLObjekt', { js: R + 'GLQuader', ctors: ktor(['double', 'double', 'double']) });
    cls('GLZylinder', 'GLObjekt', { js: R + 'GLZylinder', ctors: ktor(['double', 'double']) });
    cls('GLKegel', 'GLObjekt', { js: R + 'GLKegel', ctors: ktor(['double', 'double']) });
    cls('GLKegelstumpf', 'GLObjekt', { js: R + 'GLKegelstumpf', ctors: ktor(['double', 'double', 'double']) });
    cls('GLTorus', 'GLObjekt', { js: R + 'GLTorus', ctors: ktor(['double', 'double']) });
    cls('GLPrismoid', 'GLObjekt', { js: R + 'GLPrismoid', ctors: ktor(['double', 'double', 'int', 'double']), methods: ['void setzeMantelglaettung(boolean)'] });
    cls('GLTafel', 'GLObjekt', { js: R + 'GLTafel', ctors: ktor(['double', 'double']), methods: ['void setzeText(String)', 'void setzeText(String,double)', 'String gibText()', `void setzeTextfarbe(${D3})`,
      'void setzeAutodrehung(boolean)', 'void setzeKamerafixierung(boolean)', 'void setzeBeleuchtung(boolean)', 'void setzeFaecherung(boolean)'] });
    cls('GLTerrain', 'GLObjekt', { js: R + 'GLTerrain', ctors: [`(${D3},String)`, '(GLVektor,String)', `(${D3},String,String)`, `(${D3},String,GLTextur)`],
      methods: [`void setzeAbmessungen(${D3})`, 'void zeigeUnterseite(boolean)', 'void setzeHoehen(float[][])', 'double gibHoehe(double,double)'] });
    cls('GLLicht', 'GLObjekt', { js: R + 'GLLicht', ctors: ['()', `(${D3})`, '(GLVektor)'],
      methods: [`void setzeAbschwaechung(${D3})`, `void setzeHintergrundlicht(${D3})`, `void setzeGlanzlicht(${D3})`] });

    const flaeche = [`void setzeFarbe(${D3})`, 'void setzeTextur(String)', 'void setzeTextur(GLTextur)', 'GLTextur gibTextur()', 'void setzeSichtbarkeit(boolean)', 'void loesche()'];
    cls('GLBoden', 'Object', { js: R + 'GLBoden', ctors: ['()', '(String)', '(GLTextur)'], methods: flaeche });
    cls('GLHimmel', 'Object', { js: R + 'GLHimmel', ctors: ['()', '(String)', '(GLTextur)'], methods: flaeche });
    cls('GLNebel', 'Object', { js: R + 'GLNebel', ctors: ['()'], methods: [`void setzeFarbe(${D3})`, 'void setzeNebelbereich(double,double)', 'void loesche()'] });

    const kam = { ctors: ['()', '(int,int)'], methods: ['void an()', 'void aus()', 'void erstelleEinzelbild()', 'void zeigeAchsen(boolean)', 'void zeigeFenster(boolean)',
      'void setzeFensterposition(int,int)', 'void setzeStereomodus(boolean)', 'void setzeAugendistanz(double)', 'int gibBreite()', 'int gibHoehe()', 'void loesche()',
      ...pos('setzePosition'), ...pos('setzeBlickpunkt'), ...pos('setzeScheitelrichtung'), ...pos('verschiebe'),
      'double gibX()', 'double gibY()', 'double gibZ()', 'GLVektor gibPosition()', 'GLVektor gibBlickpunkt()', 'GLVektor gibBlickrichtung()',
      'void vor(double)', `void rotiere(double,${D3},${D3})`, 'void rotiere(double,GLVektor,GLVektor)', 'void schwenkeHorizontal(double)', 'void schwenkeVertikal(double)'] };
    cls('GLKamera', 'Object', { js: R + 'GLKamera', ...kam });
    cls('GLSchwenkkamera', 'GLKamera', { js: R + 'GLSchwenkkamera', ctors: kam.ctors });
    cls('GLEntwicklerkamera', 'GLSchwenkkamera', { js: R + 'GLEntwicklerkamera', ctors: kam.ctors });

    const tasten = ['links', 'rechts', 'oben', 'unten', 'esc', 'enter', 'leertaste', 'tab', 'shift', 'strg', 'alt', 'backspace', 'entf', 'bildAuf', 'bildAb', 'pos1', 'ende', 'einfg',
      ...Array.from({ length: 12 }, (_, i) => 'f' + (i + 1))];
    cls('GLTastatur', 'Object', { js: R + 'GLTastatur', ctors: ['()'], methods: [...tasten.map(t => `boolean ${t}()`), 'boolean istGedrueckt(char)', 'boolean wurdeGedrueckt()', 'char gibZeichen()', 'void loeschePuffer()'] });
    cls('GLMaus', 'Object', { js: R + 'GLMaus', ctors: ['()'], methods: ['int gibX()', 'int gibY()', 'boolean gedruecktLinks()', 'boolean gedruecktRechts()', 'boolean linksklick()', 'boolean rechtsklick()', 'boolean doppelklick()', 'boolean wirdBewegt()'] });
    // Sys.warte() ist ein Wartepunkt wie Thread.sleep: Aufrufer werden zu Generatoren (WG.types.SLEEP_CALLS, Compiler analyzeAsync)
    cls('Sys', 'Object', { js: R + 'Sys', isFinal: true, methods: ['static void warte() => $ASYNC_SLEEP', 'static void warte(int) => $ASYNC_SLEEP', 'static void beenden()',
      'static void erstelleAusgabe(String)', 'static void erstelleAusgabe(Object) => WG.gloop.Sys.erstelleAusgabe(rt.$str($1))', 'static void erstelleAusgabe(String,String)', 'static GLObjekt gibObjekt(int,int)'] });
    if (WG.types.SLEEP_CALLS) WG.types.SLEEP_CALLS.add('Sys.warte');
    // wie im Original vererbbar: class Ufo extends GLKugel, class MeineKamera extends GLSchwenkkamera …
    for (const n of KLASSEN) if (n !== 'Sys' && n !== 'GLMaterial' && WG.types.LIB[n]) WG.types.LIB[n].subclassable = true;

    // Paket für „Imports wie in Java prüfen“: import GLOOP.*;
    const LP = WG.compilerCore && WG.compilerCore.LIB_PACKAGES;
    if (LP) for (const n of KLASSEN) LP[n] = [PKG];
    if (WG.UNSUPPORTED_LIB_TYPES) for (const n of KLASSEN) WG.UNSUPPORTED_LIB_TYPES.delete(n);
  }
  /** ausgeschaltet: klare Meldung statt „Klasse nicht gefunden“ */
  function meldeAusgeschaltet() {
    if (registriert || !WG.UNSUPPORTED_LIB_TYPES) return;
    for (const n of KLASSEN) WG.UNSUPPORTED_LIB_TYPES.set(n, 'GLOOP: Erweiterung „GLOOP (3D, BETA)“ ausgeschaltet – einschalten unter Bearbeiten → Erweiterungen…');
  }

  // ------------------------------------------------------------------ Stil (Fenster, Steuerkreuz, BETA-Schild)
  const css = `
.gloop-frame .awt-content { background: #000; }
.gloop-canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; outline: none; touch-action: none; z-index: 1; }
.gloop-canvas:focus-visible { box-shadow: inset 0 0 0 2px #4a90d9; }
.gloop-fehler { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; color: #fff; font: 14px system-ui, sans-serif; padding: 20px; text-align: center; z-index: 1; }
.gloop-beta { display: inline-block; margin-left: 6px; padding: 0 4px; border-radius: 3px; background: #f0a020; color: #222; font: 700 9px/14px system-ui, sans-serif; letter-spacing: .5px; vertical-align: middle; }
.gloop-pad { position: absolute; right: 6px; bottom: 6px; z-index: 2; display: flex; align-items: flex-end; gap: 6px; }
.gloop-pad-toggle { width: 30px; height: 30px; border-radius: 6px; border: 1px solid rgba(255,255,255,.4); background: rgba(0,0,0,.45); color: #fff; font-size: 16px; cursor: pointer; }
.gloop-pad-keys { display: grid; grid-template-columns: repeat(3, 44px); gap: 4px; }
.gloop-pad-keys[hidden] { display: none; }
.gloop-pad-keys button { height: 40px; border-radius: 8px; border: 1px solid rgba(255,255,255,.45); background: rgba(0,0,0,.45); color: #fff; font: 600 15px system-ui, sans-serif; touch-action: none; user-select: none; -webkit-user-select: none; }
.gloop-pad-keys button.an { background: rgba(74,144,217,.85); }
.gloop-angebot { position: fixed; left: 50%; top: 52px; transform: translateX(-50%); z-index: 2500; display: flex; gap: 8px; align-items: center; flex-wrap: wrap; padding: 8px 12px; background: #fff7e0; border: 1px solid #e9cf86; border-radius: 8px; box-shadow: 0 4px 14px rgba(0,0,0,.18); font: 14px system-ui, sans-serif; color: #1f2933; max-width: 92vw; }`;
  const style = document.createElement('style'); style.dataset.gloop = ''; style.textContent = css; document.head.appendChild(style);

  // ------------------------------------------------------------------ Beispielprojekt (Texturen werden beim Öffnen gezeichnet)
  /** kleiner, reproduzierbarer Zufall für die Texturen */
  const zufall = seed => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  function texturHimmel() {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d');
    const v = g.createLinearGradient(0, 0, 0, 512); v.addColorStop(0, '#1d4f9c'); v.addColorStop(0.45, '#6fa8e6'); v.addColorStop(0.5, '#cfe4f7'); v.addColorStop(1, '#e8eef2');
    g.fillStyle = v; g.fillRect(0, 0, 1024, 512);
    const r = zufall(7);
    for (let i = 0; i < 70; i++) {
      const x = r() * 1024, y = 90 + r() * 140, w = 30 + r() * 90;
      for (let k = 0; k < 6; k++) { g.fillStyle = `rgba(255,255,255,${0.10 + r() * 0.12})`; g.beginPath(); g.ellipse(x + (r() - 0.5) * w, y + (r() - 0.5) * 14, w * (0.4 + r() * 0.4), 9 + r() * 10, 0, 0, Math.PI * 2); g.fill(); }
    }
    return c.toDataURL('image/png');
  }
  function texturGras() {
    const n = 128, c = document.createElement('canvas'); c.width = n; c.height = n; const g = c.getContext('2d');
    g.fillStyle = '#4f8a2e'; g.fillRect(0, 0, n, n);
    const r = zufall(42);
    for (let i = 0; i < 2600; i++) { const s = 0.55 + r() * 0.6; g.fillStyle = `rgb(${Math.round(70 * s)},${Math.round(140 * s)},${Math.round(45 * s)})`; g.fillRect(Math.floor(r() * n), Math.floor(r() * n), 1 + (r() < 0.3), 1 + (r() < 0.5) * 2); }
    return c.toDataURL('image/png');
  }
  const J = s => s.replace(/^\n/, '');
  const BEISPIEL = {
    id: 'gloop-ufo', name: 'GLOOP: Ufo und Kristalle (3D, BETA)', kind: 'bluej', sounds: {}, props: {},
    _bilder: null,
    get images() { if (!this._bilder) this._bilder = { 'himmel.png': texturHimmel(), 'gras.png': texturGras() }; return this._bilder; },
    files: {
      'Spiel.java': J(`
import GLOOP.*;

/**
 * Ufo-Spiel mit GLOOP: Steuere das Ufo mit den Pfeiltasten und sammle die
 * Kristalle ein. Esc beendet das Spiel.
 * Die Schwenkkamera lässt sich mit der Maus (oder einem Finger) drehen,
 * das Mausrad (oder zwei Finger) zoomt.
 *
 * Start: Rechtsklick auf die Klasse Spiel → void main(String[] args)
 *
 * @author Klaus-Peter Watzlawek (W9K Classes)
 * @version 2026-11
 */
public class Spiel
{
    private GLSchwenkkamera kamera;
    private GLLicht licht;
    private GLBoden boden;
    private GLHimmel himmel;
    private GLTastatur tastatur;
    private GLTafel anzeige;
    private Ufo ufo;
    private Kristall[] kristalle;
    private int punkte;

    public Spiel()
    {
        kamera = new GLSchwenkkamera(800, 600);
        kamera.setzePosition(0, 260, 760);
        kamera.setzeBlickpunkt(0, 40, -80);
        licht = new GLLicht();
        boden = new GLBoden("gras.png");
        himmel = new GLHimmel("himmel.png");
        tastatur = new GLTastatur();

        anzeige = new GLTafel(0, 260, -350, 360, 70);
        anzeige.setzeFarbe(0.1, 0.12, 0.3);
        anzeige.setzeTextfarbe(1, 0.9, 0.3);
        anzeige.setzeBeleuchtung(false);

        ufo = new Ufo(0, 0);
        kristalle = new Kristall[6];
        for (int i = 0; i < kristalle.length; i++) {
            kristalle[i] = new Kristall();
        }
        punkte = 0;
        zeigePunkte();
    }

    /**
     * Die Spielschleife: läuft, bis Esc gedrückt wird.
     */
    public void spielen()
    {
        while (!tastatur.esc()) {
            if (tastatur.links()) {
                ufo.bewegeUm(-6, 0);
            }
            if (tastatur.rechts()) {
                ufo.bewegeUm(6, 0);
            }
            if (tastatur.oben()) {
                ufo.bewegeUm(0, -6);
            }
            if (tastatur.unten()) {
                ufo.bewegeUm(0, 6);
            }
            ufo.schwebe();
            for (Kristall k : kristalle) {
                k.drehen();
                if (k.istNahBei(ufo)) {
                    k.versetzen();
                    punkte++;
                    zeigePunkte();
                }
            }
            Sys.warte();
        }
        Sys.erstelleAusgabe("Spiel beendet – " + punkte + " Kristalle gesammelt.");
        Sys.beenden();
    }

    private void zeigePunkte()
    {
        anzeige.setzeText("Kristalle: " + punkte, 30);
    }

    public int gibPunkte()
    {
        return punkte;
    }

    public static void main(String[] args)
    {
        Spiel spiel = new Spiel();
        spiel.spielen();
    }
}
`),
      'Ufo.java': J(`
import GLOOP.*;

/**
 * Ein Ufo aus drei GLOOP-Körpern (Komposition): Rumpf, Ring und Kuppel.
 * Alle Teile werden immer gemeinsam verschoben.
 */
public class Ufo
{
    private GLKugel rumpf;
    private GLTorus ring;
    private GLKugel kuppel;
    private double x;
    private double z;
    private double zeit;

    public Ufo(double x, double z)
    {
        this.x = x;
        this.z = z;
        zeit = 0;

        rumpf = new GLKugel(x, 60, z, 45);
        rumpf.skaliere(1, 0.35, 1);
        rumpf.setzeMaterial(GLMaterial.SILBER);

        ring = new GLTorus(x, 60, z, 48, 7);
        ring.drehe(90, 0, 0);
        ring.setzeFarbe(0.2, 0.6, 1.0);
        ring.setzeSelbstleuchten(0.1, 0.3, 0.6);

        kuppel = new GLKugel(x, 74, z, 20);
        kuppel.setzeFarbe(0.6, 0.9, 1.0);
        kuppel.setzeGlanz(1, 1, 1, 80);
    }

    /**
     * Verschiebt alle Teile des Ufos waagerecht.
     */
    public void bewegeUm(double dx, double dz)
    {
        x = x + dx;
        z = z + dz;
        rumpf.verschiebe(dx, 0, dz);
        ring.verschiebe(dx, 0, dz);
        kuppel.verschiebe(dx, 0, dz);
    }

    /**
     * Lässt das Ufo leicht auf und ab schweben.
     */
    public void schwebe()
    {
        zeit = zeit + 0.08;
        double dy = Math.sin(zeit) * 0.8;
        rumpf.verschiebe(0, dy, 0);
        ring.verschiebe(0, dy, 0);
        kuppel.verschiebe(0, dy, 0);
    }

    public double gibX()
    {
        return x;
    }

    public double gibZ()
    {
        return z;
    }
}
`),
      'Kristall.java': J(`
import GLOOP.*;

/**
 * Ein drehender Kristall (sechseckiges Prismoid), der an einer zufälligen
 * Stelle auf dem Boden steht.
 */
public class Kristall
{
    private GLPrismoid koerper;

    public Kristall()
    {
        koerper = new GLPrismoid(0, 40, 0, 18, 6, 6, 60);
        koerper.drehe(-90, 0, 0);
        koerper.setzeMaterial(GLMaterial.SMARAGD);
        versetzen();
    }

    /**
     * Setzt den Kristall an eine neue zufällige Stelle.
     */
    public void versetzen()
    {
        double x = Math.random() * 700 - 350;
        double z = Math.random() * 500 - 250;
        koerper.setzePosition(x, 40, z);
    }

    public void drehen()
    {
        koerper.drehe(0, 3, 0);
    }

    /**
     * Ist das Ufo weniger als 55 Einheiten (waagerecht) entfernt?
     */
    public boolean istNahBei(Ufo ufo)
    {
        double dx = koerper.gibX() - ufo.gibX();
        double dz = koerper.gibZ() - ufo.gibZ();
        return Math.sqrt(dx * dx + dz * dz) < 55;
    }
}
`),
      'Formenschau.java': J(`
import GLOOP.*;

/**
 * Alle Grundkörper von GLOOP nebeneinander – zum Ausprobieren über das
 * Objektmenü (z. B. drehen(), farbenWechseln()).
 * Die Entwicklerkamera zeigt Achsen und Gitter.
 */
public class Formenschau
{
    private GLEntwicklerkamera kamera;
    private GLLicht licht;
    private GLObjekt[] formen;

    public Formenschau()
    {
        kamera = new GLEntwicklerkamera(800, 500);
        kamera.setzePosition(0, 250, 650);
        licht = new GLLicht();
        formen = new GLObjekt[8];
        formen[0] = new GLKugel(-300, 50, 0, 40);
        formen[1] = new GLWuerfel(-200, 50, 0, 60);
        formen[2] = new GLQuader(-100, 50, 0, 50, 80, 30);
        formen[3] = new GLZylinder(0, 50, 0, 30, 80);
        formen[4] = new GLKegel(100, 50, 0, 35, 80);
        formen[5] = new GLKegelstumpf(200, 50, 0, 35, 15, 80);
        formen[6] = new GLTorus(300, 50, 0, 35, 10);
        formen[7] = new GLPrismoid(0, 50, 150, 35, 20, 5, 70);
        for (int i = 0; i < formen.length; i++) {
            formen[i].setzeFarbe(0.3 + i * 0.09, 0.5, 1.0 - i * 0.1);
        }
    }

    /**
     * Dreht alle Formen 360-mal um ein Grad (Animation).
     */
    public void drehen()
    {
        for (int schritt = 0; schritt < 360; schritt++) {
            for (GLObjekt f : formen) {
                f.drehe(0, 1, 0);
            }
            Sys.warte();
        }
    }

    public void farbenWechseln()
    {
        for (GLObjekt f : formen) {
            f.setzeFarbe(Math.random(), Math.random(), Math.random());
        }
    }

    public void materialGold()
    {
        for (GLObjekt f : formen) {
            f.setzeMaterial(GLMaterial.GOLD);
        }
    }
}
`),
    },
    readme: `PROJEKTNAME: GLOOP – Ufo und Kristalle (3D, BETA)
AUTOR/IN: Klaus-Peter Watzlawek (W9K Classes)

Beispielprojekt für die Erweiterung „GLOOP (3D, BETA)“ in W9K Classes.
GLOOP ist die 3D-Bibliothek der QUA-LiS NRW für die Einführungsphase.
W9K Classes bringt eine eigene Umsetzung der GLOOP-Schnittstelle mit (import GLOOP.*;).

Spiel.main(...)       Ufo mit den Pfeiltasten steuern, Kristalle einsammeln, Esc beendet.
                      Kamera: ziehen = schwenken, Mausrad/zwei Finger = zoomen.
                      Auf dem iPad blendet ⌨ unten rechts ein Steuerkreuz ein.
new Formenschau()     alle Grundkörper, Methoden über das Objektmenü ausprobieren.

Die Texturen himmel.png und gras.png sind selbst erzeugt (frei verwendbar).
BETA: Kamera-Standardwerte, Achsen von Zylinder/Kegel und Maßeinheiten sind noch
nicht mit dem Original-GLOOP abgeglichen.
`,
    project: `#BlueJ package file
dependency1.from=Spiel
dependency1.to=Ufo
dependency1.type=UsesDependency
dependency2.from=Spiel
dependency2.to=Kristall
dependency2.type=UsesDependency
dependency3.from=Kristall
dependency3.to=Ufo
dependency3.type=UsesDependency
package.numDependencies=3
package.numTargets=4
project.charset=UTF-8
target1.height=50
target1.name=Spiel
target1.type=ClassTarget
target1.width=90
target1.x=70
target1.y=60
target2.height=50
target2.name=Ufo
target2.type=ClassTarget
target2.width=90
target2.x=290
target2.y=60
target3.height=50
target3.name=Kristall
target3.type=ClassTarget
target3.width=90
target3.x=290
target3.y=190
target4.height=50
target4.name=Formenschau
target4.type=ClassTarget
target4.width=110
target4.x=60
target4.y=190
`,
  };
  if (Array.isArray(WG.BLUEJ_EXAMPLES) && !WG.BLUEJ_EXAMPLES.some(e => e.id === BEISPIEL.id)) WG.BLUEJ_EXAMPLES.push(BEISPIEL);
  if (WG.LICENSES) {
    if (WG.LICENSES.examples && WG.LICENSES.examples.bluej) WG.LICENSES.examples.bluej.push({ id: BEISPIEL.id, name: BEISPIEL.name, authors: 'Klaus-Peter Watzlawek (W9K Classes); Texturen selbst erzeugt', license: 'GPL 3 oder später mit Classpath Exception' });
    if (WG.LICENSES.libs) WG.LICENSES.libs.push(
      { name: 'three.js r170 (3D-Darstellung der Erweiterung GLOOP)', authors: 'three.js authors', license: 'MIT', file: 'plugins/gloop/vendor/LICENSE-three.txt' },
      { name: 'GLOOP-Schnittstelle (Klassen- und Methodennamen)', authors: 'nach GLOOP 3.7 der QUA-LiS NRW (Volker Quade); in W9K Classes eigene Umsetzung ohne GLOOP-Code', license: 'GPL 3 oder später mit Classpath Exception (Umsetzung)' });
  }

  // ------------------------------------------------------------------ Anmeldung
  const nutztGloop = proj => !!(proj && proj.files && Object.values(proj.files).some(s => /^\s*import\s+GLOOP\s*\.|\bnew\s+GL(Kamera|Schwenkkamera|Entwicklerkamera|Kugel|Wuerfel|Quader|Licht|Zylinder|Kegel|Torus)\s*\(/m.test(String(s))));
  const plugin = {
    id: ID,
    name: 'GLOOP (3D, BETA)',
    version: '0.1.0-beta',
    description: 'BETA – noch in Erprobung. 3D-Programmierung wie mit GLOOP (QUA-LiS NRW, EF): import GLOOP.*; GLKamera, GLLicht, GLKugel … Sys.warte(). ' +
      'Eigene Umsetzung mit three.js (lokal, WebGL 2), Steuerkreuz fürs iPad, Beispielprojekt unter Projekt → Beispiele. Nur W9K Classes.',
    get defaultEnabled() { return perUrl; },
    init(app) { this.app = app; if (app.appKind === 'bluej') registriereTypen(); },
    /** Ausgeschaltet, aber das Projekt benutzt GLOOP: anbieten, die Erweiterung einzuschalten */
    offerWhenInactive(app, proj) {
      if (app.appKind !== 'bluej' || !nutztGloop(proj)) return;
      try { if (sessionStorage.getItem('wg.gloop.abgelehnt.' + proj.id)) return; } catch (e) { }
      const alt = document.querySelector('.gloop-angebot'); if (alt) alt.remove();
      const h = WG.ui.h;
      const weg = () => bar.remove();
      const bar = h('div', { class: 'gloop-angebot', role: 'status' },
        h('span', null, '🧊 Dieses Projekt benutzt GLOOP (3D). Dafür gibt es die Erweiterung „GLOOP (3D, BETA)“.'),
        h('button', { class: 'wg-btn primary', onClick: () => { weg(); WG.gloop.sitzungAktivieren(app); } }, 'Für diese Sitzung einschalten'),
        h('button', { class: 'wg-btn', onClick: () => { weg(); WG.plugins.setEnabled(ID, true); WG.gloop.sitzungAktivieren(app); } }, 'Immer einschalten'),
        h('button', { class: 'wg-btn', title: 'Für dieses Projekt in dieser Sitzung nicht mehr fragen', onClick: () => { weg(); try { sessionStorage.setItem('wg.gloop.abgelehnt.' + proj.id, '1'); } catch (e) { } } }, 'Nein danke'));
      document.body.appendChild(bar);
    },
  };
  WG.gloop = WG.gloop || {};
  /** Ausgeschaltete Erweiterung ohne Neuladen für diese Sitzung einschalten und neu übersetzen */
  WG.gloop.sitzungAktivieren = function (app) {
    if (!app.plugins.includes(plugin)) { app.plugins.push(plugin); plugin.init(app); }
    if (app.compile) app.compile();
  };
  WG.plugins.register(plugin);
  // Meldung für ausgeschaltete Erweiterung (init() registriert die Typen und hebt die Meldung auf)
  if (!WG.plugins.isEnabled(ID)) meldeAusgeschaltet();
})();
