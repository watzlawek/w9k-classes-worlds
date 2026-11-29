# W9K Classes & W9K Worlds

Java im Browser für den Informatikunterricht – ohne Installation, ohne Server-Logik, auch auf dem iPad.

<p align="center"><img src="docs/bilder/w9k-worlds.gif" width="960"
  alt="W9K Worlds: Im Beispiel Krater-Rover wird act() programmiert – mit Code-Vervollständigung –, dann kompiliert und gestartet; der Rover fährt los, analysiert eine Gesteinsprobe und hält am Rand des Kraters."></p>

* **W9K Classes** (`bluej.html`) – Klassen, Objekte und Methoden ausprobieren wie in BlueJ: Klassendiagramm, Objektleiste,
  Methodenaufrufe, `main`, Swing-Teilmenge, Threads und ein virtuelles Netz für Client/Server-Übungen.
* **W9K Worlds** (`index.html`) – Szenarien mit Welt und Akteuren wie in Greenfoot: `act()`, Bilder, Sounds, Tastatur.

Der Java-Quelltext wird vollständig im Browser übersetzt und ausgeführt. Projekte bleiben im Browser (IndexedDB) und lassen
sich als ZIP im BlueJ- bzw. Greenfoot-Format sichern und öffnen. Es werden keine externen Server oder CDNs benutzt.

W9K Classes und W9K Worlds (bis November 2026 „WebBlueJ“ und „WebGreenfoot“) sind unabhängige Projekte. Sie sind nicht mit dem
BlueJ/Greenfoot-Team oder King's College London verbunden; „BlueJ“ und „Greenfoot“ werden nur beschreibend genannt
(Herkunft des Quelltexts, Kompatibilität der Projektdateien).

| W9K Classes: Objekte erzeugen, Methoden aufrufen | Erweiterung GLOOP: 3D-Programmierung |
|---|---|
| <img src="docs/bilder/w9k-classes.png" alt="W9K Classes mit Klassendiagramm (Bank, Konto), zwei Konto-Objekten auf der Objektleiste und dem Ergebnis von getKontostand()"> | <img src="docs/bilder/gloop.png" alt="Beispiel Ufo und Kristalle: ein Ufo über einer Wiese mit grünen Kristallen, Anzeige Kristalle: 0"> |
| **Erweiterung KI-Werkstatt: maschinelles Lernen aus Bausteinen** | **Auf dem iPad: ohne Installation im Browser** |
| <img src="docs/bilder/ki-werkstatt.png" alt="KI-Werkstatt mit Pipeline aus Bausteinen (CSV, Aufteilen, Tokenisieren, Neuronales Netz, Bewerten) und Konfusionsmatrix"> | <img src="docs/bilder/ipad.png" alt="W9K Worlds auf einem Tablet: der Rover hat Marken gesetzt und meldet eine Gesteinsprobe"> |

## Lokal starten

1. Unter **Releases** die neueste `w9k-classes-worlds-<Version>.zip` herunterladen und entpacken (oder das Repo klonen).
2. Starten:
   * **Windows:** Doppelklick auf `starten.bat`
   * **macOS:** Doppelklick auf `starten.command`, beim ersten Mal mit Rechtsklick → *Öffnen*
   * **Linux:** `./starten.sh`
3. Der Browser öffnet `http://localhost:8000/start.html`; dort **W9K Classes** oder **W9K Worlds** wählen.

Die Apps brauchen einen einfachen Webserver, ein Doppelklick auf `index.html` (`file://`) reicht nicht. Jeder statische Server
geht, z. B. `python3 -m http.server 8000`. Ausführlich mit Betrieb im Schulnetz, eigener Installation, Gitea und
Fehlerbehebung: **[ANLEITUNG.md](ANLEITUNG.md)**.

## Erweiterungen

Unter *Bearbeiten ▾ → Erweiterungen…* ein- und ausschaltbar (Einzelheiten jeweils in `plugins/<name>/README.md`):

| Erweiterung | Inhalt | Standard |
|---|---|---|
| Gitea | Projekte in einem Gitea-Repo sichern, Vorlagen forken; Instanz in `plugins/gitea/config.js` eintragen | an |
| GLOOP (3D, BETA) | 3D-Programmierung mit der Schnittstelle der Bibliothek GLOOP (`import GLOOP.*;`), three.js lokal | aus |
| KI-Werkstatt (BETA) | maschinelles Lernen aus Bausteinen wie in Orange, Export als Java | aus |

## Eigene Installation

Für einen öffentlichen Betrieb die Angaben der Installation in **`core/js/instanz.js`** eintragen (Ansprechpartner,
Impressum, Datenschutz, Quelltext-Download) und die Seiten daneben legen; für die Gitea-Anbindung `plugins/gitea/config.js`.
Sonst muss am Code nichts angepasst werden.

## Aufbau

| Ordner | Inhalt |
|---|---|
| `core/` | gemeinsamer Kern: Java-Compiler und Laufzeit (`core/js/java`), Swing/AWT, Netz, IDE-Rahmen, Editor (CodeMirror) |
| `bluej/`, `greenfoot/` | app-spezifische Teile und mitgelieferte Beispiele (`data/`) |
| `plugins/` | Erweiterungen (Gitea, GLOOP, KI-Werkstatt) |
| `tutorial/` | Einführungen für Schülerinnen und Schüler (gebaut aus `tools/tutorials/`) |
| `demos/` | Testprojekte, entpackt |
| `docs/ARCHITECTURE.md` | Architektur |
| `tools/` | Werkzeuge: Tutorials bauen, KI-Werkstatt-Tests, App-Symbole |

## Lizenz

**GNU General Public License, Version 3 oder später, mit Classpath Exception**
(SPDX: `GPL-3.0-or-later WITH Classpath-exception-2.0`) – Lizenztext in [`LICENSE.txt`](LICENSE.txt), Classpath Exception und
alle Einzelheiten in [`NOTICE.md`](NOTICE.md). Eigene Programme, Szenarien und Vorlagen, die mit W9K Classes oder W9K Worlds
geschrieben werden, müssen nicht unter der GPL stehen.

Mitgelieferte Bestandteile anderer Urheber behalten ihre Lizenzen (dieselbe Übersicht zeigen die Apps unter *Hilfe ▾ → Lizenzen*):

| Bestandteil | Urheber | Lizenz |
|---|---|---|
| Greenfoot-Bildbibliothek, Beispielszenarien *Wombats*, *Ameisen*, *Lunar Lander*, *Autos (LTA)* | Greenfoot 3.9.0: Michael Kölling, Poul Henriksen, King's College London | GPL-2.0-or-later mit Classpath Exception, hier unter GPL-3.0-or-later; *Ameisen* zusätzlich frei verwendbar |
| [CodeMirror 5](core/vendor/codemirror/LICENSE) | Marijn Haverbeke und andere | MIT |
| [JSZip](core/vendor/JSZIP-LICENSE.md) | Stuart Knightley und andere | MIT (wahlweise GPLv3) |
| [PDF.js](core/vendor/pdfjs/LICENSE.txt) mit [Schriften](core/vendor/pdfjs/standard_fonts/) | Mozilla Foundation | Apache-2.0; Schriften: eigene Lizenzdateien |
| [three.js r170](plugins/gloop/vendor/LICENSE-three.txt) (Erweiterung GLOOP) | three.js authors | MIT |
| Schnittstelle der Erweiterung GLOOP (Klassen- und Methodennamen) | nach GLOOP 3.7 der QUA-LiS NRW | eigene Umsetzung ohne GLOOP-Code |

Eigene Werke unter der Projektlizenz: App-Symbole, Beispiele *Konto*, *Lager*, *Krater-Rover (Mars)*, *GLOOP: Ufo und Kristalle*.

Urheber: Klaus-Peter Watzlawek und Mitwirkende; abgeleitet von BlueJ 6.0.1 und Greenfoot 3.9.0 (King's College London).
