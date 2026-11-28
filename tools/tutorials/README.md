# Tutorials (Einführung in die IDE)

Gebaute Seiten liegen in `tutorial/` und werden mit deployt (Hilfe ▾ → „📘 Einführung (Tutorial)“ öffnet sie in einem neuen Tab):

- `tutorial/W9K-Worlds.html` – Szenarien anlegen, bearbeiten, Act programmieren, sichern (Beispiel „Krater-Rover (Mars)“)
- `tutorial/W9K-Worlds-Video-1.html`, `-2.html` – Lernvideos zum Greenfoot-Tutorial (je ~7 min, Hilfe ▾ → „🎬 Lernvideo 1/2“) – **zurzeit ausgeblendet** bis zum Neubau mit dem neuen Namen (OFFEN L0; alte Fassung in `webgreenfoot/video/alt/`, Schalter `LERNVIDEOS` in `greenfoot/js/app.js`, Knöpfe in `webgreenfoot/body.html` auskommentiert);
  Quellen in `webgreenfoot/video/` (siehe README dort)
- `tutorial/W9K-Classes.html` – Projekte anlegen, Objekte, Methoden, main, sichern (Beispiel „Konto (Einstieg)“); Abschnitt 10 stellt die Erweiterungen vor (GLOOP, KI-Werkstatt – Screenshots mit `webbluej/erweiterungen.py`, braucht WebGL/SwiftShader)

Bewusst **nicht** als Arbeitsblatt in die Beispiele eingebaut: Die Seiten sind 0,6–1 MB groß (Screenshots) und würden mit
`scenarios.js`/`examples.js` bei jedem Start geladen und in jede ZIP der SuS wandern; außerdem schließt das Arbeitsblatt-Fenster
beim Projektwechsel, und die Tutorials lassen genau das üben (Neues Projekt, ZIP öffnen).

Quellen je Tutorial: `body.html`, `extra.css`, `build.py`, `bilder.py` (Zuschnitt), `flow.py`/`act*.py`/`check*.py` (Screenshots per Playwright
aus diesem Repo). Neu bauen, z. B. Greenfoot (im Ordner `tools/tutorials/webgreenfoot`, Ausgabe in `build/`):

    python3 flow.py <Repo> && python3 act.py           # Screenshots → shots/  (Pfade in den Skripten ggf. anpassen)
    # W9K Classes (Ordner webbluej): python3 flow.py <Repo> && python3 check.py && python3 erweiterungen.py <Repo>
    python3 bilder.py shots bilder/web
    python3 build.py --skill <Repo>/tools/tutorials/vorlage --tools <Repo>/tools/codevorlagen
    cp ../build/Tutorial-W9K-Worlds.html ../../../tutorial/W9K-Worlds.html

Wenn sich die Oberfläche ändert (Menüs, Dialoge), Screenshots neu aufnehmen – sonst stimmen Bilder und Text nicht mehr.

Nach neuen Screenshots auch die Lernvideos prüfen (`webgreenfoot/video/bilder.py --vorschau`: stimmen die Hervorhebungen noch?).
