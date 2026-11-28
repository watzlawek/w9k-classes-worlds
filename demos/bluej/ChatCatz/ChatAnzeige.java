/**
 * Alles, was ein ChatCatz-Client anzeigen muss. Umgesetzt von ChatFenster
 * (grafische Oberflaeche) und KonsolenAnzeige (Ausgabe im Terminal).
 *
 * @author WK
 * @version 2026-10-10
 */
public interface ChatAnzeige
{
    /** Ergebnis des Einloggens */
    void eingeloggt(boolean pErfolg, String pText);

    /** Nachricht von pVon; pPrivat = nur an mich (MSG) statt an alle (MEOW) */
    void zeigeNachricht(String pVon, String pText, boolean pPrivat);

    /** Hinweis des Servers, z. B. "Ada ist online." */
    void zeigeInfo(String pText);

    /** Fehlermeldung des Servers (-ERR) */
    void zeigeFehler(String pText);

    /** Liste der eingeloggten Benutzer */
    void aktualisiereBenutzer(String[] pNamen);
}
