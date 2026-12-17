# Änderungen

Alle nennenswerten Änderungen an W9K Classes und W9K Worlds (gemeinsame Version, siehe `core/js/version.js`).
Format nach [Keep a Changelog](https://keepachangelog.com/de/1.1.0/), Versionen nach [Semantic Versioning](https://semver.org/lang/de/).

Neues kommt unter **[Unveröffentlicht]**. Vor einem Release den Abschnitt in die neue Versionsnummer umbenennen
(z. B. `## [0.10.1] – 2026-12-05`) und dieselbe Nummer in `core/js/version.js` eintragen – der Abschnitt wird dann
automatisch Teil der Release-Notizen auf GitHub.

## [Unveröffentlicht]

## [0.11.0] – 2026-12-17

### Neu
- KI-Werkstatt (BETA): **Bilderkennung.** Neue Bausteine „Bilder aus dem Projekt“ (Label aus Dateiname, Ordner oder Tabelle),
  „Aufteilen“ für Bilder, „Bilder verändern“ (drehen, Rauschen, verdecken, Helligkeit, spiegeln, verschieben – auf Test- oder
  Trainingsbilder, auch als zusätzliche Kopien zur Datenvermehrung) und „Pixel-Merkmale“ (N × N, Farbe oder Graustufen).
  Netz, Entscheidungsbaum (bei Bildern mit Schwellenwerten) und k-nächste Nachbarn arbeiten mit Bildern wie mit Texten.
  Anzeigen: Galerie, vorher/nachher, „So sieht das Modell das Bild“, Gewichtsbilder der Neuronen, Fehlertabelle mit Bildern.
  Alles rechnet ganzzahlig und bitgleich zwischen Browsern; die Bilder verlassen das Gerät nicht.
- KI-Werkstatt: Umschalter „Text | Bilder | alle“ über der Palette, *Pipeline ▾ → Neue Bildkette*.
- KI-Werkstatt: Beispiel **„Ziffern: Handschrift erkennen“** (600 selbst gezeichnete Ziffern 0–9) unter Projekt ▾ → Beispiele.
- KI-Werkstatt: **Selbst ausprobieren** – in „Testen“/„Bewerten“ ein Bild zeichnen (auch mit Finger/Stift) oder hochladen und
  vom trainierten Modell erkennen lassen; „Ins Projekt speichern…“ macht daraus ein weiteres Trainingsbild.
- KI-Werkstatt: „Pixel-Merkmale“ mit Werten „1 bis 0 (dunkel = 1)“ für Schrift auf hellem Papier, dazu ein Hinweis, wenn fast alle Werte ≈ 1 sind.
- KI-Werkstatt: BETA-Hinweis mit ✕ ausblendbar, über „BETA“ in der Titelleiste wieder einblendbar (bleibt nach dem Neuladen gemerkt).
- KI-Werkstatt: Die Höhe des Ausgabebereichs lässt sich wie beim Terminal mit einer Ziehleiste ändern
  (Doppelklick: Standard, Pfeiltasten auf der Leiste; bleibt gemerkt). Ebenso die Breite der Einstellungen rechts.

### Behoben
- KI-Werkstatt: Entscheidungsbaum bei Bildern – die Frage nennt jetzt, was „größer als s“ bedeutet: bei „1 bis 0 (dunkel = 1)“
  *dunkler*, sonst *heller* (bisher stand bei invertierten Werten irreführend „heller als“).
- KI-Werkstatt: Entscheidungsbaum und k-nächste Nachbarn sprechen in Einstellungen und Infotext nicht mehr nur von Sätzen
  („mindestens Beispiele je Blatt“, Testbeispiel/Trainingsbeispiele). Ebenso „Testen“ (Testdaten statt Testsätze) und das
  Bewerten-Ergebnis, das in der Bildkette „(150 Testbilder)“ statt „Testsätze“ zeigt.
- KI-Werkstatt: k-nächste Nachbarn – die Trainingsgenauigkeit zählt ein Trainingsbeispiel nicht mehr als seinen eigenen Nachbarn
  (leave-one-out; bisher bei k = 1 immer 100 %). Gilt auch in KIPipeline.java. Testergebnisse unverändert.
- KI-Werkstatt-Tests: Der Testserver verlor bei vielen gleichzeitigen Skriptanfragen Verbindungen; daraus kamen zufällige Fehler
  wie „Cannot destructure property 'Color' of 'awt'“ und Zeitüberschreitungen. Die App selbst war nicht betroffen.

## [0.10.2] – 2026-12-01

### Neu
- README (GitHub-Startseite): Animation „Krater-Rover programmieren“ und Bildergalerie (W9K Classes, GLOOP, KI-Werkstatt, iPad).
  Die Bilder erzeugt `tools/quellcode/readme_bilder.py` automatisch aus der freien Kopie.
- Erweiterung Gitea: eigene `plugins/gitea/README.md` (Menü, Einrichtung mit OAuth2-Anwendung und CORS, Vorlagen im Unterricht, Datenschutz).
- Erweiterung GLOOP: **Hilfe ▾ → GLOOP (Übersicht)** mit allen 24 Klassen – Konstruktoren, eigene und geerbte Methoden, die Parameternamen
  des Originals (`pX`, `pRadius` …) und ein Satz Erklärung je Methode (eigene Texte). Zusätze von W9K Classes und Abweichungen vom Original
  sind gekennzeichnet. **Hilfe ▾ → GLOOP: Originaldokumentation (QUA-LiS NRW)** öffnet die Seite mit der offiziellen Dokumentation.
- Erweiterung GLOOP: Die Schnittstelle ist gegen die „Klassen- und Methodenübersicht“ zu GLOOP 3.7 abgeglichen – alle 22 Klassen und
  216 Signaturen sind umgesetzt. Neu sind dadurch: `Sys.erwarteEingabe()`, `GLTastatur.istGedrueckt()` ohne Parameter,
  `GLKamera.gibBlickpunktX/Y/Z()` und `gibScheitelrichtung()`, `GLObjekt.setzeSkalierung(double)` und `drehe(…, GLVektor)`,
  `GLTafel.setzeAutodrehung(boolean, int)`, bei `GLVektor` der Konstruktor mit sechs Zahlen, `drehe` und `rotiere` mit Zahlen.
- `tools/gloop/abgleich.py` prüft die Schnittstelle gegen die Referenz (`plugins/gloop/gloop-referenz.js`), auch vor jedem Release.
- Erweiterungen können Einträge ins Hilfe-Menü stellen (Hook `helpMenuItems`) und Bibliotheksklassen dokumentieren (`WG.apiDoc`).

### Behoben
- GLOOP, `rotiere` bei Körpern und Kameras: Die Achse wurde in der falschen Reihenfolge erwartet. Jetzt wie im Original zuerst der Ort
  (Punkt, durch den die Achse geht), dann die Richtung. **Programme, die `rotiere` benutzen, bitte prüfen.**
- GLOOP, `Sys.erstelleAusgabe(pT, pM)`: zuerst der Titel, dann die Meldung (war vertauscht).
- GLOOP, falsche Parameter: `GLLicht.setzeAbschwaechung` hat einen Wert (vorher drei) und wirkt jetzt wie beschrieben,
  `GLTafel.setzeFaecherung` erwartet eine ganze Zahl (vorher boolean), `Sys.gibObjekt` nimmt Kommazahlen.
- Code-Vervollständigung für GLOOP: `kugel.` und `Sys.` zeigten die Methoden von String. Jetzt erscheinen die Methoden der Klasse
  (samt geerbten, mit Parameternamen), auch für eigene Unterklassen wie `class Mond extends GLKugel`.
- Die Vervollständigung liest Bibliotheksklassen erst bei Bedarf aus dem Register. Klassen von Erweiterungen und Klassen ohne feste
  Vorschlagsliste (z. B. `Thread.`) bekommen damit passende Vorschläge statt einer allgemeinen Liste.

### Geändert
- Klassenübersichten (Hilfe ▾): Attribute wie `width` und `height` von `Dimension` stehen unter „Attribute“ statt unter „Konstanten“.

## [0.10.1] – 2026-11-29

### Behoben
- Code-Vervollständigung (beide Apps): Nach `if (Greenfoot.` erschienen die Methoden von Actor statt der von Greenfoot,
  weil die Klammer als Teil des Ausdrucks gelesen wurde. Die Vervollständigung bestimmt jetzt den Typ des Ausdrucks vor
  dem Punkt: statische Klassen (`Greenfoot.`, `Math.`), `this.`/`super.`, Methodenketten (`getWorld().getBackground().`),
  eigene Klassen samt Oberklassen, Variablen und Attribute mit deklariertem Typ, `System.out.`.
- Die Vorschlagsliste wird beim Weitertippen gefiltert (`Greenfoot.is` → `isKeyDown`).

### Geändert
- Code-Vervollständigung ohne Punkt (Strg+Leertaste) bietet auch die eigenen Methoden und Attribute der Klasse an.
- W9K Worlds: Knopf „x|y“ (Koordinaten) und Gitter erst ab Zellgröße 10. In Pixelwelten (Zellgröße 1) ist der Knopf
  ausgeblendet und der Menüeintrag „Koordinaten anzeigen“ ausgegraut.

## [0.10.0] – 2026-11-28

### Neu
- W9K Worlds: Beispielszenario **Krater-Rover (Mars)** – ein Rover erkundet einen Krater, weicht Hügeln aus, analysiert
  Gesteinsproben und setzt Marken (`fahre()`, `drehe("links")`, `huegelVorhanden("vorne")`, `gesteinVorhanden()`,
  `analysiereGestein()`, `setzeMarke()` …). Code und Bilder sind ein eigenes Werk (GPL); eigene Missionen als Unterklasse
  von `Krater` mit `super(false)`. Das Tutorial für W9K Worlds ist darauf umgestellt.
- *Hilfe ▾* verweist auf die jeweils andere App (Adresse einstellbar in `core/js/instanz.js`, Feld `apps`).
- Freie Kopie: Startskripte für Windows, macOS und Linux (`starten.bat`, `starten.command`, `starten.sh`),
  Startseite `start.html` und ausführliche `ANLEITUNG.md`.
- Lizenzübersicht der mitgelieferten Bestandteile in der README.

## [0.9.0] – 2026-11-28

Erste öffentliche Fassung (bis November 2026 „WebBlueJ“ und „WebGreenfoot“).

### Beide Apps
- Java wird vollständig im Browser übersetzt und ausgeführt; Projekte bleiben im Browser und lassen sich als ZIP im
  BlueJ- bzw. Greenfoot-Format sichern und öffnen (Dateiname mit Zeitstempel, abschaltbar).
- Kompilieren-Knöpfe zeigen den Kompilierstand; Einstellung „Imports wie in Java prüfen“.
- Eigene Klassen `List`, `Queue`, `Stack` (NRW-Abiturklassen) neben `java.util`.
- Terminal-Option „Bei jedem Methodenaufruf leeren“.
- Einführungen mit Screenshots, Lizenzübersicht unter *Hilfe ▾ → Lizenzen*.

### W9K Classes
- Klassendiagramm mit Zoom; Pfeile rechtwinklig wie in BlueJ oder direkt; gegenseitige Benutzt-Beziehung als zwei Pfeile.
- `main(String[])` startet mit frischen statischen Attributen.
- Swing-Teilmenge, Threads und ein virtuelles Netz für Client/Server-Übungen.

### W9K Worlds
- Welt mit Zoom (auch per Fingergeste), im Splitscreen erreichbar; Klassenleiste einklappbar.

### Erweiterungen
- GLOOP (3D, BETA) mit Beispielprojekt „Ufo und Kristalle“.
- KI-Werkstatt (BETA): maschinelles Lernen aus Bausteinen, Export als Java.
- Gitea: Projekte in Git-Repos sichern, Lehrervorlagen forken und mit der Vorlage abgleichen.
