/* Urheber und Lizenzen für „Hilfe → Lizenzen“ (Kurzfassung von NOTICE.md – bei Änderungen beide pflegen).
 * examples: nach Beispiel-ID (greenfoot/data/scenarios.js bzw. bluej/data/examples.js). */
window.WG = window.WG || {};
WG.LICENSES = {
  project: {
    name: 'W9K Worlds / W9K Classes',
    authors: 'Klaus-Peter Watzlawek und Mitwirkende',
    license: 'GNU GPL Version 3 oder später, mit Classpath Exception',
    note: 'Eigene Programme, Szenarien und Codevorlagen, die mit W9K Worlds oder W9K Classes geschrieben werden, müssen nicht unter der GPL stehen.',
    // Ansprechpartner der Installation: core/js/instanz.js (WG.INSTANZ.maintainer)
  },
  examples: {
    greenfoot: [
      { id: 'wombats', name: 'Wombats (Einstieg)', authors: 'Michael Kölling (Original aus Greenfoot), für W9K Worlds angepasst', license: 'aus Greenfoot 3.9.0: GPL 2 oder später mit Classpath Exception, hier unter GPL 3 oder später' },
      { id: 'ants', name: 'Ameisen (Ants)', authors: 'Michael Kölling – aus dem Buch „Introduction to Programming with Greenfoot“', license: 'frei verwendbar („Permission is granted to use this code in any way you like“); mit Greenfoot 3.9.0 ausgeliefert' },
      { id: 'lunarlander', name: 'Lunar Lander', authors: 'Poul Henriksen, Michael Kölling', license: 'aus Greenfoot 3.9.0: GPL 2 oder später mit Classpath Exception, hier unter GPL 3 oder später' },
      { id: 'lta', name: 'Autos (LTA)', authors: '© Michael Kölling, 2014', license: 'aus Greenfoot 3.9.0: GPL 2 oder später mit Classpath Exception, hier unter GPL 3 oder später' },
      { id: 'kraterrover', name: 'Krater-Rover (Mars)', authors: 'Klaus-Peter Watzlawek (W9K Worlds); Bilder selbst gezeichnet', license: 'GPL 3 oder später mit Classpath Exception' }
    ],
    bluej: [
      { id: 'konto', name: 'Konto (Einstieg)', authors: 'Klaus-Peter Watzlawek (W9K Classes)', license: 'GPL 3 oder später mit Classpath Exception' },
      { id: 'lager', name: 'Lager (Vererbung)', authors: 'Klaus-Peter Watzlawek (W9K Classes)', license: 'GPL 3 oder später mit Classpath Exception' }
    ]
  },
  assets: [
    { name: 'Greenfoot-Bildbibliothek (Bild wählen…)', authors: 'Greenfoot 3.9.0 – Michael Kölling, Poul Henriksen, King’s College London', license: 'GPL 2 oder später mit Classpath Exception, hier unter GPL 3 oder später', app: 'greenfoot' },
    { name: 'App-Symbole (Klassendiagramm, Weltkugel)', authors: 'Klaus-Peter Watzlawek (W9K), eigene Gestaltung', license: 'GPL 3 oder später mit Classpath Exception' }
  ],
  libs: [
    { name: 'CodeMirror 5 (Editor)', authors: 'Marijn Haverbeke und andere', license: 'MIT', file: 'core/vendor/codemirror/LICENSE' },
    { name: 'JSZip (ZIP-Dateien)', authors: 'Stuart Knightley und andere', license: 'MIT (wahlweise GPLv3)', file: 'core/vendor/JSZIP-LICENSE.md' },
    { name: 'PDF.js (PDF-Anzeige in Arbeitsblättern)', authors: 'Mozilla Foundation', license: 'Apache License 2.0', file: 'core/vendor/pdfjs/LICENSE.txt' }
  ]
};
