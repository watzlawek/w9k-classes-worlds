PROJEKTNAME: Krater-Rover (Mars)
AUTOR/IN: Klaus-Peter Watzlawek (W9K Worlds), Code und Bilder neu erstellt, GPL 3 oder später

Ein Rover erkundet einen Krater: Er fährt über ein Raster, weicht Hügeln aus, analysiert Gesteinsproben
und setzt Marken. Rechtsklick auf den Rover zeigt seine Befehle:
  fahre(), drehe("links"/"rechts"), huegelVorhanden("vorne"/"links"/"rechts"),
  gesteinVorhanden(), analysiereGestein(), setzeMarke(), markeVorhanden(), entferneMarke()
Programmiert wird in der Methode act() der Klasse Rover; Meldungen erscheinen in der obersten Zeile.
Eigene Missionen: Unterklasse von Krater anlegen, im Konstruktor super(false) aufrufen und Objekte setzen.
