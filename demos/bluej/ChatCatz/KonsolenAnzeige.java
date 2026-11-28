/**
 * Zeigt alles, was beim Client ankommt, im Terminal an.
 * Praktisch zum Testen ohne Fenster (siehe Konsolentest).
 *
 * @author WK
 * @version 2026-10-10
 */
public class KonsolenAnzeige implements ChatAnzeige
{
    private String kennung;
    private int anzahlNachrichten;
    private boolean eingeloggt;

    public KonsolenAnzeige(String pKennung)
    {
        kennung = pKennung;
        anzahlNachrichten = 0;
        eingeloggt = false;
    }

    public void eingeloggt(boolean pErfolg, String pText)
    {
        eingeloggt = pErfolg;
        System.out.println("[" + kennung + "] " + (pErfolg ? "eingeloggt: " : "nicht eingeloggt: ") + pText);
    }

    public void zeigeNachricht(String pVon, String pText, boolean pPrivat)
    {
        anzahlNachrichten++;
        System.out.println("[" + kennung + "] " + pVon + (pPrivat ? " (privat)" : "") + ": " + pText);
    }

    public void zeigeInfo(String pText)
    {
        System.out.println("[" + kennung + "] * " + pText);
    }

    public void zeigeFehler(String pText)
    {
        System.out.println("[" + kennung + "] Fehler: " + pText);
    }

    public void aktualisiereBenutzer(String[] pNamen)
    {
        System.out.println("[" + kennung + "] online: " + String.join(", ", pNamen));
    }

    public int gibAnzahlNachrichten()
    {
        return anzahlNachrichten;
    }

    public boolean istEingeloggt()
    {
        return eingeloggt;
    }
}
