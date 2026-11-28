@echo off
rem W9K Classes & W9K Worlds lokal starten (Windows): Doppelklick.
rem Nutzt nur Bordmittel (PowerShell), keine Installation noetig. Beenden: dieses Fenster schliessen.
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0starten.ps1"
if errorlevel 1 pause
