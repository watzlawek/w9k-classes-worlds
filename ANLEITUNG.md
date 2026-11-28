# Anleitung: W9K Classes & W9K Worlds auf dem eigenen Rechner

Die Apps bestehen nur aus statischen Dateien (HTML, JavaScript, CSS, Bilder). Es gibt keine Datenbank, kein PHP und keinen
Anmeldeserver. Man braucht nur einen kleinen **Webserver** auf dem eigenen Rechner. Ein Doppelklick auf `index.html` genügt
nicht, denn Browser erlauben einige Funktionen (Module, Web Worker, Nachladen von Bibliotheken) nicht über `file://`.

## 1. Herunterladen

* **Release-ZIP** (empfohlen): unter *Releases* die Datei `w9k-classes-worlds-<Version>.zip` herunterladen und entpacken.
* oder mit Git: `git clone https://github.com/watzlawek/w9k-classes-worlds.git`

## 2. Starten

| System | So geht's | Voraussetzung |
|---|---|---|
| **Windows** | Doppelklick auf `starten.bat` | nichts (PowerShell ist dabei) |
| **macOS** | Doppelklick auf `starten.command` – beim ersten Mal: Rechtsklick → *Öffnen* → *Öffnen* (Gatekeeper) | `python3` (fragt sonst nach den Xcode-Befehlszeilenwerkzeugen) |
| **Linux** | `./starten.sh` im Terminal | `python3` |

Der Browser öffnet `http://localhost:8000/start.html`. Dort wählt man **W9K Classes** (wie BlueJ) oder **W9K Worlds** (wie Greenfoot).
Das Fenster des Startskripts muss offen bleiben; Schließen beendet den Server. Ist Port 8000 belegt, nehmen die Skripte unter
Windows und macOS automatisch den nächsten freien Port.

**Ohne Startskript** geht es mit jedem statischen Webserver im entpackten Ordner, zum Beispiel:

```bash
python3 -m http.server 8000          # dann http://localhost:8000/start.html
npx serve .                          # Node.js
php -S localhost:8000                # PHP (nur als Webserver, die Apps nutzen kein PHP)
```

In Visual Studio Code reicht die Erweiterung *Live Server*: `start.html` öffnen und *Open with Live Server* wählen.

## 3. Arbeiten

* **Projekte** speichert der Browser automatisch in seinem eigenen Speicher (IndexedDB), getrennt nach Adresse. `localhost:8000`
  und `localhost:8001` gelten dabei als verschiedene Adressen. Wer den Port wechselt, sieht seine Projekte deshalb nicht mehr.
* **Sichern und Weitergeben:** *Projekt ▾ → Als ZIP speichern* (BlueJ-Format) bzw. *Szenario ▾ → Als ZIP speichern* (Greenfoot-Format).
  Die ZIPs lassen sich auch im echten BlueJ bzw. Greenfoot öffnen.
* **Beispiele:** *Projekt ▾ → Beispiele* bzw. *Szenario ▾ → Beispiele*.
* **Einführungen:** *Hilfe ▾ → Einführung (Tutorial)*.
* **Erweiterungen** (GLOOP 3D, KI-Werkstatt – beide BETA): *Bearbeiten ▾ → Erweiterungen…*, danach neu laden.

## 4. Im Schulnetz oder auf einem Server betreiben

* **Andere Geräte im selben Netz** (z. B. iPads): Server auf allen Schnittstellen starten, etwa `python3 -m http.server 8000`
  ohne `--bind`, und auf den Geräten `http://<IP-des-Rechners>:8000/start.html` öffnen. Die Firewall muss den Port zulassen.
  Hinweis: Browser schalten manche Funktionen nur bei `https://` oder `localhost` frei. Für den Dauerbetrieb ist ein echter
  Webserver mit HTTPS besser.
* **Webserver** (Apache, nginx, Caddy, IIS …): den Ordnerinhalt in ein Verzeichnis des Webservers kopieren. Mehr ist nicht nötig.
  Der Server sollte `.js` als `text/javascript` ausliefern; das ist überall Standard.
* **Angaben der eigenen Installation** – für ein öffentliches Angebot in Deutschland meist nötig:
  * In `core/js/instanz.js` Ansprechpartner, Impressum, Datenschutzerklärung und Quelltext-Download eintragen.
  * Die genannten Seiten neben `index.html` legen.
  * Hilfe-Menü, Über- und Lizenzen-Dialog zeigen die Angaben dann an.
* **Gitea-Anbindung** (Projekte in Git-Repos sichern):
  * In Gitea eine OAuth2-Anwendung als *öffentlichen Client* (ohne Secret, PKCE) anlegen.
  * Redirect-URI: `<Adresse der App>/plugins/gitea/callback.html`
  * Adresse der Instanz und Client-ID in `plugins/gitea/config.js` eintragen.
  * Ohne Eintrag können Benutzer im Anmeldedialog unter *Andere Instanz* selbst eine Gitea-Adresse und ein Zugriffstoken angeben.

## 5. Aktualisieren

Neue Version entpacken und den alten Ordner ersetzen, bzw. `git pull`. Die Projekte bleiben erhalten, weil sie im Browser liegen
und nicht im Ordner. Voraussetzung ist dieselbe Adresse und derselbe Port. Wer sichergehen will, sichert sie vorher als ZIP.
Lädt der Browser noch die alte Fassung, hilft einmal **Strg+Umschalt+R** (macOS: **⌘+Umschalt+R**).

## 6. Probleme

| Problem | Lösung |
|---|---|
| Weiße Seite oder „wird geladen …“ bleibt stehen | Wurde die Seite als `file://…` geöffnet? Dann über ein Startskript oder einen Webserver starten (Abschnitt 2). |
| Windows: Fenster schließt sich sofort | `starten.ps1` im Explorer per Rechtsklick → *Mit PowerShell ausführen*; die Meldung lesen. Manche Schul-PCs sperren PowerShell – dann `python -m http.server`. |
| macOS: „kann nicht geöffnet werden, da es von einem nicht verifizierten Entwickler stammt“ | Rechtsklick auf `starten.command` → *Öffnen* → *Öffnen*. |
| Projekte sind weg | Andere Adresse oder anderer Port als vorher? Wieder denselben Port verwenden; im privaten Browserfenster wird beim Schließen alles gelöscht. |
| 3D-Fenster (GLOOP) bleibt schwarz | Der Browser braucht WebGL 2 (alle aktuellen Browser; in Firmen-/Schul-Umgebungen ggf. Grafikbeschleunigung einschalten). |

## Lizenz

GNU GPL Version 3 oder später mit Classpath Exception – siehe `LICENSE.txt` und `NOTICE.md`. Eigene Programme, die mit den Apps
geschrieben werden, müssen nicht unter der GPL stehen.
