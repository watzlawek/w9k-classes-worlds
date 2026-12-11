# W9K Worlds / W9K Classes – Urheberrecht und Lizenz

Copyright (C) 2026 Klaus-Peter Watzlawek und Mitwirkende

This program is free software: you can redistribute it and/or modify it under the terms of the
GNU General Public License as published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without
even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU
General Public License for more details.

You should have received a copy of the GNU General Public License along with this program (file
`LICENSE.txt`). If not, see <https://www.gnu.org/licenses/>.

SPDX-License-Identifier: `GPL-3.0-or-later WITH Classpath-exception-2.0`

Auf Deutsch: Das Projekt ist freie Software unter der GNU GPL Version 3 oder (nach Wahl) jeder
späteren Version, mit Classpath Exception (unten). Es wird ohne Gewähr und kostenlos angeboten.

## Classpath Exception (Additional permission under GNU GPL version 3 section 7)

Linking this library statically or dynamically with other modules is making a combined work based
on this library. Thus, the terms and conditions of the GNU General Public License cover the whole
combination.

As a special exception, the copyright holders of this library give you permission to link this
library with independent modules to produce an executable, regardless of the license terms of these
independent modules, and to copy and distribute the resulting executable under terms of your
choice, provided that you also meet, for each linked independent module, the terms and conditions
of the license of that module. An independent module is a module which is not derived from or based
on this library. If you modify this library, you may extend this exception to your version of the
library, but you are not obligated to do so. If you do not wish to do so, delete this exception
statement from your version.

Bedeutung im Unterricht: Java-Programme, die Schüler:innen oder Lehrkräfte mit W9K Worlds oder
W9K Classes schreiben (Szenarien, Projekte, Codevorlagen), müssen nicht unter der GPL stehen.

## Unabhängiges Projekt

W9K Worlds und W9K Classes (bis November 2026 „WebGreenfoot“ und „WebBlueJ“) sind unabhängige,
inoffizielle Web-Umsetzungen von W9K. Sie sind nicht mit dem BlueJ/Greenfoot-Team oder King's College
London verbunden und werden von ihnen weder unterstützt noch geprüft. BlueJ und Greenfoot werden bei
King's College London entwickelt (<https://www.bluej.org>, <https://www.greenfoot.org>); die Namen
werden hier nur beschreibend verwendet, um die Herkunft des Quelltexts und die Kompatibilität der
Projektdateien anzugeben. Die App-Symbole sind eigene Gestaltungen (keine BlueJ- oder Greenfoot-Logos).
Fehler in W9K Worlds/W9K Classes bitte nicht dort melden, sondern beim Betreiber dieses Projekts.

## Bestandteile anderer Urheber

Die Kurzfassung dieser Tabelle zeigen beide Apps unter *Hilfe → Lizenzen* (Daten: `core/js/licenses.js` – bei Änderungen beide pflegen). Das Szenario *Ameisen* erlaubt laut seiner README zusätzlich jede Verwendung („Permission is granted to use this code in any way you like“).

| Bestandteil | Herkunft und Urheber | Lizenz |
|---|---|---|
| App-Symbole (`core/data/icons.js`, `*/data/favicon.png`), erzeugt mit `tools/umbenennung/symbole.py` | Klaus-Peter Watzlawek (W9K) | GPL-3.0-or-later mit Classpath Exception (wie das Projekt) |
| Greenfoot-Bildbibliothek (`greenfoot/data/imagelib.js`), Beispielszenarien *Wombats*, *Ameisen*, *Lunar Lander*, *Autos (LTA)* (`greenfoot/data/scenarios.js`) | Greenfoot 3.9.0, © Michael Kölling, Poul Henriksen, King's College London | GPL-2.0-or-later mit Classpath Exception; hier nach der Klausel „or any later version“ unter GPL-3.0-or-later weitergegeben |
| Beispielprojekte W9K Classes *Konto*, *Lager* (`bluej/data/examples.js`) | Klaus-Peter Watzlawek | GPL-3.0-or-later mit Classpath Exception (wie das Projekt) |
| Beispielszenario *Krater-Rover (Mars)* (`greenfoot/data/scenarios.js`, Quelle `demos/greenfoot/KraterRover/`), Bilder erzeugt mit `tools/szenarien/krater-rover/bilder.py` | Klaus-Peter Watzlawek (W9K), Code und Bilder neu erstellt | GPL-3.0-or-later mit Classpath Exception (wie das Projekt) |
| CodeMirror 5 (`core/vendor/codemirror/`) | Marijn Haverbeke und andere | MIT – `core/vendor/codemirror/LICENSE` |
| JSZip (`core/vendor/jszip.min.js`) | Stuart Knightley und andere | MIT oder GPLv3 (hier: MIT) – `core/vendor/JSZIP-LICENSE.md` |
| three.js r170 (`plugins/gloop/vendor/three.module.min.js`, Erweiterung GLOOP) | three.js authors | MIT – `plugins/gloop/vendor/LICENSE-three.txt` |
| Schnittstelle der Erweiterung GLOOP (Klassen-, Methoden- und Parameternamen, `plugins/gloop/gloop-referenz.js`) | nach der „Klassen- und Methodenübersicht“ zu GLOOP 3.7 der QUA-LiS NRW (Autor der Bibliothek: Volker Quade) | eigene Umsetzung ohne GLOOP-Code und ohne Texte der Originaldokumentation; Umsetzung und Erklärungen unter GPL 3 oder später mit Classpath Exception |
| PDF.js (`core/vendor/pdfjs/`) | Mozilla Foundation | Apache License 2.0 – `core/vendor/pdfjs/LICENSE.txt` (mit GPLv3 vereinbar, nicht mit GPLv2); mitgelieferte Schriften: `core/vendor/pdfjs/standard_fonts/LICENSE_*` |

Die Lizenzumstellung von „GPL v2 mit Classpath Exception“ auf GPL-3.0-or-later mit Classpath
Exception erfolgte im Oktober 2026, unter anderem wegen PDF.js (Apache 2.0).
