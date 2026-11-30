# Änderungen

Alle nennenswerten Änderungen an W9K Classes und W9K Worlds (gemeinsame Version, siehe `core/js/version.js`).
Format nach [Keep a Changelog](https://keepachangelog.com/de/1.1.0/), Versionen nach [Semantic Versioning](https://semver.org/lang/de/).

Neues kommt unter **[Unveröffentlicht]**. Vor einem Release den Abschnitt in die neue Versionsnummer umbenennen
(z. B. `## [0.10.1] – 2026-12-05`) und dieselbe Nummer in `core/js/version.js` eintragen – der Abschnitt wird dann
automatisch Teil der Release-Notizen auf GitHub.

## [Unveröffentlicht]

### Neu
- README (GitHub-Startseite): Animation „Krater-Rover programmieren“ und Bildergalerie (W9K Classes, GLOOP, KI-Werkstatt, iPad).
  Die Bilder erzeugt `tools/quellcode/readme_bilder.py` automatisch aus der freien Kopie.
- Erweiterung Gitea: eigene `plugins/gitea/README.md` (Menü, Einrichtung mit OAuth2-Anwendung und CORS, Vorlagen im Unterricht, Datenschutz).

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
