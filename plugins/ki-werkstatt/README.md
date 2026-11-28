# KI-Werkstatt (Erweiterung für W9K Classes) – BETA

> **BETA:** Die KI-Werkstatt ist noch in Erprobung. Sie ist standardmäßig aus und in der Oberfläche als „BETA“ gekennzeichnet.

Pipeline des maschinellen Lernens aus Bausteinen – wie in Orange, aber im Browser und auf dem iPad.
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
| `kern.js` | Rechenkern ohne DOM (auch in Node und im Worker): `java.util.Random`, `exp` nach fdlibm (= `StrictMath.exp`), Tokenisieren (R1), Wörterbuch (R2/R3), Netz, Stoppwörter, Stemming, Bigramme, Entscheidungsbaum, k-NN, Bewertung, Aufteilen, CSV, Python-Literale, Base64, Prüfsumme |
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

Ist die Werkstatt aktiv, stehen unter **Projekt ▾ → Beispiele → KI-Werkstatt** zwei Projekte (Daten in `beispiele/*.json`, erst beim Öffnen geladen):
„Mensa-Rückmeldungen: Pipeline“ (120 Sätze, vollständige Pipeline, Werkstatt geht gleich auf) und „Pipeline und Java verknüpft“
(`Pipeline.java` ⇄ Werkstatt, mit `KIPipeline.java` und `Datensatz.java`). Neu erzeugen:
`node tools/ki-werkstatt/beispiele_erzeugen.js id=Projektordner:Name …` (Projektordner z. B. aus dem Build von `Q2/KI-MensaBot-Werkstatt`).
Ein Projekt ohne `ki-werkstatt.json` startet mit einer **leeren** Pipeline (im MensaBot-Java-Projekt mit der Kette für die Klasse `Datensatz`).
Der Kern bietet dafür den Hook `examples(app)` (siehe `core/js/ide/plugins.js`).

## Bausteine

| Schritt | Bausteine |
|---|---|
| Daten | Datensatz aus Klasse · CSV einfügen · Annotieren (eigene Sätze von Hand zuordnen, Eingang optional) |
| Teilen | Aufteilen (nach Spalte „Teil“ oder zufällig/geschichtet mit Startwert) |
| Aufbereiten | Tokenisieren · Stoppwörter · Stemming · Bigramme · Bag of Words (binär/Häufigkeit) |
| Modell | Neuronales Netz · Entscheidungsbaum · k-nächste Nachbarn |
| Training, Test, Qualität | Trainieren · Testen (mit Fehlertabelle) · Bewerten |

Verbinden: Ausgang antippen, dann einen hervorgehobenen Eingang. Unpassende Verbindungen werden mit Begründung abgelehnt.
Gespeichert wird in `ki-werkstatt.json` im Projekt (`project.texts`) – geht mit ZIP-Export, Gitea und Direktlink mit.
Lehrkraft-Sperre in derselben Datei: `"erlaubteBausteine": ["daten-csv", …]`, `"codeExport": false`.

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

Für `orange_test.py`: `pip install orange3 orange3-text PyQt6 PyQt6-WebEngine`. Referenzwerte neu erzeugen: `RefDump.java`
in den Ordner der Musterlösung kopieren, übersetzen, `java RefDump 8 100 0.5 42`.

## Grenzen

* Eigene Methoden brauchen die Klassennamen und Signaturen des MensaBot-Projekts (`PROJEKT` in `bausteine.js`).
* Mit eigenen Methoden rechnet die Werkstatt im Hauptthread (übersetzter Java-Code läuft nicht im Worker).
* Orange: Stoppwörter/Stemming/Bigramme rechnet nur der MensaBot-Lerner wie die Werkstatt; in der Orange-eigenen Text-Vorverarbeitung sind
  nur Kleinschreibung + R1 eingestellt.
