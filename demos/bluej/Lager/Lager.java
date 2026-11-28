import java.util.ArrayList;

/**
 * Das Lager verwaltet eine Liste von Artikeln.
 */
public class Lager
{
    private ArrayList<Artikel> artikel;

    public Lager()
    {
        artikel = new ArrayList<>();
    }

    public void aufnehmen(Artikel a)
    {
        if (a != null && !artikel.contains(a)) {
            artikel.add(a);
        }
    }

    public int anzahlArtikel()
    {
        return artikel.size();
    }

    /**
     * Gesamtwert aller Artikel im Lager.
     */
    public double gesamtwert()
    {
        double summe = 0;
        for (Artikel a : artikel) {
            summe += a.lagerwert();
        }
        return summe;
    }

    /**
     * Sucht den ersten Artikel mit der angegebenen Bezeichnung.
     */
    public Artikel suche(String bezeichnung)
    {
        for (Artikel a : artikel) {
            if (a.getBezeichnung().equalsIgnoreCase(bezeichnung)) {
                return a;
            }
        }
        return null;
    }

    public void inventur()
    {
        System.out.println("Inventur – " + artikel.size() + " Artikel, Gesamtwert " + gesamtwert() + " €");
        for (Artikel a : artikel) {
            System.out.println("  " + a);
        }
    }
}
