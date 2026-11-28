/**
 * Ein einfaches Bankkonto mit Kontostand und Kontonummer.
 * 
 * Erzeuge ein Konto über das Klassenmenü (new Konto(...)), lege es auf die
 * Objektleiste und rufe die Methoden per Rechtsklick auf.
 * 
 * @author W9K Classes
 * @version 1.0
 */
public class Konto
{
    private static int naechsteNummer = 1000;

    private int kontonummer;
    private String inhaber;
    private double kontostand;

    /**
     * Erzeugt ein neues Konto für den angegebenen Inhaber mit Kontostand 0.
     */
    public Konto(String inhaber)
    {
        this.inhaber = inhaber;
        this.kontostand = 0;
        this.kontonummer = naechsteNummer;
        naechsteNummer++;
    }

    /**
     * Zahlt einen Betrag ein. Negative Beträge werden ignoriert.
     */
    public void einzahlen(double betrag)
    {
        if (betrag > 0) {
            kontostand = kontostand + betrag;
        }
        else {
            System.out.println("Einzahlung muss positiv sein: " + betrag);
        }
    }

    /**
     * Hebt einen Betrag ab, falls der Kontostand ausreicht.
     * @return true, wenn die Abhebung erfolgreich war
     */
    public boolean abheben(double betrag)
    {
        if (betrag <= 0 || betrag > kontostand) {
            return false;
        }
        kontostand = kontostand - betrag;
        return true;
    }

    public double getKontostand()
    {
        return kontostand;
    }

    public int getKontonummer()
    {
        return kontonummer;
    }

    public String getInhaber()
    {
        return inhaber;
    }

    /**
     * Überweist einen Betrag auf ein anderes Konto.
     */
    public boolean ueberweisen(Konto ziel, double betrag)
    {
        if (ziel == null || ziel == this) {
            return false;
        }
        if (abheben(betrag)) {
            ziel.einzahlen(betrag);
            return true;
        }
        return false;
    }

    public String toString()
    {
        return "Konto " + kontonummer + " (" + inhaber + "): " + kontostand + " €";
    }
}
