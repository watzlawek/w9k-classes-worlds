# GLOOP (3D) – Erweiterung für W9K Classes – BETA

> **BETA:** Die Erweiterung ist noch in Erprobung. Sie ist standardmäßig aus und in der Oberfläche als „BETA“ gekennzeichnet:
> im Erweiterungen-Dialog („GLOOP (3D, BETA)“), im Titel jedes 3D-Fensters und beim Namen des Beispielprojekts.

3D-Programmierung wie mit **GLOOP**, der Bibliothek der QUA-LiS NRW für die Einführungsphase.
Schülerprogramme schreiben wie im Original `import GLOOP.*;` und benutzen `GLKamera`, `GLLicht`, `GLKugel` … und `Sys.warte()`.
W9K Classes enthält eine **eigene Umsetzung der Schnittstelle** (Klassen- und Methodennamen nach GLOOP 3.7), ohne Code aus GLOOP.
Gezeichnet wird mit **three.js** (MIT), lokal mitgeliefert, mit WebGL 2. Das läuft auch auf iPads ohne WebGPU.

## Einschalten

* *Bearbeiten → Erweiterungen…* → „GLOOP (3D, BETA)“ (Standard: aus), danach neu laden – oder
* nur für eine Sitzung per URL: `bluej.html?plugin=gloop` (auch mit `#zip=…`-Direktlink kombinierbar) – oder
* über das **Angebot** beim Laden eines Projekts, das GLOOP benutzt: „Für diese Sitzung einschalten“ / „Immer einschalten“ / „Nein danke“.

Ist die Erweiterung aus, meldet der Compiler zum Beispiel: „Klasse 'GLKugel' (GLOOP: Erweiterung … ausgeschaltet – einschalten unter Bearbeiten → Erweiterungen…)“.

**Beispielprojekt:** *Projekt → Beispiele → GLOOP: Ufo und Kristalle (3D, BETA)*.
- `Spiel.main(…)`: Ufo mit den Pfeiltasten steuern und Kristalle einsammeln; Esc beendet.
- `new Formenschau()`: alle Grundkörper; im Objektmenü `drehen()`, `farbenWechseln()`, `materialGold()`.
- Die Texturen `himmel.png` und `gras.png` zeichnet die Erweiterung beim Öffnen selbst (keine fremden Bilder).

## Dateien

| Datei | Inhalt |
|---|---|
| `gloop.js` | Anmeldung bei `WG.plugins`, Java-Signaturen (`WG.types`), Paket `GLOOP` für „Imports wie in Java prüfen“, Angebot (`offerWhenInactive`), Beispielprojekt, Lizenzeinträge, CSS |
| `gloop-rt.js` | Laufzeit: Zustand der Objekte (Position, Quaternion, Skalierung, Farbe, Textur), Kameras mit Fenster (`WG.awt.Frame`), Tastatur, Maus, Steuerkreuz, `Sys` |
| `gloop-render.js` | ES-Modul, beim ersten `new GLKamera(…)` nachgeladen: gleicht in jedem Bild den Zustand mit einer three.js-Szene ab und zeichnet für jede Kamera |
| `vendor/three.module.min.js` | three.js r170 (≈ 690 KB), Lizenz `vendor/LICENSE-three.txt` |

`bluej.html` lädt `gloop-rt.js` und `gloop.js` (zusammen ≈ 60 KB). three.js und `gloop-render.js` kommen erst mit der ersten Kamera.

## Technik

* **Ablauf:** `Sys.warte()` / `Sys.warte(ms)` ist ein Wartepunkt wie `Thread.sleep`. Methoden mit `Sys.warte` werden zu Generatoren
  (Kern: `WG.types.SLEEP_CALLS`, `analyzeAsync`), `Sys.warte()` ohne Argument wartet ein Bild (16 ms).
  Die Darstellung läuft getrennt in `requestAnimationFrame`.
* **Vererbung:** Alle GL-Klassen außer `Sys` und `GLMaterial` sind vererbbar (`class Ufo extends GLKugel`), Feld `subclassable` im Typ-Register.
* **Fenster:** Jede Kamera öffnet ein verschiebbares Fenster des Fenstermanagers (wie Swing). `GLKamera()` ohne Größe füllt den
  Arbeitsbereich („Vollbild“). Das Schließen des Fensters beendet das Programm wie am Desktop.
  *Java-VM zurücksetzen* leert die Szene.
* **Schwenkkamera:** Ziehen schwenkt um den Blickpunkt, Mausrad oder zwei Finger zoomen (`vor`). Die Entwicklerkamera zeigt zusätzlich Achsen und Gitter.
* **iPad:** ⌨ unten rechts blendet ein Steuerkreuz mit Pfeilen, W/A/S/D/E, Leertaste, Enter und Esc ein. Auf Touch-Geräten ist es von Anfang an sichtbar.
* **Texturen** sind Bilder im Projektordner (`new GLKugel(0,0,0,50,"erde.jpg")`, `new GLHimmel("himmel.png")`).

## Umfang

| Gruppe | Klassen |
|---|---|
| Körper (`GLObjekt`) | `GLKugel`, `GLWuerfel`, `GLQuader`, `GLZylinder`, `GLKegel`, `GLKegelstumpf`, `GLTorus`, `GLPrismoid`, `GLTafel` (Text), `GLTerrain` (Höhenkarte), `GLLicht` |
| Umgebung | `GLBoden` (gekachelte Ebene in y = 0), `GLHimmel`, `GLNebel` |
| Kameras | `GLKamera`, `GLSchwenkkamera`, `GLEntwicklerkamera` |
| Eingabe, Hilfen | `GLTastatur`, `GLMaus`, `GLVektor`, `GLTextur`, `GLMaterial` (Konstanten wie `GOLD`, `SILBER`, `SMARAGD`), `Sys` |

Noch nicht umgesetzt: Stereomodus, `Sys.erwarteEingabe`, `setzeFaecherung`.

## Noch abzugleichen (BETA)

Diese Werte stammen aus der Kurzübersicht oder sind begründet gewählt. Sie sind noch nicht mit dem Original-GLOOP verglichen (OFFEN W1/W2):

- **Belegte Standardwerte:**
  - Kamera bei (0, 0, 500) mit Blick auf (0, 0, 0).
  - Licht bei (−10000, 10000, 10000), weiß.
- **Achsen:**
  - Für das Prismoid ist die z-Achse belegt; dieselbe Achse gilt hier für Zylinder, Kegel und Kegelstumpf.
  - Bei Kegelstumpf und Prismoid liegt Radius 1 bei −z.
  - Der Kegel zeigt mit der Spitze nach +z.
  - Der Torus liegt in der xy-Ebene; „Dicke“ ist der Radius des Rings.
- **Gewählte Werte:**
  - Öffnungswinkel 45°.
  - Bodenkacheln 500 × 500.
  - Nebel 500 bis 5000.
  - Umgebungslicht 0,2.
- **Signaturen** von `setzeHintergrundlicht`/`setzeGlanzlicht` (je r, g, b) und die Namen der `GLMaterial`-Konstanten.

Für den Abgleich nötig: 5–10 Vergleichsszenen aus Original-GLOOP (Quelltext + Screenshot).
