/**
 * Testet Server und Clients ohne Fenster: zwei Benutzer melden sich an,
 * schreiben sich und melden sich wieder ab. Alles wird im Terminal ausgegeben.
 *
 * Start: Rechtsklick auf Konsolentest -> void main(String[] args)
 * (Die Wartezeiten sind noetig, weil die Antworten des Servers nebenlaeufig
 * eintreffen.)
 *
 * @author WK
 * @version 2026-10-10
 */
public class Konsolentest
{
    public static void main(String[] args) throws InterruptedException
    {
        ChatCatzServer server = new ChatCatzServer(8090);
        server.registriereBenutzer("Klaus", "1234");
        server.registriereBenutzer("Ada", "5678");

        KonsolenAnzeige anzeigeKlaus = new KonsolenAnzeige("Klaus");
        KonsolenAnzeige anzeigeAda = new KonsolenAnzeige("Ada");
        ChatCatzClient klaus = new ChatCatzClient("localhost", 8090, anzeigeKlaus);
        ChatCatzClient ada = new ChatCatzClient("localhost", 8090, anzeigeAda);
        warte();

        klaus.einloggen("Klaus", "falsch");   // soll scheitern
        warte();
        klaus.einloggen("Klaus", "1234");
        ada.einloggen("Ada", "5678");
        warte();

        klaus.sendeAnAlle("Miau zusammen!");
        ada.sendePrivat("Klaus", "Hallo Klaus, nur fuer dich.");
        ada.sendePrivat("Bob", "Bist du da?");  // Bob gibt es nicht
        warte();

        ada.abmelden();
        warte();
        klaus.sendePrivat("Ada", "Noch da?");   // Ada ist offline
        warte();

        pruefe("Klaus ist eingeloggt", anzeigeKlaus.istEingeloggt());
        pruefe("Ada ist abgemeldet", !anzeigeAda.istEingeloggt());
        pruefe("Klaus hat 2 Nachrichten bekommen", anzeigeKlaus.gibAnzahlNachrichten() == 2);
        pruefe("Ada hat 1 Nachricht bekommen", anzeigeAda.gibAnzahlNachrichten() == 1);

        klaus.close();
        ada.close();
        server.close();
    }

    private static void warte() throws InterruptedException
    {
        Thread.sleep(200);
    }

    private static void pruefe(String pText, boolean pOk)
    {
        System.out.println((pOk ? "OK      " : "FEHLER  ") + pText);
    }
}
