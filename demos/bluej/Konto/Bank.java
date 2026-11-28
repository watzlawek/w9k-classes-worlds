import java.util.ArrayList;

/**
 * Eine Bank verwaltet mehrere Konten.
 */
public class Bank
{
    private String name;
    private ArrayList<Konto> konten;

    public Bank(String name)
    {
        this.name = name;
        konten = new ArrayList<>();
    }

    /**
     * Eröffnet ein neues Konto und gibt es zurück.
     */
    public Konto kontoEroeffnen(String inhaber)
    {
        Konto k = new Konto(inhaber);
        konten.add(k);
        return k;
    }

    /**
     * Sucht ein Konto anhand der Kontonummer (null, wenn nicht vorhanden).
     */
    public Konto findeKonto(int kontonummer)
    {
        for (Konto k : konten) {
            if (k.getKontonummer() == kontonummer) {
                return k;
            }
        }
        return null;
    }

    public double gesamtvermoegen()
    {
        double summe = 0;
        for (Konto k : konten) {
            summe += k.getKontostand();
        }
        return summe;
    }

    public int anzahlKonten()
    {
        return konten.size();
    }

    /**
     * Gibt alle Konten im Terminal aus.
     */
    public void kontenAuflisten()
    {
        System.out.println("Bank " + name + " – " + konten.size() + " Konten:");
        for (Konto k : konten) {
            System.out.println("  " + k);
        }
    }

    /**
     * Kleines Testprogramm.
     */
    public static void main(String[] args)
    {
        Bank bank = new Bank("Sparkasse Solingen");
        Konto a = bank.kontoEroeffnen("Ada");
        Konto b = bank.kontoEroeffnen("Alan");
        a.einzahlen(100);
        a.ueberweisen(b, 40);
        bank.kontenAuflisten();
        System.out.println("Gesamt: " + bank.gesamtvermoegen());
    }
}
