# Architektur von W9K Worlds / W9K Classes

Diese Seite richtet sich an Entwicklerinnen und Entwickler, die den Code verstehen, erweitern oder warten wollen.
Sie beschreibt den Aufbau, die wichtigsten Abläufe und die Konventionen. Die Bedienung steht in der [README](../README.md).

> **Entstehung:** Der Code wurde im Herbst 2026 von Claude (Anthropic) im Auftrag und in enger Abstimmung mit
> Klaus-Peter Watzlawek entwickelt – als Web-Neuimplementierung von Greenfoot 3.9.0 und BlueJ 6.0.1 für den
> Informatikunterricht (iPads, Chromebooks, Schul-PCs ohne Installation).

---

## 1. Leitprinzipien

| Prinzip | Konsequenz im Code |
|---|---|
| **Nur Browser, kein Server-Code** (DS-GVO) | Reine statische Dateien (HTML/CSS/JS). Kein PHP, kein Node-Backend, keine Datenbank auf dem Server. Kompilieren und Ausführen passiert vollständig im Browser. |
| **Keine externen Quellen** | Alle Bibliotheken liegen unter `core/vendor/` (CodeMirror, JSZip, PDF.js). Kein CDN, keine Web-Fonts, kein Tracking. Einzige optionale Netzverbindung: die schuleigene Gitea-Instanz (Plugin). |
| **Kein Build-Schritt** | Klassische `<script>`-Dateien in fester Reihenfolge, gemeinsamer Namensraum `window.WG`. Bearbeiten → Neuladen. `deploy.sh` hängt nur Cache-Busting-Parameter an. |
| **Kompatibel zu BlueJ/Greenfoot** | Projekte werden im Original-Format gelesen und geschrieben (`package.bluej`, `project.greenfoot`, `README.TXT`, Ordner `images/`, `sounds/`); Import → Export ist verlustfrei. |
| **Ein Kern, zwei Oberflächen** | Compiler, Laufzeit, Editor, Projektmodell und Plugins sind gemeinsam (`core/`); `greenfoot/` und `bluej/` enthalten nur das jeweils Spezifische. |

---

## 2. Systemüberblick

```mermaid
flowchart LR
  subgraph Browser["Browser"]
    direction TB
    UI["IDE-Oberfläche<br/>W9K Worlds / W9K Classes"]
    C["Java→JS-Compiler"]
    R["Laufzeit + Runner"]
    S[("IndexedDB<br/>Projekte")]
    LS[("localStorage<br/>Einstellungen, Gitea-Token")]
    UI --> C --> R
    UI <--> S
    UI <--> LS
  end
  W["Webserver<br/>nur statische Dateien"] -- "HTML/JS/CSS (einmalig)" --> Browser
  G["Gitea-Instanz der Schule<br/>REST-API + OAuth2"] <-. "optional: Plugin Gitea<br/>(CORS, Bearer-Token)" .-> UI
  Z["ZIP-Dateien<br/>BlueJ / Greenfoot"] <-. "Import / Export" .-> UI
```

Der Webserver liefert nur Dateien aus; er sieht weder Quelltexte noch Schülerdaten. Projekte liegen im Browser
(IndexedDB) oder – mit dem Gitea-Plugin – im Repo der Schülerin / des Schülers.

---

## 3. Verzeichnisse und Schichten

```mermaid
flowchart TB
  subgraph Apps["Oberflächen"]
    GF["greenfoot/js<br/>App, Welt, Klassenbaum,<br/>Greenfoot-API"]
    BJ["bluej/js<br/>BlueJApp, Klassendiagramm,<br/>Objektleiste"]
  end
  subgraph Plugins["plugins/"]
    GT["gitea/<br/>Git-Anbindung"]
  end
  subgraph IDE["core/js/ide – gemeinsame IDE"]
    BA["base-app.js<br/>BaseApp"]
    ED["editor.js + autolayout.js<br/>scopes.js + colors.js"]
    PR["project.js<br/>Projektmodell, ZIP, IndexedDB"]
    WS["worksheet.js<br/>Arbeitsblätter, Dateien"]
    JD["javadoc.js"]
    PL["plugins.js<br/>Hook-Schnittstelle"]
    UIH["ui.js<br/>Menüs, Dialoge, DOM-Helfer"]
  end
  subgraph AWT["core/js/awt – Swing/AWT-Teilmenge"]
    AW["awt.js, swing.js,<br/>awt-types.js"]
  end
  subgraph Java["core/js/java – Sprache"]
    LX["lexer.js"] --> PA["parser.js"] --> CC["compiler-core / -expr / -stmt"]
    TY["types.js<br/>Bibliotheks-Signaturen"] --> CC
    RT["rt.js<br/>java.lang / java.util"]
    TH["threads.js<br/>Threads, Monitore"]
    RU["runner.js"]
  end
  NET["core/js/net<br/>virtuelles Netz (Sockets)"]
  V["core/vendor<br/>CodeMirror 5, JSZip, PDF.js"]
  GF --> BA
  BJ --> BA
  GT --> PL
  BA --> ED & PR & WS & JD & PL & UIH
  BA --> CC
  BA --> RU
  GF --> RT
  AW --> RT
  NET --> TH --> RT
  ED --> V
  PR --> V
  WS --> V
```

| Ordner / Datei | Aufgabe |
|---|---|
| `index.html`, `bluej.html` | Einstiege. Laden alle Skripte in fester Reihenfolge und starten `new WG.App()` bzw. `new WG.BlueJApp()`. |
| `core/js/java/` | **Java-Teilmenge**: Lexer, Parser (AST), Typsystem und Bibliotheks-Signaturen, Compiler (Java → JavaScript), Laufzeitbibliothek, Runner. |
| `core/js/net/` | **Virtuelles Netz**: `java.net`-Sockets und Text-Ströme aus `java.io` (siehe 4.3b). |
| `core/js/awt/` | **Swing/AWT-Teilmenge** für GUI-Programme in BlueJ (Fenster als HTML, `Graphics` auf Canvas). |
| `core/js/ide/` | **Gemeinsame IDE**: `BaseApp` (Menüs, Terminal, Kompilieren, Projekte laden/speichern), Editor, Projektmodell, Plugins, Arbeitsblätter. |
| `greenfoot/` | Greenfoot-API (`World`, `Actor`, `GreenfootImage`, `Greenfoot` …), Simulation, Greenfoot-Oberfläche, Bildbibliothek und Beispielszenarien. |
| `bluej/` | Klassendiagramm (SVG), Objektleiste und Inspektor, Klassenvorlagen, Beispielprojekte. |
| `plugins/gitea/` | Optionale Git-Anbindung über die Gitea-REST-API. |
| `core/vendor/` | Mitgelieferte Bibliotheken (Lizenzen liegen daneben). |
| `demos/` | Test- und Demoprojekte für Entwickler (z. B. ChatCatz), werden nicht ausgeliefert. |
| `docs/` | Diese Architekturbeschreibung, die Planungsdokumente mit Umsetzungsstand und die Sammelliste offener Punkte (`OFFEN.md`). |
| `tools/codevorlagen/` | Werkzeuge des Skills `interaktives-arbeitsblatt` für Codevorlagen: `bluej_projekt.py` (ZIP bauen, mit javac prüfen), `webbluej_test.py` (headless in der IDE prüfen), Snippet, `bluej-code.js/.css` (Java-Code in Arbeitsblättern im Editorstil; erzeugt von `make_bluej_code.py` aus `autolayout.js`, `scopes.js`, `colors.js` – nach Änderungen dort neu erzeugen). Nicht ausgeliefert. |

**Ladereihenfolge** (siehe `bluej.html`/`index.html`): Vendor → `core/data/icons` und Beispieldaten → `java/lexer, parser, types` →
`awt/awt-types` → `java/rt, threads` → `net/net-types, net` → `awt/awt, swing` → `java/compiler-*` → `java/runner` →
(Greenfoot: `image, world, greenfoot`) → `ide/project, ui, plugins, javadoc, apidoc, autolayout, scopes, colors, worksheet, editor, base-app` →
`plugins/gitea/config, gitea` → App-Skripte.
Jede Datei ist eine IIFE, die genau ihre Teile an `window.WG` hängt (`WG.parseJava`, `WG.compileJava`, `WG.rt`, `WG.BaseApp` …).

---

## 4. Java im Browser: vom Quelltext zur Ausführung

### 4.1 Pipeline

```mermaid
flowchart LR
  SRC["*.java<br/>(project.files)"] --> LEX["Lexer<br/>WG.lex"]
  LEX --> PAR["Parser<br/>WG.parseJava → AST"]
  PAR --> P1["Pass 1: Deklarationen<br/>Klassen, Felder, Methoden,<br/>Vererbung, Generics"]
  TYP["types.js<br/>Bibliotheks-Signaturen"] --> P1
  P1 --> P2["Pass 2: Typprüfung<br/>+ Code-Erzeugung"]
  P2 --> OUT["Ergebnis<br/>js, classes (Meta),<br/>lineMap, errors"]
  OUT -->|ok| LOAD["WG.loadCompiled<br/>new Function(rt, gf)"]
  OUT -->|Fehler| ERR["Editor markiert Zeilen,<br/>Terminal listet Fehler"]
  LOAD --> MOD["Klassen-Objekte<br/>(JS-Klassen)"]
  MOD --> RUN["Runner / Simulation"]
```

* **Einstieg:** `BaseApp.compile()` ruft `WG.compileJava(project.files)` auf (`compiler-stmt.js`), das intern `CompilerCore` nutzt.
* **Statische Typisierung:** Der Compiler prüft Typen wie `javac` (Überladung, Zuweisungskompatibilität, Generics, Interfaces,
  abstrakte Klassen …) und liefert deutsche Fehlermeldungen mit Datei/Zeile/Spalte.
* **Ausgabe:** Ein einziger JavaScript-String mit allen Benutzerklassen als JS-Klassen. `WG.loadCompiled` führt ihn mit
  `new Function('rt', 'gf', js)` aus – `rt` ist die Laufzeitbibliothek, `gf` die Greenfoot-API.
* **Zeilenzuordnung:** `lineMap` bildet JS-Zeilen auf Java-Zeilen ab; der Runner übersetzt damit Stacktraces bei Laufzeitfehlern
  (`NullPointerException` in `Konto.java:12`).
* **Metadaten** (`res.classes`): Felder, Methoden, Konstruktoren, Oberklassen, „benutzt“-Beziehungen – genutzt von
  Klassendiagramm, Objektmenüs, Inspektor, Javadoc-Ansicht und Code-Vervollständigung.

### 4.2 Bibliotheken beschreiben (`types.js`)

Java-Bibliotheksklassen werden mit einer kleinen Signatur-DSL deklariert und auf JS-Implementierungen abgebildet:

```js
cls('ArrayList', 'Object', {
  js: 'rt.ArrayList', typeParams: ['E'], interfaces: ['List'],
  ctors: ['()', '(int) => new rt.ArrayList()', '(Collection<? extends E>)'],
  methods: ['void ensureCapacity(int) => undefined', 'void trimToSize() => undefined'],
});
```

* Links die Java-Signatur, optional rechts `=> JS-Ausdruck` (Template) für Sonderfälle; sonst gleichnamige Methode im JS-Objekt.
* Eine neue Bibliotheksklasse = Signatur in `types.js` (bzw. `awt-types.js`) + Implementierung in `rt.js` (bzw. `awt.js`/`swing.js`/`greenfoot/js`).
* Nicht unterstützte Klassen stehen in `WG.UNSUPPORTED_LIB_TYPES` → verständliche Fehlermeldung statt „Typ unbekannt“.

### 4.3 Warten ohne Blockieren: Generatoren

Java-Programme warten (`Greenfoot.delay`, `Greenfoot.ask`, `Thread.sleep`, Endlosschleifen). JavaScript im Browser darf den
Haupt-Thread aber nicht blockieren. Lösung: Methoden, die (direkt oder indirekt) warten, werden als **Generatorfunktionen**
übersetzt; Wartepunkte werden zu `yield`.

```mermaid
sequenceDiagram
  participant B as Browser (requestAnimationFrame)
  participant R as Runner / Simulation
  participant G as Generator (Benutzercode)
  B->>R: frame()
  R->>G: next(resumeVal)
  G-->>R: yield {sleep: 300}
  Note over R: nextTime = jetzt + 300 ms<br/>(fortlaufende Zeitbasis)
  B->>R: frame() (zu früh)
  R-->>B: nichts tun, neu zeichnen
  B->>R: frame() (Zeit erreicht)
  R->>G: next()
  G-->>R: yield {ask: "Name?"}
  R->>R: Eingabedialog (async)
  R->>G: next("Anna")
  G-->>R: done
  R-->>B: Ergebnis im Terminal / Inspektor
```

* Der Compiler ermittelt per Fixpunkt-Analyse, welche Methoden „async“ sind (sie rufen `delay/ask/sleep` oder andere async-Methoden auf)
  und erzeugt `*methode()` mit `yield*` an den Aufrufstellen.
* `Runner` (`core/js/java/runner.js`) treibt Generatoren pro Animationsframe an; `Simulation` (`greenfoot/js/greenfoot.js`) erweitert ihn
  um den Greenfoot-Takt (`act()`-Runden, Geschwindigkeit, Run/Pause/Act).
* **Endlosschleifen:** Schleifen enthalten einen billigen Zähler (`if (!(++$T.n & 0xFFFFF)) $T.check()`); `rt.$T.check` wirft nach einigen
  Sekunden ohne `yield` einen verständlichen Fehler, statt den Tab einzufrieren.

### 4.3a Eigene Threads (`threads.js`)

Java-Threads laufen **kooperativ** im einen JavaScript-Thread. Der Compiler schaltet den **Thread-Modus** nur ein, wenn ein Projekt
Threads startet (Unterklasse von `Thread` oder `new Thread(...)`); ohne Threads bleibt der erzeugte Code byte-genau wie zuvor.

```mermaid
flowchart LR
  subgraph Main["Thread „main“ (Runner / Simulation)"]
    M["Generator des Aufrufs<br/>(Objektmenü, main, act)"]
  end
  subgraph Sched["rt.$sched (threads.js)"]
    T1["Thread-0<br/>Generator von run()"]
    T2["Thread-1"]
  end
  M -- "rt.$PREEMPT (Zeitscheibe 4 ms)" --> P{{"pump()"}}
  P --> T1 & T2
  T1 -- "Block: join / wait / synchronized" --> W[("Warten bis test()")]
  T1 -- "{sleep}" --> S[("Wecker")]
```

* **Thread-Modus im Compiler:** Methoden mit Schleifen werden Generatoren; am Schleifenkopf steht
  `if (!($T.n & 0x3FF) && rt.$slice()) yield rt.$PREEMPT;` (Uhr nur alle 1024 Durchläufe gelesen, Kosten ca. +30 %).
  Ausgenommen sind Rückrufe, die Bibliothekscode synchron aufruft (`toString`, `compareTo`, `paint`, Listener …).
  Lambdas mit Ziel `Runnable` werden zu `function*`, `synchronized` (Block und Methode) wird zu `rt.$monEnter/$monExit` mit Warteschleife.
* **Wartende Bibliotheksaufrufe:** Methoden mit `blocking`-Markierung (`WG.types.markBlocking`, z. B. `Thread.join`, `Object.wait`) liefern
  ein `rt.Block` (`test()`, `get()`); im Generator wird es mit `yield* rt.$await(...)` abgewartet. Netzwerkklassen (`readLine`, `accept`)
  nutzen denselben Weg.
* **Scheduler** `rt.$sched`: Round-Robin über die gestarteten Threads, jeweils bis zum nächsten `yield`; eigener Takt über
  `MessageChannel`/`setTimeout`. Der Runner gibt bei jeder Unterbrechung des Hauptablaufs Rechenzeit ab (`pumpThreads`).
  Ausnahmen in Threads erscheinen als „… (in Thread „Thread-0“)“; „■ Beenden“, Neu übersetzen und „VM zurücksetzen“ beenden alle Threads.

### 4.3b Virtuelles Netz (`core/js/net`)

`net-types.js` beschreibt `java.net` (`Socket`, `ServerSocket`, `InetAddress`, Ausnahmen) und die Text-Ströme aus `java.io`
(`InputStreamReader`, `BufferedReader`, `PrintWriter`, `OutputStreamWriter`, `BufferedWriter`); `net.js` setzt sie um.
* **Rechner:** nur „dieser Rechner“ – `localhost`/`127.0.0.1` und `10.0.0.1`; andere Namen → `UnknownHostException`.
* **Verbindung:** `ServerSocket(port)` trägt sich in `WG.net.ports` ein; `new Socket(host, port)` legt sofort ein Socket-Paar
  mit je einer `Pipe` (zeilenweise Röhre) an und stellt die Serverseite in die Warteschlange von `accept()`.
* **Warten:** `accept()`, `readLine()` und `read()` liefern ein `rt.Block` (siehe 4.3a); `setSoTimeout` → `SocketTimeoutException`.
  `close()` weckt Wartende (`SocketException` bzw. `readLine() == null` beim Gegenüber).
* **Puffer:** `PrintWriter` hält Daten bis `flush()` (bzw. `println` mit autoFlush) – wie in Java.
* **Ereignisse:** `WG.net.onEvent` meldet `listen/connect/accept/data/close/…` (Grundlage für den Netzwerkmonitor).
* Wer Sockets oder `BufferedReader` erzeugt, bekommt automatisch den Thread-Modus (`WG.types.THREAD_TYPES`).

### 4.4 Laufzeit (`rt.js`)

`rt` stellt `java.lang`/`java.util` bereit: `JObject` (Basisklasse aller Java-Objekte, `equals/hashCode/toString`), Strings und
`StringBuilder`, `Math`, `Integer/Double/Character` (Boxing über `rt.Box`, Referenzvergleich `rt.$refEq`), `ArrayList` (auch für `LinkedList`/`Deque`),
`HashMap`, `HashSet`, `Iterator`, `Random`, `Scanner`, Ausnahmen mit Java-Namen, ganzzahlige Arithmetik
(`int`-Überlauf, Division) und die Terminalausgabe (`System.out`).

---

## 5. Gemeinsame IDE (`core/js/ide`)

### 5.1 Klassenstruktur der Oberflächen

```mermaid
classDiagram
  class BaseApp {
    +project : Project
    +editor : Editor
    +runner : Runner
    +plugins : Plugin[]
    +init()
    +loadProject(proj, silent, opts)
    +saveProject()
    +compile()
    +openEditor(file, line)
    +setLeftPanel(el, width)
    +updateWorksheetUi()
    #buildCenter()
    #extraTopMenus()
    #beforeCompile()
    #projectLoaded(proj)
    #emptyProject(name)
  }
  class App {
    Greenfoot
    Welt-Canvas, Klassenbaum
    Stempel, Bilder, Sounds
  }
  class BlueJApp {
    BlueJ
    ClassDiagram, ObjectBench
    Inspektor, Swing-Fenster
  }
  class Editor {
    CodeMirror 5 (Modus wg-java)
    Tabs, Fehlermarken
    autoIndent() Auto-Layout
    ScopeLayer, Tastenleiste
    Javadoc-Ansicht
  }
  class Project {
    files, images, sounds
    props, readme, texts
    assets, ext
    fromZip() / toZipBlob()
  }
  BaseApp <|-- App
  BaseApp <|-- BlueJApp
  BaseApp o-- Editor
  BaseApp o-- Project
```

`BaseApp` (≈700 Zeilen) enthält alles, was beide Oberflächen gleich machen; die Unterklassen überschreiben nur Hooks
(`buildCenter`, `extraTopMenus`, `beforeCompile`, `projectLoaded`, `emptyProject` …).

### 5.2 Projektmodell und Speicherung

```mermaid
flowchart LR
  ZIPIN["ZIP (BlueJ/Greenfoot)"] -- "Project.fromZip" --> P["Project<br/>files · images · sounds · props<br/>readme · texts · assets · ext"]
  P -- "toZipBlob" --> ZIPOUT["ZIP im Originalformat"]
  P <-- "WG.storage (IndexedDB)" --> DB[("webgreenfoot / projects")]
  P <-- "Plugin Gitea: serialize / loadFolder" --> REPO[("Gitea-Repo<br/>Projektordner")]
```

| Feld | Inhalt |
|---|---|
| `files` | Java-Quelltexte (`Name.java` → Text) |
| `props` | Inhalt von `package.bluej` bzw. `project.greenfoot` (Layout, Klassenbilder, Startwelt …) |
| `images`, `sounds` | Data-URLs (Greenfoot: `images/`, `sounds/`; BlueJ: Bilder im Projektordner) |
| `readme`, `readmeName` | Inhalt und Dateiname der README (`README.TXT` bevorzugt) |
| `texts` | weitere Textdateien (`.md`, `.org`, `.txt`, `.csv` …), im Editor bearbeitbar |
| `assets` | **alle übrigen Dateien byte-genau** (PDF, `doc/`, Unterpakete, `+libs/` …) – Garant für verlustfreien Import/Export |
| `ext` | Daten von Plugins (z. B. `ext.gitea`: Repo, Ordner, Basis-Commit, Schnappschuss) |

Gespeichert wird automatisch (entprellt) in IndexedDB; Plugins werden über `onProjectSaved` benachrichtigt.

### 5.3 Editor

```mermaid
flowchart TB
  CM["CodeMirror 5"] --> MODE["Modus wg-java<br/>(colors.js: Java-Modus + Rollen<br/>kw2, kwctl, kwop, self, cls, fn, const, javadoc)"]
  CM --> SL["ScopeLayer (scopes.js)<br/>farbige Blöcke hinter dem Text"]
  CM --> AL["Auto-Layout (autolayout.js)<br/>reine Funktion Zeilen → Zeilen"]
  CM --> KB["Code-Tastenleiste<br/>Tab, Klammern, Vorlagen"]
  CM --> ERR["Fehlermarken<br/>Zeilenhintergrund, Gutter, Unterstreichung"]
  CM --> DOC["Javadoc-Ansicht (javadoc.js)<br/>aus AST + /** */"]
  COL["Editor-Farbschemata (colors.js)<br/>CSS-Variablen --ed-*, --hl-*, --sc-*"] -.-> MODE & SL
```

* **Farbschemata** (`colors.js`): Schema = Vorlage (18 Vorlagen, hell und dunkel) + Blockfarben-Stärke + eigene Anpassungen;
  gespeichert je App-Darstellung in `localStorage` (`wg.editor.scheme.light|dark`), jede Vorlage in jeder Darstellung wählbar.
  - CSS-Variablen am `<html>`-Element: `--ed-*` (Hintergrund, Zeilennummern, aktuelle Zeile, Markierung, Cursor, Klammer-Treffer),
    `--hl-*` je Syntax-Rolle mit `--hlw-*`/`--hli-*` (fett/kursiv), `--sc-*` (Blöcke), `--ws-code-bg` (Code in Arbeitsblättern).
  - `core.css`/`dark.css` enthalten als Rückfallwerte die bisherigen Farben; für BlueJ (hell) bzw. „Dunkel (Standard)“ ohne Anpassungen
    setzt `colors.js` keine Inline-Variablen (pixelgleich zu vorher).
  - Die Regeln je Rolle erzeugt `colors.js` als `<style id="wg-hl-rules">` für Editor und Arbeitsblatt-Code; neue Rollen erben per
    `var(--hl-rolle, var(--hl-eltern))`. Blockfarben werden für neue Vorlagen aus Hintergrund und Farbton berechnet (kein `color-mix()`, ältere iPads).
  - Rollen erkennt der Modus `wg-java` heuristisch: Großbuchstabe am Anfang = Klassenname, nur Großbuchstaben = Konstante,
    folgt `(` = Methodenname (nach Typ = Deklaration).
* **Blöcke** (`scopes.js`): `computeScopes(lines)` bestimmt Klassen-/Methoden-/Schleifen-/Verzweigungsblöcke; `ScopeLayer` zeichnet
  absolut positionierte Flächen in Dokument-Koordinaten in die `lineSpace`-Ebene von CodeMirror. Weil CodeMirror bei langen Dateien
  nur einen Ausschnitt rendert und diese Ebene um `display.viewOffset` verschiebt, wird die Blockebene bei jedem Viewport-Wechsel
  sofort um denselben Betrag zurückgesetzt (`syncOffset`).
* **Auto-Layout** (`autolayout.js`): eigene Einrückungslogik im BlueJ-Stil (nicht CodeMirrors „smart indent“), testbar ohne Browser.
* **Klassenübersicht und Vervollständigung** (`apidoc.js`): `WG.apiDoc` ergänzt die Signaturen aus `WG.types.LIB` um Parameternamen und
  Kurztexte (`register`), liefert Beschreibungen für `BaseApp.showApiDoc` (`describe`, auf Wunsch mit geerbten Methoden) und Vorschläge für
  den Editor (`completions`, `returnType`). Gelesen wird erst bei Bedarf – Klassen später angemeldeter Erweiterungen sind dabei.
  Klassen mit fester Vorschlagsliste (`WG.COMPLETIONS`) behalten diese.

### 5.4 Arbeitsblätter und Projektdateien (`worksheet.js`)

* Verknüpfung über Zeilen `ARBEITSBLATT: <pfad|https-link>` in `README.TXT` (bleibt in Java-BlueJ erhalten); sonst automatische Erkennung von `Arbeitsblatt*.pdf/md/org`.
* Betrachterfenster: PDF über **PDF.js** (lazy geladen aus `core/vendor/pdfjs`, Worker lokal), Markdown/Org über eigene Renderer,
  die nur bereinigtes HTML erzeugen.
* **HTML im Projekt** (interaktive Arbeitsblätter): `iframe` mit `sandbox="allow-scripts allow-forms allow-modals allow-popups
  allow-popups-to-escape-sandbox allow-downloads"` **ohne** `allow-same-origin` → eigene, leere Herkunft: Skripte und WebCrypto laufen,
  echtes `localStorage` und der Zugriff auf die IDE sind gesperrt. „↗ In neuem Tab“ öffnet HTML/SVG nie als nackte `blob:`-Adresse (die hätte
  die Herkunft der IDE), sondern über eine Hülle mit demselben abgeschotteten Rahmen (`openIsolatedTab`).
  Vor dem Laden setzt `withHelper` ein kleines Hilfsskript direkt nach `<head>` (blob mit `charset=utf-8`): Es führt Sprungmarken
  (`href="#id"`) selbst aus (Chrome blockiert sie im abgeschotteten `blob:`-Rahmen als „Not allowed to load local resource“), meldet die
  Leseposition per `postMessage` (`{wgWorksheet:'scroll', y}`) und ersetzt – nur wenn echtes `localStorage` wirft – `window.localStorage`
  durch eine **Speicher-Brücke**: Speicher im Arbeitsspeicher, vorbelegt mit den Daten dieses Blatts, jede Änderung als Ganzes per
  `postMessage` (`{wgWorksheet:'store', data}`) an die IDE. Die IDE prüft den Absender (`e.source` = Rahmen des offenen Blatts) und
  die Daten (nur Zeichenketten, ≤ 1 MB) und schreibt sie als **`<Blatt>.eingaben.json`** neben das Blatt in `project.texts`
  (leerer Speicher → Datei entfällt), dann `scheduleSave` → `onProjectSaved` → das Gitea-Plugin zählt die Datei als Änderung. So geht
  der Bearbeitungsstand mit ZIP-Export und Commit + Push mit und kommt beim Klonen auf einem anderen Gerät zurück. Ein Blatt sieht nur
  seine eigene Datei.
* **Blatt in neuem Tab (↗):** Hülle mit gleicher Herkunft (blob: der IDE), darin derselbe abgeschottete Rahmen samt Brücke, vorbelegt
  mit dem Stand beim Klick (`openSheetTab`). Die Hülle hat ein eigenes Skript (`tabScript`): Sie reicht `{wgWorksheet:'store'}` aus
  ihrem Rahmen als `{wgWorksheetTab:'store', token, data}` an `window.opener` weiter (Ziel-Herkunft = eigene Herkunft). Der Schlüssel
  (16 Zufallsbytes) steht nur in der Hülle – das Blatt hat eine leere Herkunft, kann ihn nicht lesen, und Nachrichten mit Herkunft
  `null` nimmt die IDE nicht an. Die IDE prüft Herkunft, Schlüssel (`sessionStorage` `wg.ws.tabs`, übersteht ein Neuladen der IDE),
  offenes Projekt und Blatt, speichert mit `saveStore` und bestätigt (`ack`, mit Grund bei Fehler). Je Blatt ist nur **ein** Ort
  verbunden: ↗ schließt das Fenster in der IDE, ein weiterer Tab oder erneutes Öffnen in der IDE trennt den alten Tab
  (`disconnect`). Die Hülle zeigt den Stand in einer Leiste („💾 … gespeichert · zuletzt um …“ / „⚠ Nicht mehr verbunden: Grund“):
  IDE geschlossen (`opener.closed`), anderes Projekt, keine Bestätigung binnen 8 s (einmal neu gesendet), Tab neu geladen
  (Navigationstyp ≠ navigate – der Rahmen hätte sonst einen veralteten Stand). Blob-Adressen gehören der IDE-Seite: Nach einem
  Neuladen der IDE läuft der offene Tab weiter, lässt sich selbst aber nicht mehr neu laden.
* **Format der Eingaben-Datei** (ab 10/2026) = Format der Blätter selbst (Skill E8, „⬇ JSON sichern“):
  `{format:"arbeitsblatt-eingaben", version:1, blatt, titel, name, exportiert, felder, checkliste, quelle, arbeitsblatt, hinweis, speicher?}`.
  `blatt`/`titel` liest `storeFile` aus `<body data-blatt data-titel>` (sonst die einzige Kennung `<x>-eingaben` im Speicher),
  `felder`/`checkliste` sind die Speicherschlüssel `<blatt>-eingaben`/`<blatt>-checkliste`, alle übrigen Schlüssel stehen unter
  `speicher`. Damit lädt „⬆ JSON laden“ jedes Blatts die Projektdatei direkt – auch ältere Blätter ohne Neubau. Ohne Kennung (fremdes
  HTML) bleibt das ältere Rohformat `{format:"webbluej-arbeitsblatt-eingaben", speicher}`; `readStoreFile` liest beide, beim nächsten
  Speichern wird umgestellt. Unveränderte Stände (ohne Zeitstempel verglichen) fassen die Datei nicht an. Liegt das Blatt in einem
  Unterordner, kommt die Datei nach ZIP-Import/Klonen als Asset zurück – `projectText` liest Texte und Assets.
* **ZIP-Download mit Eingaben:** `exportZip` ruft `project.toZipBlob({transformText})` mit `WG.worksheet.zipText`: In die **Kopie**
  jeder HTML-Datei mit Eingaben-Datei kommt direkt nach `<head>` ein markierter Block (`<!--WG-EINGABEN-->…<!--/WG-EINGABEN-->`), der
  die Werte beim lokalen Öffnen (file:// darf die Nachbardatei nicht lesen) in `localStorage` legt – nur, wenn der Browser für keinen
  der Schlüssel schon etwas hat (eigene Eingaben gewinnen). Funktioniert mit jedem Blatt, das `localStorage` nutzt. `Project.fromZip`
  und „Datei hochladen“ entfernen den Block wieder (`Project.stripInputs`) → nach dem Re-Import ist das Blatt byte-gleich, Git sieht
  keine Änderung. Gitea (Commit + Push) serialisiert ohne Block.
* **Leseposition:** je Projekt-ID und Datei in `localStorage` `wg.ws.scroll` (höchstens 200 Einträge, älteste fliegen raus) – für
  HTML (über das Hilfsskript), PDF, Markdown/Org/Text und Bilder (Scrollposition des Fensterinhalts). Externe Links nicht: In fremde
  Seiten kann die IDE nicht hineinsehen.
* **Externe Links** (`https://…`): `iframe` mit Skripten; gleiche Herkunft wie die IDE → ohne `allow-same-origin`.
* **Vorlage per Link** (`BaseApp.openLinkedTemplate`): `#zip=<base64url>` beim Start und bei `hashchange` lesen → `Project.fromZip` →
  Rückfrage → `loadProject` als neues Projekt (Name belegt → „X (2)“; `beforeProjectSwitch` der Erweiterungen greift) →
  `history.replaceState` entfernt den Hash. Falscher Projekttyp (Greenfoot-ZIP in W9K Classes) → Hinweis.
* Dialog „Dateien des Projekts“ für Assets (öffnen, hochladen, herunterladen, entfernen).

### 5.5 Swing/AWT-Teilmenge (`core/js/awt`)

Komponenten (`JFrame`, `JPanel`, `JButton`, `JTextField` …) sind JS-Klassen, die HTML-Elemente erzeugen; `Graphics/Graphics2D`
zeichnen auf Canvas. Ein Fenstermanager (`awt.wm`) stellt Frames als verschiebbare Fenster dar. Listener laufen über den Runner
(`awt.host.dispatch`), damit Fehler und Wartepunkte wie im übrigen Benutzercode behandelt werden.

---

## 6. Erweiterungen (Plugins)

Es gibt **ein** Erweiterungssystem für beide Apps: `core/js/ide/plugins.js` (`WG.plugins`). Dieselbe Erweiterung läuft in
W9K Worlds und W9K Classes; was sich unterscheidet, fragt sie über `app.appKind` (`'greenfoot'`/`'bluej'`) ab.
Ein-/Ausschalten für beide Apps gemeinsam unter *Bearbeiten → Erweiterungen…* (Zustand in `localStorage` `wg.plugins.disabled`).

Davon zu unterscheiden sind **Java-Bibliotheken** (Swing/AWT, Netz): Sie erweitern, was der Compiler kennt, sind heute aber fest
im Kern eingebaut und keine Plugins (6.2). Geplant ist, auch Bibliotheken über dasselbe Erweiterungssystem nachzuladen (6.3) –
nicht über ein zweites.

| | IDE-Erweiterung (6.1) | Java-Bibliothek, heute (6.2) | Bibliotheksmodul, geplant (6.3) |
|---|---|---|---|
| Beispiel | Gitea | Swing/AWT, virtuelles Netz | GLOOP, JUnit |
| Ort | `plugins/<id>/` | `core/js/awt`, `core/js/net` | `plugins/<id>/` |
| Erweitert | Oberfläche, Projekt-Lebenszyklus | Typ-Register `WG.types` + Laufzeit | beides möglich |
| Geladen | immer (per `<script>`) | immer (per `<script>`) | bei Bedarf |
| Abschaltbar | ja | nein | ja |

### 6.1 IDE-Hooks (umgesetzt)

Plugins registrieren sich mit `WG.plugins.register({ id, name, version, description, defaultEnabled?, …Hooks })` und werden über
Hooks aufgerufen. Der Kern kennt kein konkretes Plugin; Fehler eines Plugins werden abgefangen und stören den Kern nicht.

| Hook | Zeitpunkt / Zweck |
|---|---|
| `init(app)` | nach Aufbau der Oberfläche (async) |
| `startupProject(app, proj)` | darf das Startprojekt ersetzen |
| `topMenuItems(app)` | Knöpfe in der Menüleiste |
| `projectMenuItems` / `editMenuItems` | Menüeinträge |
| `helpMenuItems(app)` | Einträge für *Hilfe ▾*, z. B. die Klassenübersicht einer Erweiterung (`showApiDoc`) |
| `beforeProjectSwitch(app, next)` | async, `false` bricht den Wechsel ab (z. B. ungesicherte Änderungen) |
| `afterProjectLoad(app, proj)` | nach Laden und Kompilieren |
| `onProjectSaved(app, proj)` | nach jedem Speichern |
| `beforeUnloadWarning(app)` | Text → Browser-Warnung beim Schließen des Tabs |
| `projectFilter(entry)` | Projekte aus „Gespeicherte Projekte“ ausblenden |
| `beforeNewProject(app)` | async, `true` = „Neues Projekt“ übernommen |

```mermaid
sequenceDiagram
  participant U as Benutzer
  participant A as BaseApp
  participant P as WG.plugins
  participant G as Plugin (z. B. Gitea)
  U->>A: anderes Projekt öffnen
  A->>P: callAsync("beforeProjectSwitch", next)
  P->>G: beforeProjectSwitch(app, next)
  G-->>U: Dialog "Commit + Push / Verwerfen / Abbrechen"
  G-->>P: true / false
  P-->>A: Ergebnisse
  A->>A: loadProject() falls kein false
  A->>P: call("afterProjectLoad", proj)
```

### 6.2 Java-Bibliotheken im Kern (umgesetzt)

Eine Bibliothek besteht aus **Signaturen** für den Compiler (`cls(...)` in `types.js`-Form, siehe 4.2) und einer **Laufzeit**:

| Bibliothek | Signaturen | Laufzeit |
|---|---|---|
| `java.lang`, `java.util` | `core/js/java/types.js` | `core/js/java/rt.js`, Threads in `threads.js` |
| Swing/AWT | `core/js/awt/awt-types.js` | `core/js/awt/awt.js`, `swing.js` |
| Netz (`java.net`, Text-Ströme aus `java.io`) | `core/js/net/net-types.js` | `core/js/net/net.js` |
| Greenfoot-API | `greenfoot/js/*` (nur W9K Worlds) | `greenfoot/js/*` |

* Alle werden beim Start per `<script>` geladen und tragen sich in das Register `WG.types` ein.
* Nicht umgesetzte Klassen stehen in `WG.UNSUPPORTED_LIB_TYPES` (Paketname als Hinweis); eine Bibliothek, die Klassen nachrüstet,
  entfernt sie dort wieder (so macht es `net-types.js`).
* Braucht eine Bibliothek Wartepunkte oder Threads, nutzt sie die Kern-Mechanismen aus 4.3a: Methoden mit `blocking`-Markierung
  liefern ein `rt.Block`; Typen in `WG.types.THREAD_TYPES` schalten den Thread-Modus ein.

### 6.3 Bibliotheksmodule als Erweiterung (geplant)

Für große oder fachspezifische Bibliotheken (GLOOP mit three.js ≈ 700 KB, JUnit) soll eine Erweiterung zusätzlich eine Bibliothek
liefern können. Dafür wird `WG.plugins` um ein optionales Feld erweitert – **kein zweites Register**:

```js
WG.plugins.register({
  id: 'gloop', name: 'GLOOP (3D)', description: '…', defaultEnabled: true,
  library: {
    provides: ['GLKamera', 'GLLicht', 'GLKugel', …],   // Klassen, die diese Bibliothek bereitstellt
    needsThreads: false,
    load: () => WG.loadScripts(['plugins/gloop/gloop-types.js', 'plugins/gloop/gloop.js']),  // Lade-Helfer: noch zu bauen
  },
  // optional zusätzlich IDE-Hooks (z. B. Fenster für die 3D-Ansicht)
});
```

```mermaid
flowchart TB
  subgraph Kern["Kern – immer geladen"]
    C[Compiler] -. "unbekannter Typ?" .-> REG[(WG.types<br/>Register)]
    C --> R[Runner + Scheduler<br/>Wartepunkte, Threads]
  end
  subgraph Ext["WG.plugins – ein Erweiterungssystem"]
    G[Gitea<br/>nur Hooks]
    GL[GLOOP<br/>library + Hooks]
    JU[JUnit<br/>library + Hooks]
  end
  REG -. "Anbieter suchen,<br/>load(), neu übersetzen" .-> GL & JU
  GL -. nutzt .-> R
```

* **Nachladen:** Trifft der Compiler auf einen unbekannten Typ, fragt er die aktiven Erweiterungen nach einem Anbieter (`provides`),
  lädt dessen Bibliothek und übersetzt erneut.
* **Abgeschaltet:** klare Meldung „‚GLKugel‘ gehört zur Erweiterung ‚GLOOP‘ – sie ist ausgeschaltet (Bearbeiten → Erweiterungen…)“.
* **Laufzeitdienste** für Module: Fenster (wie Swing-Fenster), Tastatur/Maus, Projektdateien (Texturen), Wartepunkte des Runners.
* **Grenze:** Sprachmerkmale (Threads, Wartepunkte, `synchronized`, Records …) bleiben im Kern. Eine Erweiterung, die die
  Codeerzeugung umbaut, wäre schwer zu testen und würde andere Module beeinflussen.
* Swing/AWT und Netz können später auf denselben Weg umziehen; nötig ist das nicht, solange sie klein sind und immer gebraucht werden.

Zuordnung zu den Plänen: GLOOP und JUnit in `docs/netzwerk-gloop-plan.md`, „Assisted Coding“ (reine IDE-Erweiterung) in
`docs/assisted-coding-plan.md`.

---

### 6.4 KI-Werkstatt (`plugins/ki-werkstatt`, nur W9K Classes) – BETA

Orange-ähnliche Pipeline des maschinellen Lernens aus Bausteinen (Daten/Annotieren → Aufteilen → Tokenisieren → Stoppwörter/
Stemming/Bigramme → Bag of Words → Netz/Baum/k-NN → Trainieren → Testen → Bewerten). Standard **aus**; einschalten unter
*Bearbeiten → Erweiterungen…*, für eine Sitzung mit `bluej.html?plugin=ki-werkstatt` (Getter `defaultEnabled`) oder über das
Angebot beim Laden eines Projekts mit `ki-werkstatt.json` (Hook `offerWhenInactive`, siehe unten). `bluej.html` lädt nur die
Anmeldung `ki-werkstatt.js`; `kern.js`, `bausteine.js`, `orange.js`, `oberflaeche.js` und CSS werden beim ersten Öffnen nachgeladen
(mit dem `?v=` der Anmeldung), `worker.js` beim Training. Die Oberfläche liegt als Ebene über `.bj-main`.
Die Pipeline steht als `ki-werkstatt.json` in `project.texts`. Bausteine können mit „eigener Methode“ Projektklassen aufrufen
(statische Methoden über `meta.methods[].jsName`, Objekte über `new C(ctor.index, …)`, Generatoren werden synchron abgearbeitet);
vorher läuft `Selbsttest.main` mit umgeleitetem `rt.$out`. `⤓ Als Java` schreibt `Pipeline.java` (mit eingebetteter Pipeline und
Prüfsumme für den Rückweg), „Modell einfrieren“ `TrainiertesModell.java`, jeweils über `addClassFile`. Der Kern rechnet bitgleich mit
Java + `StrictMath.exp` (eigener fdlibm-Nachbau). Orange-Austausch über `.ows` (Python-Literale) und `orange/mensabot_orange.py`.
Tests: `tools/ki-werkstatt/` (Node, javac, Playwright, echtes Orange). Einzelheiten: `plugins/ki-werkstatt/README.md`.

**Neuer Hook `offerWhenInactive(app, project)`** (in `plugins.js`, aufgerufen über `WG.plugins.offers` am Ende von `loadProject`):
wird nur für *ausgeschaltete* Erweiterungen aufgerufen und darf anbieten, sich einzuschalten. Gilt für beide Apps; Fehler stören den Kern nicht.

### 6.5 GLOOP (3D) (`plugins/gloop`, nur W9K Classes) – BETA

Erstes Bibliotheksmodul als Erweiterung, in einer schlanken Form von 6.3 (ohne Feld `library`, ohne Nachladen beim Übersetzen):
* **Schnittstelle als Daten:** `gloop-referenz.js` enthält alle Signaturen mit Parameternamen – Block `klassen` nach der Klassen- und
  Methodenübersicht zu GLOOP 3.7 (22 Klassen, 216 Signaturen), Block `zusatz` für eigene Zusätze; keine Beschreibungstexte. `gloop.js`
  meldet daraus die Typen an, `gloop-doku.js` nimmt die Parameternamen und kennzeichnet Zusätze. `tools/gloop/abgleich.py` prüft Referenz,
  Laufzeit und Texte gegeneinander (auch in `deploy.sh --release`), `WG.gloop.pruefe()` zur Laufzeit.
* **Typen:** `gloop.js` registriert die Signaturen erst in `init(app)`, also nur bei eingeschalteter Erweiterung. Paket `GLOOP` in
  `WG.compilerCore.LIB_PACKAGES` (für „Imports wie in Java prüfen“: `import GLOOP.*;`). Ausgeschaltet stehen die Klassen in
  `WG.UNSUPPORTED_LIB_TYPES` mit dem Hinweis auf *Bearbeiten → Erweiterungen…*; `offerWhenInactive` bietet das Einschalten an
  („Für diese Sitzung“ registriert die Typen und übersetzt neu, ohne Neuladen).
* **Vererbbar:** Bibliotheksklassen mit `subclassable = true` dürfen Oberklasse von Schülerklassen sein (`class Ufo extends GLKugel`).
* **Wartepunkt:** neu im Kern ist `WG.types.SLEEP_CALLS` („Klasse.methode“). `analyzeAsync` behandelt solche Aufrufe wie `Thread.sleep`,
  sodass `Sys.warte()` den Aufrufer zum Generator macht. `$ASYNC_SLEEP` ohne Argument wartet 16 ms (ein Bild).
* **Laufzeit/Darstellung getrennt:** `gloop-rt.js` (immer geladen, ≈ 35 KB) hält nur Zustand (Position, Quaternion, Skalierung, Material).
  `gloop-render.js` (ES-Modul) und `vendor/three.module.min.js` (three.js r170, MIT, ≈ 690 KB) kommen per `import()` mit der ersten Kamera.
  Sie gleichen in jedem `requestAnimationFrame` den Zustand mit der three.js-Szene ab (Versionszähler je Objekt).
* **Renderer:** `WebGLRenderer` (WebGL 2), nicht der in E5 geplante `WebGPURenderer`: kleiner, auf allen Schul-iPads gleich und ohne Abgleich
  zweier Pfade. Ein WebGPU-Pfad bleibt als spätere Option.
* **Fenster:** jede Kamera ist ein `WG.awt.Frame` (Fenstermanager wie Swing, `$closeOp = 3`); `WG.awt.wm.closeAll` (VM zurücksetzen,
  Projekt laden) leert auch die 3D-Szene. Eingabe über globale Tastenzustände (nicht in Editor/Dialogen), Zeiger auf dem Canvas,
  Bildschirm-Steuerkreuz für das iPad.
* Beispielprojekt „GLOOP: Ufo und Kristalle (3D, BETA)“ hängt sich in `WG.BLUEJ_EXAMPLES` ein; Texturen werden beim Öffnen gezeichnet.
Einzelheiten und noch abzugleichende Standardwerte: `plugins/gloop/README.md`.

## 7. Gitea-Plugin (`plugins/gitea`)

### 7.1 Konzept

* **Nur REST-API**, kein Git-Protokoll im Browser: Baum lesen (`/git/trees?recursive`), Dateien lesen (`/git/blobs`),
  Commit mit mehreren Dateien (`POST /repos/{o}/{r}/contents` mit `create/update/delete`, Umbenennen per `from_path`).
* **Temporäre Arbeitskopie:** Ein Projektordner wird in ein `Project` geladen („klonen“); Änderungen werden durch Vergleich mit einem
  Schnappschuss (Fingerabdrücke je Datei) erkannt. Gesichert ist nur, was per **Commit + Push** übertragen wurde.
* **Anmeldung:** OAuth2 Authorization Code mit **PKCE** (öffentlicher Client, kein Secret), Rücksprung über `callback.html`
  (Popup oder gleicher Tab), Token-Refresh; alternativ persönliches Zugriffstoken. Token nur in `localStorage`.
* **Mehrere Projekte pro Repo:** Ordner mit `package.bluej`/`project.greenfoot` sind Projekte; Unterordner gleichen Typs sind Unterpakete.

### 7.2 Repo öffnen

```mermaid
sequenceDiagram
  participant S as Schüler
  participant P as Gitea-Plugin
  participant API as Gitea-API
  participant A as BaseApp
  S->>P: Git → Repo öffnen / Lehrervorlage forken
  P->>API: /user/repos bzw. /repos/search (+ POST /forks)
  P->>API: /branches/{b} → Commit-SHA
  P->>API: /git/trees/{sha}?recursive
  P->>P: detectProjects(tree) → Projektauswahl
  loop jede Datei des Projektordners (4 parallel)
    P->>API: /git/blobs/{sha}
  end
  P->>P: Dateien → ZIP im Speicher → Project.fromZip
  P->>A: loadProject(p) mit ext.gitea {baseCommit, blobs, snap, crlf, charset}
  A-->>S: Projekt geöffnet, Repo-Browser links
```

### 7.3 Commit + Push

```mermaid
flowchart TB
  A["Commit + Push"] --> B["serialize(project)<br/>Repo-Form: Zeichensatz, CRLF,<br/>Pfade wie im Repo"]
  B --> C["computeChanges<br/>vs. Schnappschuss<br/>(Layout-Änderungen = minor)"]
  C --> D["Branch-Kopf + Server-Baum lesen"]
  D --> E{"Server seit dem Laden<br/>verändert (Projektdateien)?"}
  E -- nein --> F["Operationen nach<br/>tatsächlichen Server-SHAs:<br/>create / update / delete"]
  E -- ja --> K["Konfliktdialog:<br/>Überschreiben oder<br/>eigene Änderungen verwerfen"]
  K -- Überschreiben --> F
  K -- Verwerfen --> L["Stand vom Server laden"]
  F --> G["POST /contents<br/>(ein Commit)"]
  G --> H["neuen Baum lesen,<br/>Basis + Schnappschuss erneuern"]
```

* **Layout-Änderungen** (`package.bluej`, Fenster/Geschwindigkeit in `project.greenfoot`) gelten als „minor“: kein Warnhinweis,
  werden aber beim nächsten Commit mitgesendet.
* **Sitzungen:** `sessionStorage` erkennt eine neue Browser-Sitzung → Projekt frisch vom Server laden (bzw. nachfragen, falls ungesicherte Änderungen).
* **Updates der Lehrervorlage (Fork synchronisieren):** nach dem Laden eines Forks prüft `checkUpstream()` still, welche Commits der Vorlage im Fork fehlen (Commit-Liste der Vorlage, je Commit `GET git/commits/{sha}` im Fork bis zum ersten vorhandenen = gemeinsamer Stand); nur dann erscheint der Menüeintrag. `syncUpstream()` vergleicht die Bäume Vorlage/Fork/gemeinsamer Stand: Dateien, die beide geändert haben, werden vor `POST /merge-upstream` auf die Fassung der Lehrkraft gesetzt (damit Gitea konfliktfrei zusammenführt) und danach – je nach Wahl – auf die eigene Fassung bzw. die schlüsselweise zusammengeführte Projektdatei zurückgesetzt; scheitert das Zusammenführen, wird die Vorbereitung zurückgenommen.
* **Weitere Funktionen:** Lehrervorlage forken (privat, wenn die Vorlage in einer nicht-öffentlichen Organisation liegt), neue Projekte
  als Ordner anlegen (auch in Unterordnern bis 4 Ebenen), Ordner umbenennen/verschieben/löschen, Verlauf anzeigen,
  **neues privates Repo** (eigenes Konto oder Organisation mit `can_create_repository`, optional Lehrkraft als Mitarbeiter per `PUT /collaborators`).
* **Berechtigungen:** OAuth-Umfang `write:repository write:user write:organization` (`config.js`); fehlt ein Recht, bietet das Plugin
  die Neuanmeldung an. Meldet Gitea „a grant exists with different scope“, erklärt ein Dialog den Ausweg und erlaubt die Anmeldung mit
  dem bisherigen Umfang (`legacyScope`).

---

## 8. Greenfoot- und BlueJ-Oberfläche im Detail

| Bereich | Greenfoot (`greenfoot/js`) | BlueJ (`bluej/js`) |
|---|---|---|
| Hauptfläche | Welt-Canvas, Steuerleiste (Act/Run/Reset, Geschwindigkeit), Klassenbaum | Klassendiagramm (SVG, Drag & Drop, Pfeile „erbt/implementiert/benutzt“), Objektleiste |
| Laufzeit-API | `World`, `Actor`, `GreenfootImage`, `Greenfoot`, `MouseInfo`, `GreenfootSound`, `UserInfo` | Objekte erzeugen und Methoden aufrufen über Kontextmenüs; Inspektor; Swing-Fenster |
| Ausführung | `Simulation extends Runner` (Takt, `act()`-Reihenfolge, Hintergrund/Paint-Order) | `Runner.invoke` für interaktive Aufrufe und `main` |
| Besonderheiten | Stempel-Modus (Shift), Touch (Long-Press-Menüs), Bildbibliothek, Koordinaten-Overlay (`drawCoords` auf der Overlay-Ebene, Voreinstellung `webgreenfoot.coordinates` in `project.greenfoot`, Wahl je Projekt in `localStorage` `wg.gf.coords`) | README-Symbol mit Arbeitsblatt, Klassenvorlagen, Javadoc |

---

## 9. Konventionen für Beiträge

* **Sprache:** Oberfläche, Fehlermeldungen und Kommentare auf Deutsch.
* **Keine externen Abhängigkeiten zur Laufzeit.** Neue Bibliotheken nur lokal unter `core/vendor/` mit Lizenzdatei.
* **Neue Datei** = IIFE mit `'use strict'`, hängt ihre öffentlichen Teile an `WG`; in **beiden** HTML-Dateien in der richtigen Reihenfolge eintragen.
* **Gemeinsames gehört nach `core/`**, Greenfoot-/BlueJ-Spezifisches in die jeweilige App; Optionales als Plugin.
* **Formatkompatibilität:** Alles, was in BlueJ/Greenfoot-Projekten steht, muss beim Import/Export erhalten bleiben (`assets`).
* **Touch first:** Pointer Events statt Maus-Events, Long-Press statt Rechtsklick, keine Hover-only-Funktionen.
* **Dunkles Design:** Farben über CSS-Variablen bzw. `html.dark`-Regeln in `core/css/dark.css`.

### Tests

Entwickelt wurde mit automatisierten Browser-Tests (Playwright/Chromium, u. a. iPad-Emulation) und einer lokalen Gitea-Instanz für
die Git-Abläufe. Diese Testskripte gehören nicht zum ausgelieferten Code. Für eigene Änderungen empfiehlt sich mindestens:

1. Beispielprojekte beider Apps öffnen, kompilieren, ausführen (Konto, Lager; Wombats, Ameisen, Lunar Lander, Autos, Krater-Rover)
   sowie die Projekte unter `demos/` (z. B. ChatCatz: `Konsolentest.main` für Threads und Netz, siehe `demos/README.md`).
2. Bei Änderungen am Compiler: erzeugten JavaScript-Code der Beispiele vorher/nachher vergleichen (Projekte ohne Threads müssen byte-gleich bleiben).
3. Bei Änderungen an Editor-CSS oder Farben: Bildschirmfotos des Editors (BlueJ hell, Dunkel) vorher/nachher vergleichen.
4. Ein echtes BlueJ-/Greenfoot-ZIP importieren und wieder exportieren → in Java-BlueJ/Greenfoot öffnen.
5. Auf einem iPad (Touch) Kontextmenüs, Editor-Tastenleiste und Arbeitsblatt-Anzeige prüfen.
6. Mit Gitea: Repo öffnen, ändern, Commit + Push, neu laden; Konfliktfall von zwei Geräten.

### Lokal starten

```bash
python3 -m http.server 8080      # im Projektordner
# http://localhost:8080/index.html  (W9K Worlds)
# http://localhost:8080/bluej.html  (W9K Classes)
```

Ein lokaler Webserver ist für die Entwicklung empfohlen. Unter `file://` laufen Editor, Compiler, IndexedDB und PDF.js in Chromium
zwar ebenfalls, die Gitea-Anmeldung (OAuth-Rücksprung auf eine registrierte `http(s)`-Adresse) aber nicht.
