#!/bin/bash
# W9K Classes & W9K Worlds lokal starten (macOS): Doppelklick im Finder.
# Startet einen kleinen Webserver nur für diesen Rechner und öffnet den Browser. Beenden: dieses Fenster schließen (oder Ctrl+C).
cd "$(dirname "$0")" || exit 1
command -v python3 >/dev/null 2>&1 || { echo "python3 fehlt – bitte die Xcode-Befehlszeilenwerkzeuge installieren: xcode-select --install"; read -r -p "Enter zum Schließen"; exit 1; }
PORT=8000
while lsof -nP -iTCP:$PORT -sTCP:LISTEN >/dev/null 2>&1; do PORT=$((PORT+1)); done
echo "W9K Classes & W9K Worlds: http://localhost:$PORT/start.html  (Fenster offen lassen, Ctrl+C beendet)"
( sleep 1; open "http://localhost:$PORT/start.html" ) &
exec python3 -m http.server "$PORT" --bind 127.0.0.1
