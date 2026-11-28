/**
 * Ein Artikel im Lager.
 */
public abstract class Artikel
{
    private String bezeichnung;
    private double preis;
    private int bestand;

    public Artikel(String bezeichnung, double preis, int bestand)
    {
        this.bezeichnung = bezeichnung;
        this.preis = preis;
        this.bestand = bestand;
    }

    public String getBezeichnung() { return bezeichnung; }
    public double getPreis() { return preis; }
    public int getBestand() { return bestand; }

    public void einlagern(int anzahl)
    {
        if (anzahl > 0) {
            bestand += anzahl;
        }
    }

    public boolean auslagern(int anzahl)
    {
        if (anzahl <= 0 || anzahl > bestand) {
            return false;
        }
        bestand -= anzahl;
        return true;
    }

    /**
     * Der Lagerwert dieses Artikels (Preis mal Bestand).
     */
    public double lagerwert()
    {
        return preis * bestand;
    }

    /**
     * Jede Unterklasse beschreibt ihre Kategorie selbst.
     */
    public abstract String kategorie();

    public String toString()
    {
        return kategorie() + ": " + bezeichnung + " (" + bestand + " Stück à " + preis + " €)";
    }
}
