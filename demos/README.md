# Demos und Testprojekte (nur für Entwickler)

Dieser Ordner enthält Projekte, mit denen wir W9K Classes/W9K Worlds testen. Er wird **nicht** ausgeliefert:
`deploy.sh` schließt `demos/` aus. Die Beispiele für Schülerinnen und Schüler liegen weiterhin in
`bluej/data/examples.js` bzw. `greenfoot/data/scenarios.js`.

Jedes Projekt liegt entpackt als Ordner, damit Änderungen im Git-Verlauf lesbar bleiben.

## Projekte

| Ordner | App | Prüft | Start |
|---|---|---|---|
| `bluej/Konto` | W9K Classes | Einstieg: Klassen, Objektmenü, Attribute | Rechtsklick → `new Konto(...)` / `new Bank(...)` |
| `bluej/Lager` | W9K Classes | Vererbung, abstrakte Klassen, Klassendiagramm | Rechtsklick → `new Lager(...)` |
| `greenfoot/Wombats` | W9K Worlds | Einstieg, `act()`, Bilder | Welt erscheint nach dem Übersetzen → *Run* |
| `greenfoot/Ants` | W9K Worlds | viele Akteure, Pheromone, Zähler | *Run* |
| `greenfoot/LunarLander` | W9K Worlds | Tastatur, Physik, Sound | *Run*, Pfeiltaste nach unten = Schub |
| `greenfoot/LTA` | W9K Worlds | große Bilder, Scrollen/Bewegung | *Run* |
| `greenfoot/KraterRover` | W9K Worlds | Unterrichtsszenario: Rover, Hügel, Gestein, Marken, Meldungen mit `showText`, `Greenfoot.delay` | Rechtsklick auf den Rover → Methoden; Programm in `act()` |
| `bluej/ChatCatz` | W9K Classes | Threads (`threads.js`), virtuelles Netz (`core/js/net`), NRW-Klassen `Server`/`Client`/`List`, `synchronized`, Swing-Oberfläche aus einem anderen Thread (`SwingUtilities.invokeLater`) | `Konsolentest.main` (4 Prüfungen OK/FEHLER im Terminal), `ChatCatzDemo.main` (Server + zwei Chatfenster: Klaus/1234, Ada/5678) |

Die Projekte außer ChatCatz sind Exporte der mitgelieferten Beispiele (`bluej/data/examples.js`, `greenfoot/data/scenarios.js`,
Stand 10.10.2026, über *Als ZIP speichern* erzeugt). Maßgeblich bleiben die Dateien in `data/` – wer dort ein Beispiel ändert,
sollte den Ordner hier neu exportieren.

## In W9K Classes/W9K Worlds öffnen

Ordner als ZIP packen und über *Projekt ▾ → Projekt öffnen (ZIP)…* (W9K Worlds: *Szenario öffnen (ZIP)…*) oder per Drag & Drop laden:

```bash
cd demos/bluej && zip -r /tmp/ChatCatz.zip ChatCatz
```

Alternativ ein Repo auf der Gitea-Instanz anlegen und den Ordner dort hineinkopieren.

## Mit echtem Java gegenprüfen

```bash
mkdir -p /tmp/cc && javac -encoding UTF-8 -d /tmp/cc demos/bluej/ChatCatz/*.java && java -cp /tmp/cc Konsolentest
```

Die Ausgabe von W9K Classes und Java sollte übereinstimmen (bis auf die Reihenfolge nebenläufiger Zeilen und die Portnummern).

## Neue Demo hinzufügen

1. Projektordner unter `demos/bluej/` bzw. `demos/greenfoot/` ablegen (BlueJ-/Greenfoot-Format, ohne `.class`/`.ctxt`).
2. Eine Zeile in der Tabelle oben ergänzen: was die Demo prüft und wie man sie startet.
3. Wenn möglich eine Klasse mit `main`, die ohne Klicks prüft und `OK`/`FEHLER` ausgibt.
