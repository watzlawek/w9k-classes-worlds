/**
 * Ein Miau ist eine Nachricht an alle. Andere koennen bei einem Miau
 * "schnurren" (Aufgabe PURR).
 *
 * @author WK
 * @version 2026-10-10
 */
public class Miau
{
    private String text;
    private int miauID;
    private Benutzer autor;
    private List<Benutzer> schnurrer;

    public Miau(String pText, int pMiauID, Benutzer pAutor)
    {
        text = pText;
        miauID = pMiauID;
        autor = pAutor;
        schnurrer = new List<Benutzer>();
    }

    public String gibText()
    {
        return text;
    }

    public int gibMiauID()
    {
        return miauID;
    }

    public Benutzer gibAutor()
    {
        return autor;
    }

    public List<Benutzer> gibSchnurrer()
    {
        return schnurrer;
    }

    public int liefereAnzahlSchnurrer()
    {
        int anzahl = 0;
        schnurrer.toFirst();
        while (schnurrer.hasAccess())
        {
            anzahl++;
            schnurrer.next();
        }
        return anzahl;
    }

    public void fuegeSchnurrerHinzu(Benutzer pBenutzer)
    {
        schnurrer.append(pBenutzer);
    }
}
