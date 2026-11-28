/**
 * Der ChatCatz-Server. Er verwaltet die registrierten Benutzer und setzt das
 * ChatCatz-Protokoll um (siehe README).
 *
 * Wichtig: Jede Verbindung wird vom Server in einem eigenen Thread bedient.
 * Mehrere Clients koennen also gleichzeitig Nachrichten schicken. Die Methoden,
 * die die Benutzerliste durchlaufen, sind deshalb "synchronized" - sonst koennten
 * sich zwei Threads beim Durchlaufen der Liste (toFirst/next) gegenseitig stoeren.
 *
 * @author WK
 * @version 2026-10-10
 */
public class ChatCatzServer extends Server
{
    private List<Benutzer> benutzer;   // alle registrierten Benutzerkonten
    private List<Miau> miaus;          // alle bisher gesendeten Miaus (Nachrichten an alle)
    private int naechsteMiauID;

    /**
     * Startet den Server auf dem angegebenen Port.
     * @param pPort Port, auf dem der Server auf Verbindungen wartet (z. B. 8080)
     */
    public ChatCatzServer(int pPort)
    {
        super(pPort);
        benutzer = new List<Benutzer>();
        miaus = new List<Miau>();
        naechsteMiauID = 1;
        System.out.println("Server: gestartet auf Port " + pPort);
    }

    /**
     * Legt ein Benutzerkonto an (z. B. zum Testen ueber das Objektmenue).
     * @return true, wenn das Konto angelegt wurde; false, wenn der Name schon vergeben ist
     */
    public synchronized boolean registriereBenutzer(String pName, String pPasswort)
    {
        if (!istGueltigerName(pName) || pPasswort == null || pPasswort.isEmpty() || sucheBenutzer(pName) != null)
        {
            return false;
        }
        benutzer.append(new Benutzer(pName, pPasswort));
        System.out.println("Server: Benutzer registriert: " + pName);
        return true;
    }

    // ------------------------------------------------------------------ Ereignisse der Klasse Server

    /** Ein Client hat sich verbunden (noch nicht eingeloggt). */
    @Override
    public void processNewConnection(String pClientIP, int pClientPort)
    {
        System.out.println("Server: neue Verbindung " + pClientIP + ":" + pClientPort);
        send(pClientIP, pClientPort, "INFO:Willkommen bei ChatCatz! Bitte einloggen.");
    }

    /** Ein Client hat eine Nachricht (eine Zeile) geschickt: Befehl auswerten. */
    @Override
    public synchronized void processMessage(String pClientIP, int pClientPort, String pMessage)
    {
        System.out.println("Server: " + pClientIP + ":" + pClientPort + " -> " + pMessage);

        // Nachricht zerlegen: BEFEHL:Rest
        String befehl = pMessage;
        String rest = "";
        int doppelpunkt = pMessage.indexOf(':');
        if (doppelpunkt >= 0)
        {
            befehl = pMessage.substring(0, doppelpunkt);
            rest = pMessage.substring(doppelpunkt + 1);
        }

        Benutzer absender = sucheAngemeldet(pClientIP, pClientPort);

        if (befehl.equals("LOGIN"))
        {
            bearbeiteLOGIN(pClientIP, pClientPort, rest);
        }
        else if (befehl.equals("REGISTER"))
        {
            bearbeiteREGISTER(pClientIP, pClientPort, rest);
        }
        else if (absender == null)
        {
            // alle anderen Befehle nur nach dem Einloggen
            send(pClientIP, pClientPort, "-ERR:Bitte zuerst einloggen.");
        }
        else if (befehl.equals("MEOW"))
        {
            bearbeiteMEOW(absender, rest);
        }
        else if (befehl.equals("MSG"))
        {
            bearbeiteMSG(absender, rest);
        }
        else if (befehl.equals("USERS"))
        {
            send(pClientIP, pClientPort, "USERS:" + gibOnlineListe());
        }
        else if (befehl.equals("LOGOUT"))
        {
            bearbeiteLOGOUT(absender);
        }
        else if (befehl.equals("PURR"))
        {
            bearbeitePURR(absender, rest);
        }
        else if (befehl.equals("ADDFRIEND"))
        {
            bearbeiteADDFRIEND(absender, rest);
        }
        else
        {
            send(pClientIP, pClientPort, "-ERR:Unbekannter Befehl " + befehl);
        }
    }

    /** Die Verbindung wurde beendet (Client geschlossen oder abgebrochen). */
    @Override
    public synchronized void processClosingConnection(String pClientIP, int pClientPort)
    {
        System.out.println("Server: Verbindung beendet " + pClientIP + ":" + pClientPort);
        Benutzer b = sucheAngemeldet(pClientIP, pClientPort);
        if (b != null)
        {
            b.abmelden();
            sendeAnAlleAngemeldeten("INFO:" + b.getName() + " ist offline.");
            sendeAnAlleAngemeldeten("USERS:" + gibOnlineListe());
        }
    }

    // ------------------------------------------------------------------ Protokoll

    /** LOGIN:name:passwort */
    private void bearbeiteLOGIN(String pIP, int pPort, String pRest)
    {
        String[] teile = pRest.split(":", 2);
        if (teile.length < 2)
        {
            send(pIP, pPort, "-ERR:So geht es: LOGIN:name:passwort");
            return;
        }
        if (sucheAngemeldet(pIP, pPort) != null)
        {
            send(pIP, pPort, "-ERR:Du bist bereits eingeloggt.");
            return;
        }
        Benutzer b = sucheBenutzer(teile[0]);
        if (b == null || !b.pruefePasswort(teile[1]))
        {
            send(pIP, pPort, "-ERR:Name oder Passwort falsch.");
            return;
        }
        if (b.istOnline())
        {
            send(pIP, pPort, "-ERR:" + b.getName() + " ist schon an einem anderen Geraet eingeloggt.");
            return;
        }
        b.anmelden(pIP, pPort);
        send(pIP, pPort, "+OK:LOGIN:" + b.getName());
        sendeAnAlleAngemeldeten("INFO:" + b.getName() + " ist online.");
        sendeAnAlleAngemeldeten("USERS:" + gibOnlineListe());
    }

    /** REGISTER:name:passwort */
    private void bearbeiteREGISTER(String pIP, int pPort, String pRest)
    {
        String[] teile = pRest.split(":", 2);
        if (teile.length < 2 || !istGueltigerName(teile[0]) || teile[1].isEmpty())
        {
            send(pIP, pPort, "-ERR:Name (nur Buchstaben und Ziffern) und Passwort angeben.");
        }
        else if (registriereBenutzer(teile[0], teile[1]))
        {
            send(pIP, pPort, "+OK:REGISTER:" + teile[0]);
        }
        else
        {
            send(pIP, pPort, "-ERR:Der Name " + teile[0] + " ist schon vergeben.");
        }
    }

    /** MEOW:text - Nachricht an alle eingeloggten Benutzer */
    private void bearbeiteMEOW(Benutzer pAbsender, String pText)
    {
        if (pText.trim().isEmpty())
        {
            send(pAbsender.gibIP(), pAbsender.gibPort(), "-ERR:Leere Nachricht.");
            return;
        }
        Miau m = new Miau(pText, naechsteMiauID, pAbsender);
        naechsteMiauID++;
        miaus.append(m);
        pAbsender.fuegeMiauHinzu(m);
        sendeAnAlleAngemeldeten("MEOW:" + pAbsender.getName() + ":" + pText);
    }

    /** MSG:empfaenger:text - private Nachricht an einen Benutzer */
    private void bearbeiteMSG(Benutzer pAbsender, String pRest)
    {
        String[] teile = pRest.split(":", 2);
        if (teile.length < 2 || teile[1].trim().isEmpty())
        {
            send(pAbsender.gibIP(), pAbsender.gibPort(), "-ERR:So geht es: MSG:empfaenger:text");
            return;
        }
        Benutzer empfaenger = sucheBenutzer(teile[0]);
        if (empfaenger == null || !empfaenger.istOnline())
        {
            send(pAbsender.gibIP(), pAbsender.gibPort(), "-ERR:" + teile[0] + " ist nicht online.");
            return;
        }
        send(empfaenger.gibIP(), empfaenger.gibPort(), "MSG:" + pAbsender.getName() + ":" + teile[1]);
        send(pAbsender.gibIP(), pAbsender.gibPort(), "+OK:MSG:" + empfaenger.getName());
    }

    /** LOGOUT - abmelden, die Verbindung bleibt bestehen */
    private void bearbeiteLOGOUT(Benutzer pBenutzer)
    {
        String ip = pBenutzer.gibIP();
        int port = pBenutzer.gibPort();
        pBenutzer.abmelden();
        send(ip, port, "+OK:LOGOUT");
        sendeAnAlleAngemeldeten("INFO:" + pBenutzer.getName() + " ist offline.");
        sendeAnAlleAngemeldeten("USERS:" + gibOnlineListe());
    }

    /** PURR:miauID - ein Miau "beschnurren" (liken). AUFGABE: noch umsetzen! */
    private void bearbeitePURR(Benutzer pBenutzer, String pRest)
    {
        // Tipp: Miau mit der ID suchen, pBenutzer als Schnurrer hinzufuegen (jeder nur einmal!),
        // den Autor benachrichtigen, z. B. "INFO:Klaus schnurrt bei deinem Miau 3"
        send(pBenutzer.gibIP(), pBenutzer.gibPort(), "-ERR:PURR ist noch nicht umgesetzt (Aufgabe).");
    }

    /** ADDFRIEND:name - Freund hinzufuegen. AUFGABE: noch umsetzen! */
    private void bearbeiteADDFRIEND(Benutzer pBenutzer, String pRest)
    {
        send(pBenutzer.gibIP(), pBenutzer.gibPort(), "-ERR:ADDFRIEND ist noch nicht umgesetzt (Aufgabe).");
    }

    // ------------------------------------------------------------------ Hilfsmethoden

    private void sendeAnAlleAngemeldeten(String pNachricht)
    {
        benutzer.toFirst();
        while (benutzer.hasAccess())
        {
            Benutzer b = benutzer.getContent();
            if (b.istOnline())
            {
                send(b.gibIP(), b.gibPort(), pNachricht);
            }
            benutzer.next();
        }
    }

    /** Namen aller eingeloggten Benutzer, durch Komma getrennt */
    private String gibOnlineListe()
    {
        String liste = "";
        benutzer.toFirst();
        while (benutzer.hasAccess())
        {
            Benutzer b = benutzer.getContent();
            if (b.istOnline())
            {
                if (!liste.isEmpty())
                {
                    liste = liste + ",";
                }
                liste = liste + b.getName();
            }
            benutzer.next();
        }
        return liste;
    }

    private Benutzer sucheBenutzer(String pName)
    {
        benutzer.toFirst();
        while (benutzer.hasAccess())
        {
            if (benutzer.getContent().getName().equalsIgnoreCase(pName))
            {
                return benutzer.getContent();
            }
            benutzer.next();
        }
        return null;
    }

    /** der Benutzer, der ueber diese Verbindung eingeloggt ist (oder null) */
    private Benutzer sucheAngemeldet(String pIP, int pPort)
    {
        benutzer.toFirst();
        while (benutzer.hasAccess())
        {
            Benutzer b = benutzer.getContent();
            if (b.istOnline() && b.istVerbundenUeber(pIP, pPort))
            {
                return b;
            }
            benutzer.next();
        }
        return null;
    }

    private boolean istGueltigerName(String pName)
    {
        return pName != null && pName.matches("[A-Za-z0-9ÄÖÜäöüß]{2,20}");
    }
}
