#!/bin/sh
# W9K Classes & W9K Worlds lokal starten (Linux und andere Unix-Systeme): ./starten.sh
# Startet einen kleinen Webserver nur für diesen Rechner und öffnet den Browser. Beenden: Ctrl+C.
cd "$(dirname "$0")" || exit 1
command -v python3 >/dev/null 2>&1 || { echo "python3 fehlt – bitte installieren (z. B. sudo apt install python3)."; exit 1; }
PORT=${PORT:-8000}
echo "W9K Classes & W9K Worlds: http://localhost:$PORT/start.html  (Ctrl+C beendet)"
( sleep 1; (xdg-open "http://localhost:$PORT/start.html" || open "http://localhost:$PORT/start.html") >/dev/null 2>&1 ) &
exec python3 -m http.server "$PORT" --bind 127.0.0.1
