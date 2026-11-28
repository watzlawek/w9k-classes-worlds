/**
 * Elektronikartikel haben eine Garantiezeit in Monaten.
 */
public class Elektronik extends Artikel
{
    private int garantieMonate;

    public Elektronik(String bezeichnung, double preis, int bestand, int garantieMonate)
    {
        super(bezeichnung, preis, bestand);
        this.garantieMonate = garantieMonate;
    }

    public int getGarantieMonate() { return garantieMonate; }

    public String kategorie()
    {
        return "Elektronik";
    }
}
