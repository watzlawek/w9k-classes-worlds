# GLOOP (3D) – Erweiterung für W9K Classes – BETA

> **BETA:** Die Erweiterung ist noch in Erprobung. Sie ist standardmäßig aus und in der Oberfläche als „BETA“ gekennzeichnet:
> im Erweiterungen-Dialog („GLOOP (3D, BETA)“), im Titel jedes 3D-Fensters und beim Namen des Beispielprojekts.

3D-Programmierung wie mit **GLOOP**, der Bibliothek der QUA-LiS NRW für die Einführungsphase.
Schülerprogramme schreiben wie im Original `import GLOOP.*;` und benutzen `GLKamera`, `GLLicht`, `GLKugel` … und `Sys.warte()`.
W9K Classes enthält eine **eigene Umsetzung der Schnittstelle**, ohne Code aus GLOOP. Klassen, Methoden und Parameternamen folgen der
„Klassen- und Methodenübersicht“ zu GLOOP 3.7 der QUA-LiS NRW (Autor der Bibliothek: Volker Quade) – siehe [Abgleich](#abgleich-mit-der-übersicht-gloop-37).
Maßgeblich bleibt das Original: <https://www.qua-lis.nrw.de/schulentwicklung/unterricht/mint/programmierung-mit-gloop>.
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
| `gloop-referenz.js` | **Die Schnittstelle als Daten:** alle Signaturen mit Parameternamen – Block `klassen` nach der Übersicht GLOOP 3.7 (22 Klassen, 216 Signaturen), Block `zusatz` für eigene Zusätze. Keine Beschreibungstexte (≈ 15 KB) |
| `gloop.js` | Anmeldung bei `WG.plugins`, meldet die Typen aus der Referenz an (`WG.types`), Paket `GLOOP` für „Imports wie in Java prüfen“, Hilfe-Einträge, Angebot (`offerWhenInactive`), Beispielprojekt, Lizenzeinträge, CSS, Selbstprüfung `WG.gloop.pruefe()` |
| `gloop-doku.js` | Erklärungen zu den Klassen: je Methode ein eigener Satz, der diese Umsetzung beschreibt (≈ 25 KB) |
| `gloop-rt.js` | Laufzeit: Zustand der Objekte (Position, Quaternion, Skalierung, Farbe, Textur), Kameras mit Fenster (`WG.awt.Frame`), Tastatur, Maus, Steuerkreuz, `Sys` |
| `gloop-render.js` | ES-Modul, beim ersten `new GLKamera(…)` nachgeladen: gleicht in jedem Bild den Zustand mit einer three.js-Szene ab und zeichnet für jede Kamera |
| `vendor/three.module.min.js` | three.js r170 (≈ 690 KB), Lizenz `vendor/LICENSE-three.txt` |

`bluej.html` lädt `gloop-rt.js`, `gloop-referenz.js`, `gloop-doku.js` und `gloop.js` (zusammen ≈ 100 KB). three.js und `gloop-render.js` kommen erst mit der ersten Kamera.

## Dokumentation der Klassen

* **Hilfe ▾ → GLOOP (Übersicht)** (nur bei eingeschalteter Erweiterung): alle Klassen nach Gruppen, mit Konstruktoren, eigenen und
  geerbten Methoden, den Parameternamen des Originals (`pX`, `pRadius`, `pOrt` …) und einem Satz Erklärung. Oben steht die Quelle.
* **Hilfe ▾ → GLOOP: Originaldokumentation (QUA-LiS NRW) ↗** öffnet die Seite der QUA-LiS in einem neuen Tab. Von dort wird nichts geladen.
* **Code-Vervollständigung:** `kugel.` zeigt die Methoden von `GLKugel` samt denen von `GLObjekt` mit Parameternamen, `Sys.` die
  statischen Methoden, `this.` in `class Mond extends GLKugel` auch die geerbten; `GLK` + Strg+Leertaste schlägt die Klassennamen vor.
* **Die Erklärungen sind eigene Texte** (`gloop-doku.js`) und beschreiben diese Umsetzung. Der Wortlaut der Originaldokumentation ist
  **nicht** enthalten: Auf der Seite der QUA-LiS ist GLOOP für die nicht-kommerzielle Nutzung in NRW freigegeben; eine Erlaubnis, die
  Dokumentation weiterzugeben, ist dort nicht genannt (Stand 01.12.2026) – W9K Classes steht aber unter GPL. Übernommen sind nur
  Namen, Typen und Parameternamen (die Schnittstelle).
* **Kennzeichnungen in den Texten:** „In W9K Classes …“ = die Übersicht 3.7 lässt das offen, so ist es hier gelöst.
  „Abweichung: …“ = W9K Classes verhält sich anders als dort beschrieben. „Zusatz von W9K Classes …“ = steht nicht in der Übersicht 3.7.
* **Pflege:** Signaturen stehen nur in `gloop-referenz.js` (neue eigene Methoden unter `zusatz`), die Texte in `gloop-doku.js` unter
  „Methode/Stelligkeit“, die Umsetzung in `gloop-rt.js`. `python3 tools/gloop/abgleich.py` prüft alle drei gegeneinander
  (läuft auch in `./deploy.sh --release`); `WG.gloop.pruefe()` in der Browser-Konsole prüft zur Laufzeit
  (`ohneUmsetzung` und `ohneText` müssen leer sein).
* Die Anzeige übernimmt der Kern (`core/js/ide/apidoc.js`, `BaseApp.showApiDoc`); der Eintrag im Hilfe-Menü kommt über den
  Hook `helpMenuItems`.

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

## Abgleich mit der Übersicht GLOOP 3.7

Stand 01.12.2026, gegen die „Klassen- und Methodenübersicht“ (Komplettübersicht, 10 Seiten) und die Grundlagenübersicht zu GLOOP 3.7.
Die Übersichten wurden über einen Web-Abruf der PDF-Dateien ausgelesen, nicht zeichengenau gegen die Dateien geprüft.
Zum Download bietet die QUA-LiS inzwischen GLOOP 4.5 an; eine neuere Übersicht ist dort nicht veröffentlicht.

* **Alle 22 Klassen und 216 Signaturen der Übersicht sind angemeldet und umgesetzt** – mit denselben Typen und Parameternamen.
* **Zusätze von W9K Classes** (stehen nicht in der Übersicht 3.7, in der Klassenübersicht gekennzeichnet; Programme, die sie benutzen,
  laufen im Original möglicherweise nicht): `GLMaterial` (15 Konstanten), der Konstruktor `GLTextur(String)`, `GLBoden()` und `GLHimmel()`
  ohne Textur, `GLTerrain` mit Textur, `GLTafel.setzeText(String)`, `GLObjekt.gibSichtbarkeit()`, `toString`/`equals`,
  die Attribute `x`, `y`, `z` von `GLVektor`, 19 Tastenmethoden (`leertaste`, `entf`, `bildAuf`, `bildAb`, `pos1`, `ende`, `einfg`, `f1`–`f12`),
  `Sys.erstelleAusgabe(Object)`. Liste: `python3 tools/gloop/abgleich.py --liste`.
* **Abweichungen im Verhalten:**

  | Methode | Übersicht 3.7 | W9K Classes |
  |---|---|---|
  | `Sys.warte()` | wartet 1 ms | wartet ein Bild lang (etwa 16 ms) |
  | `Sys.erstelleAusgabe`, `Sys.erwarteEingabe` | Konsole am unteren Rand des 3D-Fensters | Terminal bzw. Eingabedialog des Browsers |
  | `GLTafel.setzeKamerafixierung` | Tafel bleibt an fester Stelle im Kamerabild | Tafel dreht sich nur zur Kamera |
  | `GLTafel.setzeFaecherung`, `setzeAutodrehung(…, pAchsenfixierung)` | Fächer bzw. feste Achse | ohne Wirkung |
  | `GLLicht.setzeGlanzlicht` | Farbe der Glanzlichter | ohne Wirkung |
  | `GLLicht.setzeAbschwaechung` | Abschwächung mit der Entfernung (Formel nicht genannt) | Helligkeit · 1/(1 + pA · Entfernung) |
  | `GLKamera.setzeStereomodus`, `setzeAugendistanz` | Stereobild | nicht unterstützt |
  | `GLTerrain.setzeHoehen` | Feld 512 × 512 | Feldgröße frei, Werte 0 bis 1 |

* **Von der Übersicht offen gelassen** (hier gewählt, siehe unten): Startposition der Kamera, Achsenlage von Zylinder, Kegel,
  Kegelstumpf und Torus, Wertebereich der Farben, Winkeleinheit, Bedienung von Schwenk- und Entwicklerkamera.

## Noch abzugleichen (BETA)

Was die Übersicht 3.7 belegt und was hier gewählt ist. Die gewählten Werte sind noch nicht mit dem Original-GLOOP verglichen (OFFEN W1/W2):

- **Belegt (Übersicht 3.7):**
  - Licht bei (−10000, 10000, 10000), weiß.
  - Prismoid entlang der z-Achse.
- **Gewählt:**
  - Kamera bei (0, 0, 500) mit Blick auf (0, 0, 0).
- **Achsen:**
  - Wie beim Prismoid gilt die z-Achse hier auch für Zylinder, Kegel und Kegelstumpf.
  - Bei Kegelstumpf und Prismoid liegt Radius 1 bei −z.
  - Der Kegel zeigt mit der Spitze nach +z.
  - Der Torus liegt in der xy-Ebene; „Dicke“ ist der Radius des Rings.
- **Gewählte Werte:**
  - Öffnungswinkel 45°.
  - Bodenkacheln 500 × 500.
  - Nebel 500 bis 5000.
  - Umgebungslicht 0,2.
- Die Namen der `GLMaterial`-Konstanten (Zusatz, in der Übersicht 3.7 nicht belegt).

Für den Abgleich nötig: 5–10 Vergleichsszenen aus Original-GLOOP (Quelltext + Screenshot).
