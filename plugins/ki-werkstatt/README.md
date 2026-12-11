# KI-Werkstatt (Erweiterung für W9K Classes) – BETA

> **BETA:** Die KI-Werkstatt ist noch in Erprobung. Sie ist standardmäßig aus und in der Oberfläche als „BETA“ gekennzeichnet.

Pipeline des maschinellen Lernens aus Bausteinen – wie in Orange, aber im Browser und auf dem iPad – für **Texte und Bilder**.
Sie rechnet wie das Java-Projekt **MensaBot** (Q2, Informatik LK). Auf Wunsch rechnet sie mit den **eigenen Methoden** der
Schülerinnen und Schüler und schreibt die Pipeline als `Pipeline.java` oder ein trainiertes Netz als `TrainiertesModell.java` ins Projekt.
Mit Orange tauscht sie Workflows aus (`.ows`).

Spezifikation und Kompatibilitätsanalyse: `Informatik/Q2/KI-MensaBot/Spezifikation-KI-Werkstatt-WebBlueJ.md`,
`Kompatibilitaet-Orange-KI-Werkstatt.md`. Umgesetzt sind **alle Phasen (0–4)**.

## Einschalten

* *Bearbeiten → Erweiterungen…* → „KI-Werkstatt“ (Standard: aus), danach neu laden – oder
* nur für eine Sitzung per URL: `bluej.html?plugin=ki-werkstatt` (auch mit `#zip=…`-Direktlink kombinierbar); mit `&kiw=auf` öffnet sich die Werkstatt
  beim ersten Projekt mit `ki-werkstatt.json` sofort (Direktlinks aus Arbeitsblättern) – oder
* über das **Angebot** beim Laden eines Projekts mit `ki-werkstatt.json`: „Für diese Sitzung einschalten“ / „Immer einschalten“ / „Nein danke“.

Ohne Aktivierung lädt W9K Classes nur die Anmeldung `ki-werkstatt.js` (≈ 7 KB). Rechenkern, Orange-Austausch, Oberfläche und CSS
werden erst beim Öffnen nachgeladen; `deploy.sh` versieht auch sie über den `?v=`-Parameter der Anmeldung mit der Version (Cache).

## Dateien

| Datei | Inhalt |
|---|---|
| `ki-werkstatt.js` | Anmeldung bei `WG.plugins`, Knopf „🧠 KI-Werkstatt“, Nachladen, Öffnen/Schließen, Angebot (`offerWhenInactive`) |
| `kern.js` | Rechenkern ohne DOM (auch in Node und im Worker): `java.util.Random`, `exp` nach fdlibm (= `StrictMath.exp`), Tokenisieren (R1), Wörterbuch (R2/R3), Netz, Stoppwörter, Stemming, Bigramme, Entscheidungsbaum (auch mit Schwellen), k-NN, Bewertung, Aufteilen, CSV, Python-Literale, Base64, Prüfsumme; Bilder: Weiß-Hintergrund, Quadrat, Kastenfilter, Veränderungen, Pixel-Vektor |
| `verknuepfung.js` | Verknüpfung mit Java: Pipeline ⇄ Zeilen `p.baustein(…);` in `Pipeline.java` (Erzeugen, Zurücklesen, Prüfen) |
| `java/KIPipeline.java` | die Bausteine als Java-Klasse (bitgleich mit der Werkstatt), wird beim Verknüpfen ins Projekt kopiert |
| `bausteine.js` | Bausteine und Datentypen, Typprüfung, Ausführung, eigene Methoden (`PROJEKT`), Java-Export (`Pipeline.java`, `TrainiertesModell.java`), Rückweg |
| `orange.js` | `.ows`-Export und -Import (Orange 3.41 / Orange3-Text 1.17 geprüft) |
| `orange/mensabot_orange.py` | Lerner für Orange (Python Script): rechnet bitgleich wie Java/Werkstatt |
| `worker.js` | Training im Web Worker (Oberfläche bleibt bedienbar, „■ Abbrechen“) |
| `oberflaeche.js` | Arbeitsfläche, Palette, Eigenschaften, Annotations-Editor, Ergebnisse (Tabellen, Fehlerkurve, Baum, Nachbarn, Konfusionsmatrix), Menüs |
| `ki-werkstatt.css` | Darstellung (hell/dunkel, Touch-Ziele ≥ 28 px) |
| `../../tools/ki-werkstatt/` | Tests (werden von `deploy.sh` nicht hochgeladen) |

## Beispiele

Ist die Werkstatt aktiv, stehen unter **Projekt ▾ → Beispiele → KI-Werkstatt** drei Projekte (Daten in `beispiele/*.json`, erst beim Öffnen geladen):
„Mensa-Rückmeldungen: Pipeline“ (120 Sätze, vollständige Pipeline, Werkstatt geht gleich auf) und „Pipeline und Java verknüpft“
(`Pipeline.java` ⇄ Werkstatt, mit `KIPipeline.java` und `Datensatz.java`) sowie „Ziffern: Handschrift erkennen“
(600 selbst gezeichnete Ziffern 0–9, 32 × 32 PNG; Netz 16 × 16 grau, „dunkel = 1“, 24 Neuronen → 94 % Test; erzeugt mit
`node tools/ki-werkstatt/ziffern_beispiel_erzeugen.js`, Browsertest `ziffern_e2e_test.py`). Neu erzeugen:
`node tools/ki-werkstatt/beispiele_erzeugen.js id=Projektordner:Name …` (Projektordner z. B. aus dem Build von `Q2/KI-MensaBot-Werkstatt`).
Ein Projekt ohne `ki-werkstatt.json` startet mit einer **leeren** Pipeline (im MensaBot-Java-Projekt mit der Kette für die Klasse `Datensatz`).
Der Kern bietet dafür den Hook `examples(app)` (siehe `core/js/ide/plugins.js`).

## Bausteine

| Schritt | Bausteine |
|---|---|
| Daten | Datensatz aus Klasse · CSV einfügen · Annotieren (eigene Sätze von Hand zuordnen, Eingang optional) · **Bilder aus dem Projekt** |
| Teilen | Aufteilen (nach Spalte „Teil“ oder zufällig/geschichtet mit Startwert) · **Aufteilen** (Bilder, gleiche Einstellungen) |
| Aufbereiten | Tokenisieren · Stoppwörter · Stemming · Bigramme · Bag of Words (binär/Häufigkeit) · **Bilder verändern** · **Pixel-Merkmale** |
| Modell | Neuronales Netz · Entscheidungsbaum · k-nächste Nachbarn |
| Training, Test, Qualität | Trainieren · Testen (mit Fehlertabelle) · Bewerten |

Verbinden: Ausgang antippen, dann einen hervorgehobenen Eingang. Unpassende Verbindungen werden mit Begründung abgelehnt.
Gespeichert wird in `ki-werkstatt.json` im Projekt (`project.texts`) – geht mit ZIP-Export, Gitea und Direktlink mit.
Lehrkraft-Sperre in derselben Datei: `"erlaubteBausteine": ["daten-csv", …]`, `"codeExport": false`.

Über der Palette schaltet **Text | Bilder | alle** um, welche Bausteine zu sehen sind (ohne Wahl richtet es sich nach der Pipeline).
*Pipeline ▾ → Neue Bildkette* legt die Standard-Bildkette an.

## Bilder

```
Bilder aus dem Projekt → Aufteilen → [Bilder verändern]* → Pixel-Merkmale → Trainieren ← Netz | Baum | k-NN → Testen → Bewerten
```

Neue Datentypen: `Bilddaten` (Bilder mit Label) und `GeteilteBilder` (Trainings- und Testbilder). Ab „Pixel-Merkmale“ laufen die Bilder als
`Merkmale` durch dieselben Modelle wie Texte. Text- und Bildbausteine lassen sich nicht versehentlich mischen (Typprüfung).

| Baustein | Einstellungen |
|---|---|
| Bilder aus dem Projekt (`daten-bilder`) | Label aus Dateiname (`stop_07.png` → stop, Trennzeichen einstellbar; ohne Trennzeichen werden Ziffern am Ende abgeschnitten), Ordnername (`stop/07.png`) oder Zuordnungstabelle `Bild;Label;Teil` · nur ein Ordner · Ordner `training`/`test` legen den Teil fest · Arbeitsgröße (16–128) · höchstens n Bilder |
| Aufteilen (`aufteilen-bild`) | wie „Aufteilen“, Standard zufällig/geschichtet; „nach Ordner training/test“ |
| Bilder verändern (`bilder-veraendern`) | drehen (± Grad) · Rauschen · verdecken (graues Quadrat) · Helligkeit · spiegeln · verschieben; auf Test-, Trainings- oder beide Bilder; ersetzen oder Kopien hinzufügen (Datenvermehrung, 1–5 je Bild); Startwert |
| Pixel-Merkmale (`pixel-merkmale`) | Kantenlänge N (4–32) · Farbe (3 Werte je Pixel) oder Graustufen · 0 bis 1, 1 bis 0 („dunkel = 1“, für Schrift auf Papier: sonst sind fast alle Zahlen ≈ 1 und das Netz lernt schlecht – Ziffern 53 % statt 94 %) oder schwarz/weiß |

Bilder liest die Werkstatt aus `project.images` (Bilddateien im Projektordner) und `project.assets` (Bilder in Unterordnern).
Gespeichert wird nur die Pipeline; die Bilder bleiben Dateien des Projekts und verlassen das Gerät nicht.

**Anzeigen:** Galerie je Klasse · Training/Test je Klasse · vorher → nachher · „So sieht das Modell das Bild“ (Original neben N × N) ·
Fehlerkurve und **Gewichtsbilder** der verdeckten Neuronen (blau/rot je Pixel, bei Farbe zusätzlich als Farbbild) · Baumfragen
„Ist Pixel (x,y) rot größer als 0,5?“ mit markiertem Pixel · nächste Nachbarn als Bilder · Fehlertabelle mit Bild, Modellansicht und Ausgaben.

**Selbst ausprobieren** (in „Testen“ und „Bewerten“): Bild zeichnen (Maus, Finger, Stift; Dicke und Farbe wählbar) oder hochladen.
Es wird wie die Projektbilder aufbereitet (Weiß, Quadrat, Arbeitsgröße), das trainierte Modell zeigt Klasse und Ausgaben je Klasse.
„Ins Projekt speichern…“ legt es als `<klasse>_eigen_001.png` in Arbeitsgröße ab – beim nächsten Lauf ist es Teil der Daten.

**Rechenregeln** (alle ganzzahlig, damit sie sich in Java genau nachbauen lassen; Einzelheiten in `kern.js`):

* Transparenz auf Weiß: `c' = (c·a + 255·(255 − a) + 127) / 255` (ganzzahlig).
* Quadrat: mit Weiß auffüllen, Bild in der Mitte; nicht strecken.
* Verkleinern: Kastenfilter – Quellpixel `x` gehört zu Zielpixel `⌊(2x+1)·n / (2w)⌋`, Zielwert `(Summe + ⌊Anzahl/2⌋) / Anzahl`. Vergrößert wird nie
  (beim Einlesen); in „Pixel-Merkmale“ wird ein kleineres Bild per nächstem Nachbarn auf N gebracht.
* Grauwert `(299·R + 587·G + 114·B + 500) / 1000`; schwarz/weiß: Wert ≥ 128 → 1.
* Merkmalsreihenfolge zeilenweise, dann Kanal: Index `(y·N + x)·k + Kanal`.
* Veränderungen: ein `java.util.Random(Startwert)` je Baustein, Bilder in fester Reihenfolge (Training, dann Test). Drehen: Winkel
  `(nextInt(2001) − 1000) / 1000 · Stärke`, `sin`/`cos` einmal auf 1/65536 gerundet, danach ganzzahlig, nächster Nachbar, Rand weiß.
  Rauschen gleichverteilt `± round(Stärke·255)`. Verdecken: Quadrat mit Kante `round(√Stärke · w)`, Position `nextInt` (x, dann y).
* Entscheidungsbaum bei Bildern: Fragen „Merkmal > Schwelle?“ mit den Schwellen 0,125 … 0,875; bei Gleichstand die kleinere Merkmalsnummer,
  dann die kleinere Schwelle. Bei „schwarz/weiß“ rechnet der Text-Baum (`> 0`). Text-Bäume bleiben unverändert.

Bitgleichheit: Node-Test und Chrome liefern dieselben Pixel, Vektoren und Netzergebnisse (`bild_kern_test.js`, `bild_e2e_test.py`).
PNG ist verlustfrei; JPEG-Dekoder unterscheiden sich zwischen Browsern (Hinweis in der Werkstatt). PNG mit Farbprofil (`iCCP`, `gAMA`) können
Browser verschieden umrechnen – die Werkstatt dekodiert mit `createImageBitmap(…, { colorSpaceConversion: 'none' })`.

**Java:** In W9K Classes liest `new ImageIcon("stop_001.png").getImage()` → in ein `BufferedImage` zeichnen → `getRGB(x, y)` dieselben Pixel
wie die Werkstatt (geprüft in `bild_e2e_test.py`). Damit lässt sich ein eigener Klassifikator in Java schreiben und mit der Werkstatt
auf denselben Bildern vergleichen. Bildketten lassen sich (noch) nicht als Java exportieren, nicht mit `Pipeline.java` verknüpfen und nicht
für Orange exportieren – die Werkstatt lehnt das mit Begründung ab (Phase 2 der Bilderkennung: `docs/ki-werkstatt-bilder-plan.md`).

**Richtwerte** (5 Klassen, 180 PNG 48 × 48, 135 Trainings-/45 Testbilder, Chrome): Netz 16 × 16 Farbe, 16 Neuronen, Lernrate 0,1, 200 Durchläufe:
93 % in ≈ 3 s; Drehen ±30° auf Testbilder: 84 %; Verdecken 30 %: 47 %; Graustufen statt Farbe: deutlich schlechter.

## Eigene Methoden (Phase 2)

Bei Tokenisieren, Bag of Words, Netz, Testen und Bewerten lässt sich „Rechnet mit: eigener Methode“ wählen. Die Werkstatt ruft dann
`Woerterbuch.tokenisiere`, `Woerterbuch` (fuegeHinzu/gibMerkmale), `Netz` (+ `Klassifikator.zielVektor`), `Klassifikator.gibKlasse`
bzw. `Bewertung` des Projekts auf – nie heimlich die eingebaute Methode. Vor dem Lauf führt sie `Selbsttest.main` aus; schlägt eine
zugehörige Prüfung fehl (MensaBot: A, B, C, D1, D2, E, F1, F2, G1, G2), wird der Baustein rot und nennt die Prüfungen.

## Java-Export und Rückweg

* **`⤓ Als Java`** → `Pipeline.java`: ruft die Projektklassen auf (`Klassifikator`, `Bewertung`, `Datensatz`, für Stoppwörter/Stemming
  `Woerterbuch.tokenisiere`), füllt keine Lücken. Annotierte Sätze und zufällige Aufteilung werden nachgebaut. Nicht exportierbar
  (mit Begründung): Bigramme, Häufigkeit, Baum, k-NN – die MensaBot-Klassen kennen sie nicht.
* **Pipeline ▾ → Trainiertes Netz einfrieren** → `TrainiertesModell.java`: Wörterbuch und Gewichte im Code, gerechnet mit
  `Woerterbuch`, `Netz.neuron`, `Klassifikator.gibKlasse`. Ab 3000 Zahlen stehen die Gewichte als Text im Code (64-KB-Grenze je Methode).
* **Pipeline ▾ → Aus Pipeline.java übernehmen**: Die Pipeline steht am Ende von `Pipeline.java` (Prüfsumme über den Code).
  Ist der Code von Hand geändert, meldet die Werkstatt „Code und Pipeline haben sich getrennt“ und lädt nur auf Wunsch die ursprüngliche Pipeline.

## Verknüpfung mit Java (Pipeline.java ⇄ Werkstatt)

* **Pipeline ▾ → ☕ Mit Java verknüpfen** legt `Pipeline.java` und `KIPipeline.java` an (bei CSV-Daten zusätzlich `Daten.java`).
  In `Pipeline.java` steht die Pipeline zwischen `// <KI-Werkstatt>` und `// </KI-Werkstatt>` als Zeilen `p.baustein(…);`.
* **Werkstatt → Java:** jede Änderung an den Bausteinen schreibt diese Zeilen sofort neu (Kommentare im Bereich gehen dabei verloren).
* **Java → Werkstatt:** beim Öffnen und Ausführen der Werkstatt – und alle 1,2 s, solange sie offen ist (geteilte Ansicht) – liest sie
  den Bereich Zeile für Zeile zurück. Erlaubt: `daten(K.m(), …)`, `annotieren("…", "…", "training|test")`, `aufteilenNachTeil()`,
  `aufteilenZufaellig(anteil, geschichtet, startwert)`, `tokenisieren()`, `stoppwoerter("…")`, `stemming()`, `bigramme(bool)`,
  `bagOfWords("binaer|anzahl")`, `neuronalesNetz(n, lr, durchlaeufe, startwert)`, `knn(k, "euklid|kosinus")`, `trainieren()`, `testen([bool])`, `bewerten()`.
  Fehler im Bereich (Zeile + Grund) erscheinen in der Leiste; solange überschreibt die Werkstatt nichts (Pipeline ▾ → „… neu schreiben“).
* Nur einfache Ketten (Daten → … → Bag of Words → Trainieren ← Netz/kNN → Testen → Bewerten); Entscheidungsbaum und
  „eigene Methode“ gehen nicht (Hinweis in der Leiste, Java bleibt unverändert).
* `java/KIPipeline.java` rechnet **bitgleich** mit der Werkstatt (eigene `exp` nach fdlibm, `java.util.Random`), auch in W9K Classes
  (dort gibt es kein `StrictMath`). Geprüft: `node tools/ki-werkstatt/java_verknuepfung_test.js <Datensatz.java>` (19 Pipelines, javac)
  und `python3 tools/ki-werkstatt/e2e_java_test.py --repo . --beispiel KI-Pipeline-Java.zip` (Browser, beide Richtungen, Fehlerfall).
* Beispielprojekt `KI-Pipeline-Java.zip`: erzeugt vom Build des Blatts `Q2/KI-MensaBot-Werkstatt` (`quellen/beispiel_java.js`).

## Orange

* **Pipeline ▾ → Für Orange exportieren** → ZIP mit `.ows`, `mensa_training.csv`/`mensa_test.csv` (`c#Label` = Zielklasse), `mensabot_orange.py`, `LIESMICH.txt`.
  Im Workflow steckt das Python Script „MensaBot: Daten und Netz“ mit den Daten (Aufteilung wie in der Werkstatt) und dem Lerner;
  in Orange genügt **ein Klick auf „Run“**. „Test and Score“ zeigt den MensaBot-Lerner neben den Orange-Lernern „Neural Network“/„Tree“/„kNN“.
* **Pipeline ▾ → Orange-Workflow laden**: eigene Exporte exakt (auch in Orange geänderte Netz-Einstellungen); fremde Workflows Widget für Widget
  (Corpus/File, Select Rows, Data Sampler, Preprocess Text, Bag of Words, Neural Network, Tree, kNN, Test and Score, Confusion Matrix),
  alles andere als grauer Platzhalter, mit Hinweisen zu allem, was nicht 1:1 geht. Einstellungen im Format `pickle` → Standardwerte.

## Rechengenauigkeit

Die Werkstatt rechnet **bitgleich mit Java, wenn `Netz.sigmoid` `StrictMath.exp` verwendet**, und bitgleich mit dem Orange-Lerner
`mensabot_orange.py` (je 5 Einstellungen geprüft). Mit `Math.exp` weicht Java in der letzten Stelle ab (≤ 7·10⁻¹⁶), die Vorhersagen bleiben gleich.
Auch `Math.exp` im Browser ist nicht überall gleich (V8: 1 Abweichung an 2000 Stellen) – deshalb nutzt der Kern einen eigenen fdlibm-Nachbau.
Mit Web Worker und ohne sind die Ergebnisse bitgleich.

## Tests

```
node tools/ki-werkstatt/kern_test.js <…>/MensaBot/Datensatz.java              # Rechenkern gegen Java (bitgleich)
node tools/ki-werkstatt/java_export_test.js <Ordner der Musterlösung>          # Pipeline.java / TrainiertesModell.java mit javac, Rückweg
node tools/ki-werkstatt/orange_import_test.js <export.ows>                      # .ows-Import (eigener Export, orange-fremd.ows)
python3 plugins/ki-werkstatt/orange/mensabot_orange.py <Datensatz.java> tools/ki-werkstatt/referenz-java.json   # Python = Java
node tools/ki-werkstatt/ows_erzeugen.js <Datensatz.java> x.ows [standard|zufall-stem|baum]
QT_QPA_PLATFORM=offscreen python3 tools/ki-werkstatt/orange_test.py x.ows '<Matrix>'   # echtes Orange: laden, Run, Test and Score
python3 tools/ki-werkstatt/e2e_test.py --repo . --loesung <…>-Loesung.zip --vorlage <…>.zip          # Browser, Phase 0/1
python3 tools/ki-werkstatt/e2e_phase2_test.py --repo . --loesung <…>-Loesung.zip --vorlage <…>.zip   # Browser, Phasen 2–4
```

Die Tests der Bildkette (`bild_kern_test.js`, `bild_e2e_test.py`) brauchen einen Bildersatz, der nicht in der freien Kopie liegt.

Für `orange_test.py`: `pip install orange3 orange3-text PyQt6 PyQt6-WebEngine`. Referenzwerte neu erzeugen: `RefDump.java`
in den Ordner der Musterlösung kopieren, übersetzen, `java RefDump 8 100 0.5 42`.

## Grenzen

* Bilder: keine eigenen Methoden, kein Java-/Orange-Export (siehe oben). Große Fotos werden nacheinander dekodiert; `max` begrenzt die Anzahl (iPad-Speicher).
* Eigene Methoden brauchen die Klassennamen und Signaturen des MensaBot-Projekts (`PROJEKT` in `bausteine.js`).
* Mit eigenen Methoden rechnet die Werkstatt im Hauptthread (übersetzter Java-Code läuft nicht im Worker).
* Orange: Stoppwörter/Stemming/Bigramme rechnet nur der MensaBot-Lerner wie die Werkstatt; in der Orange-eigenen Text-Vorverarbeitung sind
  nur Kleinschreibung + R1 eingestellt.
