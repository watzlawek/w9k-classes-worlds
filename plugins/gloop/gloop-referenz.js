/* W9K Classes – Erweiterung „GLOOP (3D, BETA)“: Referenz der Schnittstelle.
 *
 * klassen:        die 22 Klassen und 216 Signaturen der „Klassen- und Methodenübersicht“ zu GLOOP 3.7 (QUA-LiS NRW,
 *                 Autor der Bibliothek: Volker Quade) – Namen, Typen und Parameternamen wie dort, KEINE Beschreibungstexte.
 *                 Ausgelesen am 01.12.2026 über einen Web-Abruf der PDF-Datei (nicht zeichengenau gegen die Datei geprüft).
 * zusatz:         Signaturen, die W9K Classes zusätzlich anbietet und die in der Übersicht 3.7 NICHT stehen
 *                 (in der Klassenübersicht als „Zusatz“ gekennzeichnet).
 * zusatzKlassen:  Klassen, die in der Übersicht 3.7 keinen eigenen Abschnitt haben.
 *
 * Diese Datei ist die einzige Quelle der Signaturen: gloop.js meldet daraus die Typen an, gloop-doku.js nimmt die Parameternamen.
 * Der Block zwischen den beiden Markierungen ist reines JSON – tools/gloop/abgleich.py liest ihn (Prüfung vor jedem Release).
 * Nicht von Hand „aufräumen“: Wer hier etwas ändert, ändert die Schnittstelle. Neue eigene Methoden gehören unter „zusatz“.
 */
(function () {
  'use strict';
  window.WG = window.WG || {};
  WG.gloop = WG.gloop || {};
  WG.gloop.REFERENZ = /*JSON-ANFANG*/{
 "quelle": {
  "titel": "Klassen- und Methodenübersicht (GLOOP Bibliothek, Version 3.7)",
  "herausgeber": "QUA-LiS NRW",
  "autorDerBibliothek": "Volker Quade",
  "seite": "https://www.qua-lis.nrw.de/schulentwicklung/unterricht/mint/programmierung-mit-gloop",
  "abgerufen": "2026-12-01"
 },
 "klassen": {
  "GLObjekt": {
   "ober": "Object",
   "abstrakt": true,
   "signaturen": [
    "void drehe(double pWX, double pWY, double pWZ)",
    "void drehe(double pWX, double pWY, double pWZ, double pX, double pY, double pZ)",
    "void drehe(double pWX, double pWY, double pWZ, GLVektor pPunkt)",
    "GLVektor gibPosition()",
    "GLTextur gibTextur()",
    "double gibX()",
    "double gibY()",
    "double gibZ()",
    "void loesche()",
    "void rotiere(double pWinkel, double pX, double pY, double pZ, double pRX, double pRY, double pRZ)",
    "void rotiere(double pWinkel, GLVektor pOrt, GLVektor pRichtung)",
    "void setzeDrehung(double pWX, double pWY, double pWZ)",
    "void setzeFarbe(double pR, double pG, double pB)",
    "void setzeGlanz(double pR, double pG, double pB, int pHaerte)",
    "void setzeMaterial(float[][] pM)",
    "void setzePosition(double pX, double pY, double pZ)",
    "void setzePosition(GLVektor pPosition)",
    "void setzeQualitaet(int pQ)",
    "void setzeSelbstleuchten(double pR, double pG, double pB)",
    "void setzeSichtbarkeit(boolean pS)",
    "void setzeSkalierung(double pG)",
    "void setzeSkalierung(double pX, double pY, double pZ)",
    "void setzeTextur(GLTextur pTex)",
    "void setzeTextur(String pDateiname)",
    "void skaliere(double pG)",
    "void skaliere(double pX, double pY, double pZ)",
    "void verschiebe(double pX, double pY, double pZ)",
    "void verschiebe(GLVektor pVek)"
   ]
  },
  "GLKugel": {
   "ober": "GLObjekt",
   "signaturen": [
    "GLKugel(double pX, double pY, double pZ, double pRadius)",
    "GLKugel(double pX, double pY, double pZ, double pRadius, GLTextur pT)",
    "GLKugel(double pX, double pY, double pZ, double pRadius, String pT)",
    "GLKugel(GLVektor pPosition, double pRadius)",
    "GLKugel(GLVektor pPosition, double pRadius, GLTextur pT)",
    "GLKugel(GLVektor pPosition, double pRadius, String pT)"
   ]
  },
  "GLWuerfel": {
   "ober": "GLObjekt",
   "signaturen": [
    "GLWuerfel(double pX, double pY, double pZ, double pSeitenlaenge)",
    "GLWuerfel(double pX, double pY, double pZ, double pSeitenlaenge, GLTextur pT)",
    "GLWuerfel(double pX, double pY, double pZ, double pSeitenlaenge, String pT)",
    "GLWuerfel(GLVektor pPosition, double pSeitenlaenge)",
    "GLWuerfel(GLVektor pPosition, double pSeitenlaenge, GLTextur pT)",
    "GLWuerfel(GLVektor pPosition, double pSeitenlaenge, String pT)"
   ]
  },
  "GLQuader": {
   "ober": "GLObjekt",
   "signaturen": [
    "GLQuader(double pX, double pY, double pZ, double pLX, double pLY, double pLZ)",
    "GLQuader(double pX, double pY, double pZ, double pLX, double pLY, double pLZ, GLTextur pT)",
    "GLQuader(double pX, double pY, double pZ, double pLX, double pLY, double pLZ, String pT)",
    "GLQuader(GLVektor pPosition, double pLX, double pLY, double pLZ)",
    "GLQuader(GLVektor pPosition, double pLX, double pLY, double pLZ, GLTextur pT)",
    "GLQuader(GLVektor pPosition, double pLX, double pLY, double pLZ, String pT)"
   ]
  },
  "GLZylinder": {
   "ober": "GLObjekt",
   "signaturen": [
    "GLZylinder(double pX, double pY, double pZ, double pRadius, double pHoehe)",
    "GLZylinder(double pX, double pY, double pZ, double pRadius, double pHoehe, GLTextur pT)",
    "GLZylinder(double pX, double pY, double pZ, double pRadius, double pHoehe, String pT)",
    "GLZylinder(GLVektor pPosition, double pRadius, double pHoehe)",
    "GLZylinder(GLVektor pPosition, double pRadius, double pHoehe, GLTextur pT)",
    "GLZylinder(GLVektor pPosition, double pRadius, double pHoehe, String pT)"
   ]
  },
  "GLKegel": {
   "ober": "GLObjekt",
   "signaturen": [
    "GLKegel(double pX, double pY, double pZ, double pRadius, double pHoehe)",
    "GLKegel(double pX, double pY, double pZ, double pRadius, double pHoehe, GLTextur pT)",
    "GLKegel(double pX, double pY, double pZ, double pRadius, double pHoehe, String pT)",
    "GLKegel(GLVektor pPosition, double pRadius, double pHoehe)",
    "GLKegel(GLVektor pPosition, double pRadius, double pHoehe, GLTextur pT)",
    "GLKegel(GLVektor pPosition, double pRadius, double pHoehe, String pT)"
   ]
  },
  "GLKegelstumpf": {
   "ober": "GLObjekt",
   "signaturen": [
    "GLKegelstumpf(double pX, double pY, double pZ, double pRadius1, double pRadius2, double pHoehe)",
    "GLKegelstumpf(double pX, double pY, double pZ, double pRadius1, double pRadius2, double pHoehe, GLTextur pT)",
    "GLKegelstumpf(double pX, double pY, double pZ, double pRadius1, double pRadius2, double pHoehe, String pT)",
    "GLKegelstumpf(GLVektor pPosition, double pRadius1, double pRadius2, double pHoehe)",
    "GLKegelstumpf(GLVektor pPosition, double pRadius1, double pRadius2, double pHoehe, GLTextur pT)",
    "GLKegelstumpf(GLVektor pPosition, double pRadius1, double pRadius2, double pHoehe, String pT)"
   ]
  },
  "GLTorus": {
   "ober": "GLObjekt",
   "signaturen": [
    "GLTorus(double pX, double pY, double pZ, double pRadius, double pDicke)",
    "GLTorus(double pX, double pY, double pZ, double pRadius, double pDicke, GLTextur pT)",
    "GLTorus(double pX, double pY, double pZ, double pRadius, double pDicke, String pT)",
    "GLTorus(GLVektor pPosition, double pRadius, double pDicke)",
    "GLTorus(GLVektor pPosition, double pRadius, double pDicke, GLTextur pT)",
    "GLTorus(GLVektor pPosition, double pRadius, double pDicke, String pT)"
   ]
  },
  "GLPrismoid": {
   "ober": "GLObjekt",
   "signaturen": [
    "GLPrismoid(double pX, double pY, double pZ, double pRadius1, double pRadius2, int pEckenzahl, double pHoehe)",
    "GLPrismoid(double pX, double pY, double pZ, double pRadius1, double pRadius2, int pEckenzahl, double pHoehe, GLTextur pT)",
    "GLPrismoid(double pX, double pY, double pZ, double pRadius1, double pRadius2, int pEckenzahl, double pHoehe, String pT)",
    "GLPrismoid(GLVektor pPosition, double pRadius1, double pRadius2, int pEckenzahl, double pHoehe)",
    "GLPrismoid(GLVektor pPosition, double pRadius1, double pRadius2, int pEckenzahl, double pHoehe, GLTextur pT)",
    "GLPrismoid(GLVektor pPosition, double pRadius1, double pRadius2, int pEckenzahl, double pHoehe, String pT)",
    "void setzeMantelglaettung(boolean pG)"
   ]
  },
  "GLTafel": {
   "ober": "GLObjekt",
   "signaturen": [
    "GLTafel(double pX, double pY, double pZ, double pLX, double pLY)",
    "GLTafel(double pX, double pY, double pZ, double pLX, double pLY, GLTextur pT)",
    "GLTafel(double pX, double pY, double pZ, double pLX, double pLY, String pT)",
    "GLTafel(GLVektor pPosition, double pLX, double pLY)",
    "GLTafel(GLVektor pPosition, double pLX, double pLY, GLTextur pT)",
    "GLTafel(GLVektor pPosition, double pLX, double pLY, String pT)",
    "String gibText()",
    "void setzeAutodrehung(boolean pD)",
    "void setzeAutodrehung(boolean pD, int pAchsenfixierung)",
    "void setzeBeleuchtung(boolean pB)",
    "void setzeFaecherung(int pFaecheranzahl)",
    "void setzeKamerafixierung(boolean pF)",
    "void setzeText(String pText, double pGroesse)",
    "void setzeTextfarbe(double pR, double pG, double pB)"
   ]
  },
  "GLTerrain": {
   "ober": "GLObjekt",
   "signaturen": [
    "GLTerrain(double pX, double pY, double pZ, String pHightmap)",
    "GLTerrain(GLVektor pPosition, String pHightmap)",
    "double gibHoehe(double pX, double pZ)",
    "void setzeAbmessungen(double pBreite, double pHoehe, double pTiefe)",
    "void setzeHoehen(float[][] pH)",
    "void zeigeUnterseite(boolean pU)"
   ]
  },
  "GLLicht": {
   "ober": "GLObjekt",
   "signaturen": [
    "GLLicht()",
    "GLLicht(double pX, double pY, double pZ)",
    "GLLicht(GLVektor pPosition)",
    "void setzeAbschwaechung(double pA)",
    "void setzeFarbe(double pR, double pG, double pB)",
    "void setzeGlanzlicht(double pR, double pG, double pB)",
    "void setzeHintergrundlicht(double pR, double pG, double pB)"
   ]
  },
  "GLBoden": {
   "ober": "Object",
   "signaturen": [
    "GLBoden(GLTextur pBoden)",
    "GLBoden(String pBoden)",
    "GLTextur gibTextur()",
    "void loesche()",
    "void setzeFarbe(double pR, double pG, double pB)",
    "void setzeSichtbarkeit(boolean pS)",
    "void setzeTextur(GLTextur pTex)",
    "void setzeTextur(String pDateiname)"
   ]
  },
  "GLHimmel": {
   "ober": "Object",
   "signaturen": [
    "GLHimmel(GLTextur pHimmel)",
    "GLHimmel(String pHimmel)",
    "GLTextur gibTextur()",
    "void loesche()",
    "void setzeFarbe(double pR, double pG, double pB)",
    "void setzeSichtbarkeit(boolean pS)",
    "void setzeTextur(GLTextur pTex)",
    "void setzeTextur(String pDateiname)"
   ]
  },
  "GLNebel": {
   "ober": "Object",
   "signaturen": [
    "GLNebel()",
    "void loesche()",
    "void setzeFarbe(double pR, double pG, double pB)",
    "void setzeNebelbereich(double pAnfang, double pEnde)"
   ]
  },
  "GLKamera": {
   "ober": "Object",
   "signaturen": [
    "GLKamera()",
    "GLKamera(int pB, int pH)",
    "void an()",
    "void aus()",
    "void erstelleEinzelbild()",
    "GLVektor gibBlickpunkt()",
    "double gibBlickpunktX()",
    "double gibBlickpunktY()",
    "double gibBlickpunktZ()",
    "GLVektor gibBlickrichtung()",
    "int gibBreite()",
    "int gibHoehe()",
    "GLVektor gibPosition()",
    "GLVektor gibScheitelrichtung()",
    "double gibX()",
    "double gibY()",
    "double gibZ()",
    "void loesche()",
    "void rotiere(double pWinkel, double pX, double pY, double pZ, double pRX, double pRY, double pRZ)",
    "void rotiere(double pWinkel, GLVektor pOrt, GLVektor pRichtung)",
    "void schwenkeHorizontal(double pWinkel)",
    "void schwenkeVertikal(double pWinkel)",
    "void setzeAugendistanz(double pAugendistanz)",
    "void setzeBlickpunkt(double pX, double pY, double pZ)",
    "void setzeBlickpunkt(GLVektor pPunkt)",
    "void setzeFensterposition(int pX, int pY)",
    "void setzePosition(double pX, double pY, double pZ)",
    "void setzePosition(GLVektor pPos)",
    "void setzeScheitelrichtung(double pX, double pY, double pZ)",
    "void setzeScheitelrichtung(GLVektor pRich)",
    "void setzeStereomodus(boolean pM)",
    "void verschiebe(double pX, double pY, double pZ)",
    "void verschiebe(GLVektor pVerschiebung)",
    "void vor(double pWeite)",
    "void zeigeAchsen(boolean pAn)",
    "void zeigeFenster(boolean pS)"
   ]
  },
  "GLSchwenkkamera": {
   "ober": "GLKamera",
   "signaturen": [
    "GLSchwenkkamera()",
    "GLSchwenkkamera(int pB, int pH)"
   ]
  },
  "GLEntwicklerkamera": {
   "ober": "GLSchwenkkamera",
   "signaturen": [
    "GLEntwicklerkamera()",
    "GLEntwicklerkamera(int pB, int pH)"
   ]
  },
  "GLTastatur": {
   "ober": "Object",
   "signaturen": [
    "GLTastatur()",
    "boolean alt()",
    "boolean backspace()",
    "boolean enter()",
    "boolean esc()",
    "char gibZeichen()",
    "boolean istGedrueckt()",
    "boolean istGedrueckt(char pT)",
    "boolean links()",
    "void loeschePuffer()",
    "boolean oben()",
    "boolean rechts()",
    "boolean shift()",
    "boolean strg()",
    "boolean tab()",
    "boolean unten()",
    "boolean wurdeGedrueckt()"
   ]
  },
  "GLMaus": {
   "ober": "Object",
   "signaturen": [
    "GLMaus()",
    "boolean doppelklick()",
    "boolean gedruecktLinks()",
    "boolean gedruecktRechts()",
    "int gibX()",
    "int gibY()",
    "boolean linksklick()",
    "boolean rechtsklick()",
    "boolean wirdBewegt()"
   ]
  },
  "GLVektor": {
   "ober": "Object",
   "signaturen": [
    "GLVektor(double pX, double pY, double pZ)",
    "GLVektor(double pX1, double pY1, double pZ1, double pX2, double pY2, double pZ2)",
    "GLVektor(GLVektor pV)",
    "GLVektor(GLVektor pV1, GLVektor pV2)",
    "void addiere(GLVektor pV)",
    "void drehe(double pWX, double pWY, double pWZ)",
    "double gibBetrag()",
    "GLVektor gibKreuzprodukt(GLVektor pV)",
    "double gibSkalarprodukt(GLVektor pV)",
    "double gibX()",
    "double gibY()",
    "double gibZ()",
    "void multipliziere(double pS)",
    "void normiere()",
    "void rotiere(double pWinkel, double pNX, double pNY, double pNZ)",
    "void rotiere(double pWinkel, GLVektor pVN)",
    "void skaliereAuf(double pBetrag)",
    "void subtrahiere(GLVektor pV)"
   ]
  },
  "Sys": {
   "ober": "Object",
   "final": true,
   "signaturen": [
    "static void beenden()",
    "static void erstelleAusgabe(String pM)",
    "static void erstelleAusgabe(String pT, String pM)",
    "static String erwarteEingabe()",
    "static String erwarteEingabe(String pTitel)",
    "static GLObjekt gibObjekt(double pX, double pY)",
    "static void warte()",
    "static void warte(int pM)"
   ]
  }
 },
 "zusatz": {
  "GLObjekt": [
   "boolean gibSichtbarkeit()",
   "String toString()"
  ],
  "GLTafel": [
   "void setzeText(String pText)"
  ],
  "GLTerrain": [
   "GLTerrain(double pX, double pY, double pZ, String pHightmap, String pT)",
   "GLTerrain(double pX, double pY, double pZ, String pHightmap, GLTextur pT)"
  ],
  "GLBoden": [
   "GLBoden()"
  ],
  "GLHimmel": [
   "GLHimmel()"
  ],
  "GLTastatur": [
   "boolean leertaste()",
   "boolean entf()",
   "boolean bildAuf()",
   "boolean bildAb()",
   "boolean pos1()",
   "boolean ende()",
   "boolean einfg()",
   "boolean f1()",
   "boolean f2()",
   "boolean f3()",
   "boolean f4()",
   "boolean f5()",
   "boolean f6()",
   "boolean f7()",
   "boolean f8()",
   "boolean f9()",
   "boolean f10()",
   "boolean f11()",
   "boolean f12()"
  ],
  "GLVektor": [
   "String toString()",
   "boolean equals(Object pObjekt)"
  ],
  "Sys": [
   "static void erstelleAusgabe(Object pM)"
  ]
 },
 "zusatzKlassen": {
  "GLTextur": {
   "ober": "Object",
   "signaturen": [
    "GLTextur(String pDateiname)"
   ]
  },
  "GLMaterial": {
   "ober": "Object",
   "final": true,
   "signaturen": []
  }
 }
}/*JSON-ENDE*/;
})();
