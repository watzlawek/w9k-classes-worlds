# Gitea – Erweiterung für W9K Classes und W9K Worlds

Projekte in **Git-Repositories** auf einer **Gitea-Instanz** speichern: Repo öffnen, im Browser bearbeiten und mit
**Commit + Push** zurückschreiben. Lehrkräfte stellen Vorlagen bereit, Schülerinnen und Schüler **forken** sie als eigene
private Arbeitskopie und holen später Ergänzungen der Lehrkraft nach. Die Erweiterung ist in beiden Apps standardmäßig an
und erscheint als Menü **Git ▾**.

Gesprochen wird nur mit der **Gitea-REST-API** (kein Git-Protokoll, kein eigener Server): Der Browser verbindet sich direkt
mit der eingestellten Gitea-Instanz. Ohne Nutzung des Menüs findet keine Verbindung statt.

## Menü Git ▾

| Eintrag | Wirkung |
|---|---|
| Bei Gitea anmelden… | Anmeldung per OAuth2 (Popup) oder mit persönlichem Zugriffstoken; „Andere Instanz“ für eine eigene Gitea-Adresse |
| Repo öffnen… | eigene Repos (Schreibrecht) und – zum Ansehen – fremde, nur lesbare Repos, z. B. die Vorlage der Lehrkraft |
| Neues privates Repo… | legt ein privates Repo im eigenen Konto an (optional gleich mit dem aktuellen Projekt) |
| Lehrervorlage forken… | eigene Arbeitskopie einer Vorlage als privates Repo; Repos, die in Gitea als *Vorlage* markiert sind, stehen oben |
| Neues Projekt im Repo… | ein Repo kann mehrere Projektordner enthalten (`package.bluej` bzw. `project.greenfoot`); geöffnet ist immer einer |
| Commit + Push… | überträgt alle geänderten Dateien des Projekts als **einen** Commit mit Nachricht |
| Updates der Lehrervorlage holen… | nur bei Forks: übernimmt neue Commits der Vorlage, eigene Änderungen bleiben erhalten (Gitea ≥ 1.23) |
| Repo-Browser ein-/ausblenden | Leiste mit den Projektordnern des Repos (öffnen, umbenennen/verschieben, löschen) |
| Eigene Änderungen verwerfen | lädt den Stand vom Server neu |
| Repo in Gitea öffnen ↗, Repo schließen, Abmelden | |
| So funktioniert Git hier … | kurze Anleitung für Schülerinnen und Schüler |

**Konflikte:** Hat sich der Stand auf dem Server seit dem Öffnen geändert, gibt es bewusst nur zwei Wege: *Überschreiben*
oder *Eigene Änderungen verwerfen* (kein Zusammenführen – im Unterricht verständlicher). Geänderte Dateien erkennt die
Erweiterung an Fingerabdrücken gegenüber dem zuletzt geladenen Stand. Zeichensätze der Projekte (UTF-8, windows-1252,
MacRoman) bleiben beim Zurückschreiben erhalten.

## Einrichten (für Betreiber)

Die Voreinstellung steht in `plugins/gitea/config.js`. In der freien Kopie ist sie leer; dann tragen Benutzer ihre Instanz
im Anmeldedialog unter „Andere Instanz“ ein (am einfachsten mit einem persönlichen Zugriffstoken).

Für die Anmeldung per OAuth2 in der Gitea-Instanz eine Anwendung anlegen
(*Site-Administration → Integrationen → Anwendungen* oder in den Benutzereinstellungen):

1. **Vertraulicher Client: aus** – es ist ein öffentlicher Client mit PKCE, ohne Client-Secret.
2. **Weiterleitungs-URI:** `<Adresse der App>/plugins/gitea/callback.html`, für jede Adresse, unter der die Apps laufen
   (z. B. beide App-Ordner und `http://localhost:8000/plugins/gitea/callback.html` für den lokalen Betrieb).
3. Die angezeigte **Client-ID** in `config.js` eintragen:

```js
WG.GITEA_CONFIG = {
  url: 'https://gitea.example.org',        // ohne / am Ende
  clientId: '…',                           // Client-ID der OAuth2-Anwendung
  scope: 'write:repository write:user write:organization',
  legacyScope: 'write:repository read:user',
  upstreamSync: true,                      // „Updates der Lehrervorlage holen…“ anbieten
};
```

Die Gitea-Instanz muss Anfragen aus dem Browser der App erlauben (CORS), sonst scheitern API und Anmeldung.
In der `app.ini` der Instanz:

```ini
[cors]
ENABLED      = true
ALLOW_DOMAIN = https://apps.example.org     ; Herkunft der App (Schema + Host, ohne Pfad)
HEADERS      = Content-Type,User-Agent,Authorization
```

**Vorlagen im Unterricht:** Die Lehrkraft legt ein Repo mit dem Projekt an, gibt der Klasse Leserecht (z. B. über eine
Organisation oder ein Team) und markiert es in Gitea als *Vorlage*. Schülerinnen und Schüler wählen es unter
*Lehrervorlage forken…*; Ergänzungen der Lehrkraft holen sie mit *Updates der Lehrervorlage holen…* nach.

## Dateien

| Datei | Inhalt |
|---|---|
| `gitea.js` | Anmeldung bei `WG.plugins`, API-Client (OAuth2 mit PKCE, Token-Erneuerung), Menü, Dialoge, Repo-Browser, Commit + Push, Abgleich mit der Vorlage |
| `config.js` | Voreinstellung der Installation (Adresse, Client-ID, Berechtigungen) |
| `callback.html` | Zielseite der OAuth2-Anmeldung im Popup; gibt den Code an die App zurück und schließt sich |
| `gitea.css` | Darstellung von Dialogen und Repo-Browser |

## Datenschutz

Adresse der Instanz und Zugangsschlüssel liegen nur im `localStorage` des Browsers; *Abmelden* löscht sie. Übertragen werden
nur die Inhalte, die man öffnet oder mit Commit + Push sichert. Für die Verarbeitung auf der Gitea-Instanz (Benutzerkonten,
Repositories) ist deren Betreiber verantwortlich. Der Klon im Browser ist vorübergehend – erhalten bleibt, was übertragen wurde.
