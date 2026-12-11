/* W9K Classes – Erweiterung „GLOOP (3D, BETA)“: Erklärungen zu den Klassen (Hilfe ▾ → GLOOP (Übersicht), Code-Vervollständigung).
 *
 * Signaturen und Parameternamen stehen in gloop-referenz.js (nach der „Klassen- und Methodenübersicht“ zu GLOOP 3.7, QUA-LiS NRW).
 * Hier stehen NUR die Erklärungen: eigene Texte von W9K Classes, die diese Umsetzung beschreiben (gloop-rt.js, gloop-render.js) –
 * kein Wortlaut aus der Originaldokumentation. Wo die Übersicht 3.7 etwas offen lässt, steht „In W9K Classes …“;
 * wo sich W9K Classes anders verhält als dort beschrieben, steht „Abweichung: …“.
 * Je Klasse: g Gruppe · t Text zur Klasse · k Text zu den Konstruktoren · kt Text einzelner Konstruktoren je Stelligkeit ·
 * m Methoden als „Name/Stelligkeit“ → Text. WG.gloop.dokuAnmelden() ordnet die Texte den angemeldeten Signaturen zu und gibt sie
 * mit den Parameternamen an WG.apiDoc weiter. WG.gloop.dokuLuecken() nennt Signaturen ohne Text (für Tests).
 */
(function () {
  'use strict';
  window.WG = window.WG || {};
  const G = WG.gloop = WG.gloop || {};

  // ---- wiederkehrende Einträge
  const POSITION = (was, verb) => ({
    'setzePosition/3': `Setzt ${was} auf den Punkt (pX|pY|pZ).`,
    'setzePosition/1': `Setzt ${was} auf den Punkt, den der Vektor angibt.`,
    'verschiebe/3': `Verschiebt ${verb} um pX in x-, pY in y- und pZ in z-Richtung.`,
    'verschiebe/1': `Verschiebt ${verb} um den angegebenen Vektor.`,
    'gibX/0': 'Liefert die x-Koordinate.', 'gibY/0': 'Liefert die y-Koordinate.', 'gibZ/0': 'Liefert die z-Koordinate.',
    'gibPosition/0': 'Liefert die Position als neuen GLVektor.',
  });
  const FLAECHE = (was, farbe) => ({
    'setzeFarbe/3': farbe,
    'setzeTextur/1': `Legt ein Bild aus dem Projektordner auf ${was} (Dateiname oder GLTextur).`,
    'gibTextur/0': 'Liefert die Textur oder null.',
    'setzeSichtbarkeit/1': `Blendet ${was} ein (true) oder aus (false).`,
    'loesche/0': `Entfernt ${was} aus der Szene.`,
  });
  const TASTEN = { links: 'Pfeiltaste links', rechts: 'Pfeiltaste rechts', oben: 'Pfeiltaste oben', unten: 'Pfeiltaste unten', esc: 'Esc', enter: 'Enter',
    leertaste: 'Leertaste', tab: 'Tabulatortaste', shift: 'Umschalttaste', strg: 'Strg', alt: 'Alt', backspace: 'Rücktaste', entf: 'Entf',
    bildAuf: 'Bild auf', bildAb: 'Bild ab', pos1: 'Pos1', ende: 'Ende', einfg: 'Einfg' };
  for (let i = 1; i <= 12; i++) TASTEN['f' + i] = 'F' + i;
  const ORT = ' Statt pX, pY, pZ kann ein GLVektor pPosition stehen; pT ist eine Textur (Dateiname oder GLTextur).';
  const KAMERA_TEXT = 'Ohne Angaben füllt das Fenster den Arbeitsbereich (im Original: Vollbild), mit pB und pH hat es diese Breite und Höhe in Bildpunkten. ' +
    'In W9K Classes steht die Kamera zu Beginn bei (0|0|500) und blickt auf den Ursprung.';

  const DOKU = {
    GLObjekt: { g: 'Körper', t: 'Oberklasse aller Körper: Position, Drehung, Größe, Farbe, Material und Textur. Von GLObjekt selbst werden keine Objekte erzeugt.',
      m: Object.assign(POSITION('den Mittelpunkt des Körpers', 'den Körper'), {
        'drehe/3': 'Dreht den Körper um seinen Mittelpunkt weiter: um pWX Grad um die x-Achse, pWY um die y-Achse und pWZ um die z-Achse.',
        'drehe/6': 'Wie drehe(pWX, pWY, pWZ), aber um den Punkt (pX|pY|pZ) statt um den eigenen Mittelpunkt – der Körper wandert dabei mit.',
        'drehe/4': 'Wie drehe(pWX, pWY, pWZ), aber um den Punkt pPunkt statt um den eigenen Mittelpunkt – der Körper wandert dabei mit.',
        'setzeDrehung/3': 'Legt die Drehung neu fest (nicht zusätzlich zur bisherigen): pWX, pWY, pWZ Grad um die x-, y- und z-Achse.',
        'rotiere/7': 'Dreht den Körper um pWinkel Grad um eine beliebige Achse: Sie geht durch den Punkt (pX|pY|pZ) und hat die Richtung (pRX|pRY|pRZ).',
        'rotiere/3': 'Dreht den Körper um pWinkel Grad um die Achse, die durch den Punkt pOrt geht und die Richtung pRichtung hat.',
        'skaliere/1': 'Vergrößert (pG über 1) oder verkleinert den Körper gegenüber seiner jetzigen Größe.',
        'skaliere/3': 'Wie skaliere(pG), aber getrennt in x-, y- und z-Richtung.',
        'setzeSkalierung/1': 'Legt den Größenfaktor neu fest, bezogen auf die Größe beim Erzeugen (1 = wie erzeugt).',
        'setzeSkalierung/3': 'Legt die Größenfaktoren in x-, y- und z-Richtung neu fest, bezogen auf die Größe beim Erzeugen.',
        'setzeFarbe/3': 'Farbe aus Rot-, Grün- und Blauanteil, jeweils von 0 bis 1.',
        'setzeGlanz/4': 'Farbe des Glanzlichts und seine Härte pHaerte (in W9K Classes 1 bis 128): Je größer, desto kleiner und schärfer der Glanzpunkt.',
        'setzeSelbstleuchten/3': 'Farbe, in der der Körper von selbst leuchtet – auch ohne Licht.',
        'setzeMaterial/1': 'Gibt dem Körper ein fertiges Material (Farbe und Glanz zusammen). In W9K Classes zum Beispiel setzeMaterial(GLMaterial.GOLD).',
        'setzeTextur/1': 'Legt ein Bild aus dem Projektordner auf die Oberfläche (Dateiname oder GLTextur).',
        'gibTextur/0': 'Liefert die Textur des Körpers oder null.',
        'setzeQualitaet/1': 'Zahl der Unterteilungen runder Flächen (in W9K Classes 3 bis 128, zu Beginn 24): höher sieht runder aus, kostet aber Rechenzeit.',
        'setzeSichtbarkeit/1': 'Blendet den Körper ein (true) oder aus (false).',
        'gibSichtbarkeit/0': 'Liefert true, wenn der Körper eingeblendet ist.',
        'loesche/0': 'Entfernt den Körper aus der Szene.',
        'toString/0': 'Liefert Klassenname und Position als Text.',
      }) },
    GLKugel: { g: 'Körper', t: 'Kugel.', k: 'Kugel mit dem Mittelpunkt (pX|pY|pZ) und dem Radius pRadius.' + ORT },
    GLWuerfel: { g: 'Körper', t: 'Würfel.', k: 'Würfel mit dem Mittelpunkt (pX|pY|pZ) und der Kantenlänge pSeitenlaenge.' + ORT },
    GLQuader: { g: 'Körper', t: 'Quader.', k: 'Quader mit dem Mittelpunkt (pX|pY|pZ). pLX, pLY und pLZ sind die Kantenlängen in x-, y- und z-Richtung.' + ORT },
    GLZylinder: { g: 'Körper', t: 'Zylinder. In W9K Classes liegt seine Achse in z-Richtung, er zeigt also mit einer Deckfläche zur Kamera.',
      k: 'Zylinder mit dem Mittelpunkt (pX|pY|pZ), dem Radius pRadius und der Länge pHoehe entlang der Achse.' + ORT },
    GLKegel: { g: 'Körper', t: 'Kegel. In W9K Classes liegt seine Achse in z-Richtung, die Spitze zeigt nach vorn (+z).',
      k: 'Kegel mit dem Radius pRadius der Grundfläche und der Höhe pHoehe. In W9K Classes liegt (pX|pY|pZ) auf halber Höhe.' + ORT },
    GLKegelstumpf: { g: 'Körper', t: 'Kegelstumpf (Kegel ohne Spitze). In W9K Classes liegt seine Achse in z-Richtung.',
      k: 'Kegelstumpf mit dem Mittelpunkt (pX|pY|pZ) und der Höhe pHoehe. In W9K Classes gehört pRadius1 zur hinteren Fläche (−z), pRadius2 zur vorderen (+z).' + ORT },
    GLTorus: { g: 'Körper', t: 'Ring (Torus). In W9K Classes liegt er in der xy-Ebene, man blickt also durch das Loch.',
      k: 'Ring mit dem Mittelpunkt (pX|pY|pZ). In W9K Classes reicht pRadius vom Mittelpunkt bis zur Mitte des Rings, pDicke ist der Radius des Rings selbst.' + ORT },
    GLPrismoid: { g: 'Körper', t: 'Prisma, Pyramide oder Pyramidenstumpf mit beliebig vielen Ecken. Die Achse liegt in z-Richtung.',
      k: 'Körper mit dem Mittelpunkt (pX|pY|pZ), der Höhe pHoehe und einem Vieleck mit pEckenzahl Ecken als Grundfläche. In W9K Classes ist pRadius1 der Umkreisradius hinten (−z), ' +
        'pRadius2 der vorn (+z): gleiche Radien ergeben ein Prisma, pRadius2 = 0 eine Pyramide.' + ORT,
      m: { 'setzeMantelglaettung/1': 'true: Der Mantel wird weich schattiert und wirkt rund. false (zu Beginn): Die Kanten bleiben sichtbar.' } },
    GLTafel: { g: 'Körper', t: 'Flache, rechteckige Tafel für Text – zum Beispiel für eine Punkteanzeige. In W9K Classes steht sie in der xy-Ebene und ist von beiden Seiten sichtbar.',
      k: 'Tafel mit dem Mittelpunkt (pX|pY|pZ), der Breite pLX und der Höhe pLY. Eine Textur wird zum Hintergrundbild.' + ORT,
      m: {
        'setzeFarbe/3': 'Farbe der Tafelfläche aus Rot-, Grün- und Blauanteil, jeweils von 0 bis 1 (zu Beginn weiß).',
        'setzeText/1': 'Schreibt pText mittig auf die Tafel, in der bisherigen Schriftgröße.',
        'setzeText/2': 'Schreibt pText mittig auf die Tafel, in der Schriftgröße pGroesse (in W9K Classes zu Beginn 20). Ein Zeilenumbruch ("\\n") beginnt eine neue Zeile.',
        'gibText/0': 'Liefert den Text der Tafel.',
        'setzeTextfarbe/3': 'Farbe der Schrift (zu Beginn schwarz). Die Farbe der Tafel selbst setzt setzeFarbe.',
        'setzeAutodrehung/1': 'true: Die Tafel dreht sich immer so, dass sie zur Kamera zeigt.',
        'setzeAutodrehung/2': 'Wie setzeAutodrehung(pD); pAchsenfixierung soll dabei eine Achse festhalten. Abweichung: in W9K Classes ohne Wirkung (die Übersicht 3.7 nennt keine Werte dafür).',
        'setzeKamerafixierung/1': 'Im Original bleibt die Tafel damit an einer festen Stelle des Kamerabilds. Abweichung: In W9K Classes dreht sie sich nur zur Kamera (wie setzeAutodrehung).',
        'setzeBeleuchtung/1': 'false: Die Tafel wird gleichmäßig hell gezeichnet, unabhängig vom Licht.',
        'setzeFaecherung/1': 'Im Original wird die Tafel in pFaecheranzahl Fächer geteilt. Abweichung: in W9K Classes ohne Wirkung.',
      } },
    GLTerrain: { g: 'Körper', t: 'Gelände aus einer Höhenkarte: einem Bild im Projektordner, dessen helle Stellen hoch und dessen dunkle Stellen tief liegen. ' +
        'In W9K Classes ist es zu Beginn 1000 breit (x), 100 hoch (y) und 1000 tief (z).',
      k: 'Gelände, dessen Grundfläche in W9K Classes ihre Mitte bei (pX|pY|pZ) hat. pHightmap ist der Dateiname der Höhenkarte.',
      kt: { 5: 'Mit pT bekommt das Gelände zusätzlich ein Bild für die Oberfläche (Dateiname oder GLTextur).' },
      m: {
        'setzeAbmessungen/3': 'Legt die Ausdehnung fest: pBreite in x-, pHoehe in y- und pTiefe in z-Richtung. pHoehe ist die Höhe der hellsten Stelle der Karte.',
        'zeigeUnterseite/1': 'true: Das Gelände ist auch von unten zu sehen.',
        'setzeHoehen/1': 'Ersetzt die Höhenkarte durch eigene Werte. In W9K Classes: Werte von 0 bis 1, Zeilen laufen in z-Richtung, Spalten in x-Richtung, die Feldgröße ist frei (im Original 512 × 512).',
        'gibHoehe/2': 'Liefert die y-Koordinate der Geländeoberfläche über dem Punkt (pX|pZ) – zum Beispiel, um eine Figur aufs Gelände zu setzen.',
      } },

    GLLicht: { g: 'Licht und Umgebung', t: 'Lichtquelle, die in alle Richtungen strahlt. Ohne Licht bleibt die Szene fast dunkel. Das Licht selbst ist nicht zu sehen.',
      k: 'Weißes Licht am Punkt (pX|pY|pZ) oder pPosition. Ohne Angabe steht es links oben vorn bei (−10000|10000|10000).',
      m: {
        'setzeFarbe/3': 'Farbe des Lichts aus Rot-, Grün- und Blauanteil, jeweils von 0 bis 1.',
        'setzeAbschwaechung/1': 'Lässt das Licht mit der Entfernung schwächer werden: 0 (zu Beginn) gar nicht, je größer pA, desto schneller. ' +
          'In W9K Classes gilt Helligkeit · 1/(1 + pA · Entfernung); die Stärke kann vom Original abweichen.',
        'setzeHintergrundlicht/3': 'Farbe des Umgebungslichts, das alle Körper von allen Seiten gleichmäßig aufhellt.',
        'setzeGlanzlicht/3': 'Im Original die Farbe der Glanzlichter, die dieses Licht erzeugt. Abweichung: in W9K Classes noch ohne Wirkung.',
      } },
    GLBoden: { g: 'Licht und Umgebung', t: 'Waagerechte Bodenfläche in der Höhe y = 0, die bis zum Horizont reicht. Die Textur wird gekachelt (in W9K Classes ist eine Kachel 500 × 500 groß).',
      k: 'Boden mit der Textur pBoden (Dateiname oder GLTextur).', kt: { 0: 'Einfarbig weißer Boden ohne Textur.' },
      m: FLAECHE('den Boden', 'Farbe des Bodens aus Rot-, Grün- und Blauanteil, jeweils von 0 bis 1. Eine Textur wird damit eingefärbt.') },
    GLHimmel: { g: 'Licht und Umgebung', t: 'Himmel rund um die Szene: Die Textur liegt auf der Innenseite einer großen Kugel.',
      k: 'Himmel mit der Textur pHimmel (Dateiname oder GLTextur).', kt: { 0: 'Hellblauer Himmel ohne Textur.' },
      m: FLAECHE('den Himmel', 'Färbt die Textur des Himmels ein. Ohne Textur bleibt der Himmel in W9K Classes hellblau.') },
    GLNebel: { g: 'Licht und Umgebung', t: 'Nebel: Entfernte Körper verblassen in der Nebelfarbe, auch der Hintergrund nimmt sie an.',
      k: 'Hellgrauer Nebel, der in W9K Classes in der Entfernung 500 beginnt und ab 5000 alles verdeckt.',
      m: {
        'setzeFarbe/3': 'Farbe des Nebels aus Rot-, Grün- und Blauanteil, jeweils von 0 bis 1.',
        'setzeNebelbereich/2': 'Der Nebel beginnt in der Entfernung pAnfang (zur Kamera) und verdeckt ab der Entfernung pEnde alles.',
        'loesche/0': 'Entfernt den Nebel.',
      } },

    GLKamera: { g: 'Kameras', t: 'Kamera mit eigenem 3D-Fenster. Erst eine Kamera macht die Szene sichtbar; schließt man ihr Fenster, endet das Programm.',
      k: KAMERA_TEXT,
      m: Object.assign(POSITION('die Kamera', 'die Kamera'), {
        'verschiebe/3': 'Verschiebt die Kamera um pX in x-, pY in y- und pZ in z-Richtung. In W9K Classes wandert der Blickpunkt mit.',
        'verschiebe/1': 'Verschiebt die Kamera um den angegebenen Vektor. In W9K Classes wandert der Blickpunkt mit.',
        'gibPosition/0': 'Liefert die Position der Kamera als neuen GLVektor.',
        'an/0': 'Schaltet das laufende Zeichnen ein (so beginnt jede Kamera).',
        'aus/0': 'Schaltet das laufende Zeichnen aus. Gezeichnet wird dann nur noch mit erstelleEinzelbild().',
        'erstelleEinzelbild/0': 'Zeichnet genau ein Bild – für Kameras, die mit aus() angehalten wurden.',
        'zeigeAchsen/1': 'Blendet die drei Koordinatenachsen ein (true) oder aus (false).',
        'zeigeFenster/1': 'Zeigt das Fenster (true) oder versteckt es (false).',
        'setzeFensterposition/2': 'Verschiebt das Fenster: (pX|pY) ist seine linke obere Ecke in Bildpunkten – in W9K Classes innerhalb des Arbeitsbereichs.',
        'setzeStereomodus/1': 'Abweichung: in W9K Classes nicht unterstützt (es erscheint ein Hinweis im Terminal).',
        'setzeAugendistanz/1': 'Gehört zum Stereomodus. Abweichung: in W9K Classes ohne Wirkung.',
        'gibBreite/0': 'Liefert die Breite des Bildes in Bildpunkten.',
        'gibHoehe/0': 'Liefert die Höhe des Bildes in Bildpunkten.',
        'loesche/0': 'Schließt das Fenster und entfernt die Kamera.',
        'setzeBlickpunkt/3': 'Richtet die Kamera auf den Punkt (pX|pY|pZ).',
        'setzeBlickpunkt/1': 'Richtet die Kamera auf den Punkt, den der Vektor angibt.',
        'setzeScheitelrichtung/3': 'Legt fest, welche Richtung im Bild oben ist (in W9K Classes zu Beginn die y-Achse).',
        'setzeScheitelrichtung/1': 'Legt fest, welche Richtung im Bild oben ist (in W9K Classes zu Beginn die y-Achse).',
        'gibScheitelrichtung/0': 'Liefert die Richtung, die im Bild oben ist, als Vektor der Länge 1.',
        'gibBlickpunkt/0': 'Liefert den Punkt, auf den die Kamera blickt.',
        'gibBlickpunktX/0': 'Liefert die x-Koordinate des Blickpunkts.', 'gibBlickpunktY/0': 'Liefert die y-Koordinate des Blickpunkts.', 'gibBlickpunktZ/0': 'Liefert die z-Koordinate des Blickpunkts.',
        'gibBlickrichtung/0': 'Liefert die Richtung von der Kamera zum Blickpunkt, in W9K Classes als Vektor der Länge 1.',
        'vor/1': 'Fährt die Kamera um pWeite in Blickrichtung; ein negativer Wert fährt zurück. In W9K Classes wandert der Blickpunkt mit.',
        'rotiere/7': 'Dreht die Kamera um pWinkel Grad um die Achse durch den Punkt (pX|pY|pZ) mit der Richtung (pRX|pRY|pRZ). In W9K Classes dreht sich der Blickpunkt mit.',
        'rotiere/3': 'Dreht die Kamera um pWinkel Grad um die Achse durch den Punkt pOrt mit der Richtung pRichtung. In W9K Classes dreht sich der Blickpunkt mit.',
        'schwenkeHorizontal/1': 'Schwenkt die Kamera um pWinkel Grad waagerecht. In W9K Classes kreist sie dabei um den Blickpunkt.',
        'schwenkeVertikal/1': 'Schwenkt die Kamera um pWinkel Grad senkrecht. In W9K Classes kreist sie dabei um den Blickpunkt – höchstens bis genau über oder unter ihn.',
      }) },
    GLSchwenkkamera: { g: 'Kameras', t: 'Kamera, die sich im Fenster bedienen lässt. In W9K Classes: Ziehen schwenkt um den Blickpunkt, Mausrad oder zwei Finger fahren näher heran und weiter weg.',
      k: KAMERA_TEXT },
    GLEntwicklerkamera: { g: 'Kameras', t: 'Schwenkkamera für den Aufbau einer Szene. In W9K Classes zeigt sie zusätzlich Koordinatenachsen und ein Gitter.',
      k: KAMERA_TEXT },

    GLTastatur: { g: 'Eingabe', t: 'Fragt die Tastatur ab. In W9K Classes zählen Tasten nicht, solange man im Editor oder in einem Eingabefeld tippt – am besten vorher ins 3D-Fenster klicken. Auf dem iPad gibt es ein eingeblendetes Steuerkreuz.',
      m: Object.assign(Object.fromEntries(Object.entries(TASTEN).map(([n, name]) => [n + '/0', `Liefert true, solange die Taste ${name} gedrückt ist.`])), {
        'istGedrueckt/0': 'Liefert true, solange irgendeine Taste gedrückt ist.',
        'istGedrueckt/1': 'Liefert true, solange die Taste mit dem Zeichen pT gedrückt ist, zum Beispiel istGedrueckt(\'a\').',
        'wurdeGedrueckt/0': 'Liefert true, wenn getippte Zeichen warten, die noch nicht mit gibZeichen() abgeholt wurden.',
        'gibZeichen/0': 'Liefert das nächste getippte Zeichen und entfernt es aus der Warteschlange. In W9K Classes ohne wartendes Zeichen: das Zeichen mit dem Code 0.',
        'loeschePuffer/0': 'Verwirft alle getippten Zeichen, die noch nicht abgeholt wurden.',
      }) },
    GLMaus: { g: 'Eingabe', t: 'Fragt die Maus im 3D-Fenster ab; auf dem iPad den Finger.',
      m: {
        'gibX/0': 'Liefert die x-Koordinate des Mauszeigers im Fenster in Bildpunkten, von links gezählt.',
        'gibY/0': 'Liefert die y-Koordinate des Mauszeigers im Fenster in Bildpunkten, von oben gezählt.',
        'gedruecktLinks/0': 'Liefert true, solange die linke Maustaste gedrückt ist.',
        'gedruecktRechts/0': 'Liefert true, solange die rechte Maustaste gedrückt ist.',
        'linksklick/0': 'Liefert true, wenn seit der letzten Abfrage links geklickt wurde.',
        'rechtsklick/0': 'Liefert true, wenn seit der letzten Abfrage rechts geklickt wurde.',
        'doppelklick/0': 'Liefert true, wenn seit der letzten Abfrage doppelt geklickt wurde.',
        'wirdBewegt/0': 'Liefert true, wenn die Maus seit der letzten Abfrage bewegt wurde.',
      } },

    Sys: { g: 'Hilfen', t: 'Warten, beenden, ausgeben, eingeben. Alle Methoden sind statisch, man schreibt also zum Beispiel Sys.warte().',
      m: {
        'warte/0': 'Kurze Pause. Gehört in jede Schleife, die etwas bewegt – ohne Warten sieht man nur das Endergebnis. Abweichung: Im Original dauert sie 1 ms, in W9K Classes ein Bild lang (etwa 16 ms).',
        'warte/1': 'Wartet pM Millisekunden.',
        'beenden/0': 'Beendet das Programm.',
        'erstelleAusgabe/1': 'Gibt die Meldung pM aus. Abweichung: Im Original erscheint sie in einer Konsole am unteren Rand des 3D-Fensters, in W9K Classes im Terminal.',
        'erstelleAusgabe/2': 'Gibt die Meldung pM mit dem Titel pT aus – in W9K Classes im Terminal als „pT: pM“.',
        'erwarteEingabe/0': 'Wartet auf eine Eingabe und liefert sie als Text. Abweichung: W9K Classes fragt in einem Dialog des Browsers statt in einer Konsole im 3D-Fenster; Abbrechen liefert einen leeren Text.',
        'erwarteEingabe/1': 'Wie erwarteEingabe(), mit pTitel als Überschrift der Abfrage.',
        'gibObjekt/2': 'Liefert den Körper, der im Kamerafenster am Bildpunkt (pX|pY) zu sehen ist, sonst null – zum Beispiel mit den Koordinaten der Maus.',
      } },
    GLVektor: { g: 'Hilfen', t: 'Vektor mit den Komponenten x, y und z – für Punkte und Richtungen. Die Attribute x, y und z sind ein Zusatz von W9K Classes; in der Übersicht GLOOP 3.7 gibt es nur gibX(), gibY() und gibZ().',
      kt: { 3: 'Vektor mit den Komponenten pX, pY und pZ.', 6: 'Vektor, der vom Punkt (pX1|pY1|pZ1) zum Punkt (pX2|pY2|pZ2) führt.', 1: 'Kopie des Vektors pV.', 2: 'Vektor, der vom Punkt pV1 zum Punkt pV2 führt.' },
      m: {
        'addiere/1': 'Addiert pV zu diesem Vektor.',
        'subtrahiere/1': 'Zieht pV von diesem Vektor ab.',
        'multipliziere/1': 'Multipliziert alle drei Komponenten mit pS.',
        'normiere/0': 'Bringt den Vektor auf die Länge 1; die Richtung bleibt.',
        'skaliereAuf/1': 'Bringt den Vektor auf die Länge pBetrag; die Richtung bleibt.',
        'drehe/3': 'Dreht den Vektor um den Ursprung: um pWX Grad um die x-Achse, pWY um die y-Achse und pWZ um die z-Achse.',
        'rotiere/4': 'Dreht den Vektor um pWinkel Grad um die Achse durch den Ursprung mit der Richtung (pNX|pNY|pNZ).',
        'rotiere/2': 'Dreht den Vektor um pWinkel Grad um die Achse durch den Ursprung mit der Richtung pVN.',
        'gibBetrag/0': 'Liefert die Länge des Vektors.',
        'gibKreuzprodukt/1': 'Liefert das Kreuzprodukt dieses Vektors mit pV als neuen Vektor; er steht senkrecht auf beiden.',
        'gibSkalarprodukt/1': 'Liefert das Skalarprodukt dieses Vektors mit pV.',
        'gibX/0': 'Liefert die x-Komponente.', 'gibY/0': 'Liefert die y-Komponente.', 'gibZ/0': 'Liefert die z-Komponente.',
        'toString/0': 'Liefert den Vektor als Text der Form (x, y, z).',
        'equals/1': 'Liefert true, wenn pObjekt ein Vektor mit denselben drei Komponenten ist.',
      } },
    GLTextur: { g: 'Hilfen', t: 'Bild aus dem Projektordner als Oberfläche für Körper, Boden oder Himmel. Mehrere Objekte können dieselbe Textur benutzen. ' +
        'In der Übersicht GLOOP 3.7 kommt GLTextur nur als Parametertyp vor.',
      k: 'Textur aus der Bilddatei pDateiname, zum Beispiel new GLTextur("holz.png").' },
    GLMaterial: { g: 'Hilfen', t: 'Fertige Materialien für setzeMaterial, zum Beispiel kugel.setzeMaterial(GLMaterial.GOLD). Ein Material bestimmt Farbe und Glanz zusammen.' },
  };

  const GRUPPEN = ['Körper', 'Licht und Umgebung', 'Kameras', 'Eingabe', 'Hilfen'];
  /** Auswahlgruppen für die Klassenübersicht */
  G.dokuGruppen = () => GRUPPEN.map(label => ({ label, classes: Object.keys(DOKU).filter(n => DOKU[n].g === label) }));
  G.DOKU_HINWEIS = 'Klassen, Methoden und Parameternamen nach der „Klassen- und Methodenübersicht“ zu GLOOP 3.7 der QUA-LiS NRW (Autor der Bibliothek: Volker Quade). ' +
    'Die Erklärungen sind eigene Texte von W9K Classes und beschreiben diese Umsetzung (BETA) – maßgeblich ist das Original: Hilfe ▾ → GLOOP: Originaldokumentation (QUA-LiS NRW). ' +
    'In W9K Classes gilt: x zeigt nach rechts, y nach oben, z nach vorn zur Kamera; Winkel in Grad; Farbanteile von 0 bis 1; Texturen sind Bilder im Projektordner.';

  /** Kennzeichnung für alles, was nicht in der Übersicht GLOOP 3.7 steht (gloop-referenz.js: zusatz, zusatzKlassen) */
  G.DOKU_ZUSATZ = 'Zusatz von W9K Classes – steht nicht in der Übersicht GLOOP 3.7.';
  const mit = (text, istZusatz) => (istZusatz ? (text ? text + ' ' : '') + G.DOKU_ZUSATZ : text || '');
  let luecken = [];
  /** Texte den angemeldeten Signaturen zuordnen und mit den Parameternamen an WG.apiDoc geben (nach registriereTypen in gloop.js) */
  G.dokuAnmelden = function () {
    if (!WG.apiDoc || !WG.types || !WG.compilerCore) return;
    const t = WG.compilerCore.t, NAMEN = G.$namen || {}, ZUSATZ = G.$zusatz || new Set(); luecken = [];
    for (const [name, d] of Object.entries(DOKU)) {
      const lib = WG.types.LIB[name]; if (!lib) { luecken.push(name + ' (Klasse nicht angemeldet)'); continue; }
      const members = {}, benutzt = new Set(), nk = NAMEN[name] || {};
      for (const c of lib.ctors) {
        const typen = c.params.map(t.str), kurz = `${name}(${typen.join(',')})`, pn = nk[kurz];
        if (!pn || pn.length !== typen.length) { luecken.push(kurz + ': Parameternamen fehlen'); continue; }
        members[WG.apiDoc.key(name, c.params)] = { params: pn, text: mit((d.kt && d.kt[typen.length]) || '', ZUSATZ.has(name + '.' + kurz) && !ZUSATZ.has(name)) };
      }
      for (const m of lib.methods) {
        const typen = m.params.map(t.str), kurz = `${m.name}(${typen.join(',')})`, k = m.name + '/' + m.params.length, text = d.m && d.m[k], pn = nk[kurz];
        if (text === undefined) { luecken.push(`${name}.${k}: Text fehlt`); continue; }
        if (!pn || pn.length !== typen.length) { luecken.push(`${name}.${kurz}: Parameternamen fehlen`); continue; }
        benutzt.add(k);
        members[WG.apiDoc.key(m.name, m.params)] = { params: pn, text: mit(text, ZUSATZ.has(name + '.' + kurz)) };
      }
      // übrige Einträge: eigener Text für eine geerbte Methode (z. B. GLTafel.setzeFarbe) – Parameternamen von der Oberklasse
      for (const [k, text] of Object.entries(d.m || {})) {
        if (benutzt.has(k)) continue;
        let gefunden = false;
        for (let s = WG.types.LIB[lib.superName], g = 0; s && g < 20; s = WG.types.LIB[s.superName], g++)
          for (const m of s.methods) if (m.name + '/' + m.params.length === k) {
            const pn = (NAMEN[s.name] || {})[`${m.name}(${m.params.map(t.str).join(',')})`];
            if (pn) { members[WG.apiDoc.key(m.name, m.params)] = { params: pn, text }; gefunden = true; }
          }
        if (!gefunden) luecken.push(`${name}.${k} (Text ohne Signatur)`);
      }
      WG.apiDoc.register(name, { pkg: 'GLOOP', text: mit(d.t, ZUSATZ.has(name)), ctorText: d.k || '', members });
    }
    for (const n of Object.keys(WG.types.LIB)) if ((/^GL[A-Z]/.test(n) || n === 'Sys') && !DOKU[n]) luecken.push(n + ' (Klasse ohne Text)');
    if (luecken.length) console.warn('GLOOP-Dokumentation unvollständig:', luecken);
  };
  G.dokuLuecken = () => luecken.slice();
})();
